// The purpose of this file is to register and validate the HTTP API routes for savings goals and contributions.

using System.Globalization;
using backend.Middleware;
using backend.Models;
using backend.Repositories;

namespace backend.Endpoints;

public static class SavingsEndpoints
{
    private const decimal MaxAmount = 9_999_999_999.99m;
    private const int MaxNotesLength = 1_000;
    private const int MaxNameLength = 100;

    public static void MapSavingsEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/savings-goals",
                async (
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var goals = await savingsRepository.ListAsync(user.Id, ct);
                    return Results.Ok(goals);
                }
            )
            .RequireAuth();

        app.MapGet(
                "/api/savings-goals/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var goal = await savingsRepository.GetByIdAsync(user.Id, id, ct);
                    return goal is null
                        ? Results.NotFound(new ErrorResponse("Savings goal not found."))
                        : Results.Ok(goal);
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/savings-goals",
                async (
                    CreateSavingsGoalRequest request,
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var validation = ValidateGoal(
                        request.Name,
                        request.TargetAmount,
                        request.TargetDate,
                        request.Notes
                    );
                    if (validation.Error is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(validation.Error));
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var created = await savingsRepository.CreateAsync(
                        user.Id,
                        validation.Name,
                        validation.TargetAmount,
                        validation.TargetDate,
                        validation.Notes,
                        ct
                    );
                    return Results.Created($"/api/savings-goals/{created.Id}", created);
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/savings-goals/{id:guid}",
                async (
                    Guid id,
                    UpdateSavingsGoalRequest request,
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var validation = ValidateGoal(
                        request.Name,
                        request.TargetAmount,
                        request.TargetDate,
                        request.Notes
                    );
                    if (validation.Error is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(validation.Error));
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var updated = await savingsRepository.UpdateAsync(
                        user.Id,
                        id,
                        validation.Name,
                        validation.TargetAmount,
                        validation.TargetDate,
                        validation.Notes,
                        request.IsArchived,
                        ct
                    );
                    return updated is null
                        ? Results.NotFound(new ErrorResponse("Savings goal not found."))
                        : Results.Ok(updated);
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/savings-goals/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var deleted = await savingsRepository.DeleteAsync(user.Id, id, ct);
                    return deleted
                        ? Results.NoContent()
                        : Results.NotFound(new ErrorResponse("Savings goal not found."));
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/savings-goals/{id:guid}/contributions",
                async (
                    Guid id,
                    CreateSavingsContributionRequest request,
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var validation = ValidateContribution(request);
                    if (validation.Error is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(validation.Error));
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var created = await savingsRepository.AddContributionAsync(
                        user.Id,
                        id,
                        validation.Amount,
                        validation.Type,
                        validation.ContributedOn,
                        validation.Notes,
                        ct
                    );
                    return created is null
                        ? Results.NotFound(new ErrorResponse("Savings goal not found."))
                        : Results.Created(
                            $"/api/savings-goals/{id}/contributions/{created.Id}",
                            created
                        );
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/savings-goals/{goalId:guid}/contributions/{contributionId:guid}",
                async (
                    Guid goalId,
                    Guid contributionId,
                    HttpContext httpContext,
                    SavingsRepository savingsRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await savingsRepository.DeleteContributionAsync(
                        user.Id,
                        goalId,
                        contributionId,
                        ct
                    );

                    return result switch
                    {
                        DeleteContributionResult.Deleted => Results.NoContent(),
                        // Return 409 for auto-logged entries so users revert them from Recurring instead.
                        DeleteContributionResult.AutoLogged => Results.Conflict(
                            new ErrorResponse(
                                "Auto-logged contributions from recurring payments must be managed from Recurring."
                            )
                        ),
                        _ => Results.NotFound(new ErrorResponse("Savings contribution not found.")),
                    };
                }
            )
            .RequireAuth();
    }

    private static (
        string Name,
        decimal TargetAmount,
        string? TargetDate,
        string? Notes,
        string? Error
    ) ValidateGoal(
        string? rawName,
        decimal? rawTargetAmount,
        string? rawTargetDate,
        string? rawNotes
    )
    {
        var name = rawName?.Trim() ?? string.Empty;
        if (name.Length == 0)
        {
            return (string.Empty, 0m, null, null, "Goal name is required.");
        }

        if (name.Length > MaxNameLength)
        {
            return (
                string.Empty,
                0m,
                null,
                null,
                $"Goal name must be {MaxNameLength} characters or fewer."
            );
        }

        var (targetAmount, amountError) = ValidatePositiveAmount(rawTargetAmount, "Target amount");
        if (amountError is not null)
        {
            return (string.Empty, 0m, null, null, amountError);
        }

        string? targetDate = null;
        if (!string.IsNullOrWhiteSpace(rawTargetDate))
        {
            var trimmedDate = rawTargetDate.Trim();
            if (!TryParseIsoDate(trimmedDate, out var parsedDate))
            {
                return (string.Empty, 0m, null, null, "Target date must use YYYY-MM-DD format.");
            }

            targetDate = parsedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        }

        var (notes, notesError) = ValidateNotes(rawNotes);
        if (notesError is not null)
        {
            return (string.Empty, 0m, null, null, notesError);
        }

        return (name, targetAmount, targetDate, notes, null);
    }

    private static (
        decimal Amount,
        string Type,
        string ContributedOn,
        string? Notes,
        string? Error
    ) ValidateContribution(CreateSavingsContributionRequest request)
    {
        var (amount, amountError) = ValidatePositiveAmount(request.Amount, "Amount");
        if (amountError is not null)
        {
            return (0m, string.Empty, string.Empty, null, amountError);
        }

        var type = request.Type?.Trim().ToLowerInvariant() ?? string.Empty;
        if (type is not ("deposit" or "withdrawal"))
        {
            return (
                0m,
                string.Empty,
                string.Empty,
                null,
                "Contribution type must be 'deposit' or 'withdrawal'."
            );
        }

        var trimmedDate = request.ContributedOn?.Trim() ?? string.Empty;
        if (!TryParseIsoDate(trimmedDate, out var parsedDate))
        {
            return (
                0m,
                string.Empty,
                string.Empty,
                null,
                "Contribution date must use YYYY-MM-DD format."
            );
        }

        var (notes, notesError) = ValidateNotes(request.Notes);
        if (notesError is not null)
        {
            return (0m, string.Empty, string.Empty, null, notesError);
        }

        return (
            amount,
            type,
            parsedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            notes,
            null
        );
    }

    private static (decimal Value, string? Error) ValidatePositiveAmount(
        decimal? rawAmount,
        string fieldLabel
    )
    {
        if (rawAmount is null || rawAmount <= 0m)
        {
            return (0m, $"{fieldLabel} must be greater than zero.");
        }

        var value = rawAmount.Value;
        if (value > MaxAmount)
        {
            return (0m, $"{fieldLabel} is too large.");
        }

        if (decimal.Round(value, 2) != value)
        {
            return (0m, $"{fieldLabel} can have at most 2 decimal places.");
        }

        return (value, null);
    }

    private static (string? Notes, string? Error) ValidateNotes(string? rawNotes)
    {
        if (string.IsNullOrWhiteSpace(rawNotes))
        {
            return (null, null);
        }

        var trimmed = rawNotes.Trim();
        if (trimmed.Length > MaxNotesLength)
        {
            return (null, $"Notes must be {MaxNotesLength} characters or fewer.");
        }

        return (trimmed, null);
    }

    private static bool TryParseIsoDate(string value, out DateOnly date) =>
        DateOnly.TryParseExact(
            value,
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out date
        );
}
