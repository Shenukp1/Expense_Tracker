// The purpose of this file is to expose authenticated endpoints for recurring
// commitments, monthly views, archiving, and occurrence status updates.

using backend.Middleware;
using backend.Models;
using backend.Repositories;
using backend.Services;

namespace backend.Endpoints;

public static class RecurringEndpoints
{
    private const decimal MaxAmount = 9_999_999_999.99m;

    public static void MapRecurringEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/recurring",
                async (
                    string? month,
                    HttpContext httpContext,
                    RecurringRepository recurringRepository,
                    CancellationToken ct
                ) =>
                {
                    int year;
                    int monthNumber;

                    if (string.IsNullOrWhiteSpace(month))
                    {
                        var now = DateTime.UtcNow;
                        year = now.Year;
                        monthNumber = now.Month;
                    }
                    else if (!CadenceCalculator.TryParseMonthKey(month, out year, out monthNumber))
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Month must use YYYY-MM format.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await recurringRepository.GetMonthViewAsync(
                        user.Id,
                        year,
                        monthNumber,
                        ct
                    );
                    return Results.Ok(result);
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/recurring",
                async (
                    RecurringCommitmentRequest request,
                    HttpContext httpContext,
                    RecurringRepository recurringRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = Validate(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid recurring commitment.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var refError = await ValidateReferencesAsync(
                        recurringRepository,
                        user.Id,
                        validated,
                        ct
                    );
                    if (refError is not null)
                    {
                        return Results.NotFound(new ErrorResponse(refError));
                    }

                    var created = await recurringRepository.CreateAsync(user.Id, validated, ct);
                    return Results.Created($"/api/recurring/{created.Id}", created);
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/recurring/{id:guid}",
                async (
                    Guid id,
                    RecurringCommitmentRequest request,
                    HttpContext httpContext,
                    RecurringRepository recurringRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = Validate(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid recurring commitment.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var refError = await ValidateReferencesAsync(
                        recurringRepository,
                        user.Id,
                        validated,
                        ct
                    );
                    if (refError is not null)
                    {
                        return Results.NotFound(new ErrorResponse(refError));
                    }

                    var updated = await recurringRepository.UpdateAsync(user.Id, id, validated, ct);
                    return updated is null
                        ? Results.NotFound(new ErrorResponse("Recurring commitment not found."))
                        : Results.Ok(updated);
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/recurring/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    RecurringRepository recurringRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var today = DateOnly.FromDateTime(DateTime.UtcNow);
                    // Archive instead of hard-deleting so historical occurrences stay visible.
                    var archived = await recurringRepository.ArchiveAsync(user.Id, id, today, ct);
                    return archived is null
                        ? Results.NotFound(new ErrorResponse("Recurring commitment not found."))
                        : Results.Ok(archived);
                }
            )
            .RequireAuth();

        app.MapPatch(
                "/api/recurring/occurrences/{id:guid}",
                async (
                    Guid id,
                    UpdateOccurrenceRequest request,
                    HttpContext httpContext,
                    RecurringRepository recurringRepository,
                    CancellationToken ct
                ) =>
                {
                    var status = request.Status?.Trim().ToLowerInvariant() ?? string.Empty;
                    if (!RecurringConstants.OccurrenceStatuses.Contains(status))
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Status must be 'unpaid', 'paid', or 'skipped'.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await recurringRepository.UpdateOccurrenceStatusAsync(
                        user.Id,
                        id,
                        status,
                        request.PostToBudget ?? false,
                        request.CategoryId,
                        ct
                    );

                    return result.Outcome switch
                    {
                        OccurrenceUpdateOutcome.Ok => Results.Ok(result.Occurrence),
                        OccurrenceUpdateOutcome.NotFound => Results.NotFound(
                            new ErrorResponse(
                                result.ErrorMessage ?? "Recurring occurrence not found."
                            )
                        ),
                        OccurrenceUpdateOutcome.CategoryNotFound => Results.NotFound(
                            new ErrorResponse(result.ErrorMessage ?? "Category not found.")
                        ),
                        // Return 409 when postToBudget targets a month with no budget tracker yet.
                        OccurrenceUpdateOutcome.MissingMonthAllocation => Results.Conflict(
                            new ErrorResponse(
                                result.ErrorMessage ?? "No budget tracker exists for this month."
                            )
                        ),
                        _ => Results.BadRequest(new ErrorResponse("Invalid request.")),
                    };
                }
            )
            .RequireAuth();
    }

    private static (ValidatedRecurringCommitment? Value, string? Error) Validate(
        RecurringCommitmentRequest request
    )
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length is 0 or > 100)
        {
            return (null, "Name is required and must be 100 characters or fewer.");
        }

        if (request.Amount is null || request.Amount <= 0m || request.Amount > MaxAmount)
        {
            return (null, "Amount must be greater than zero.");
        }

        var commitmentType = string.IsNullOrWhiteSpace(request.CommitmentType)
            ? "bill"
            : request.CommitmentType.Trim().ToLowerInvariant();
        if (!RecurringConstants.CommitmentTypes.Contains(commitmentType))
        {
            return (null, "Commitment type must be 'bill' or 'savings'.");
        }

        // Only savings commitments can be linked to a savings goal.
        if (
            string.Equals(commitmentType, "bill", StringComparison.Ordinal)
            && request.SavingsGoalId.HasValue
        )
        {
            return (null, "Bill commitments cannot be linked to a savings goal.");
        }

        var cadence = request.Cadence?.Trim().ToLowerInvariant() ?? string.Empty;
        if (!RecurringConstants.RecurringCadences.Contains(cadence))
        {
            return (null, "Invalid cadence for recurring commitment.");
        }

        if (request.StartDate is null)
        {
            return (null, "Start date is required.");
        }

        if (request.EndDate.HasValue && request.EndDate.Value < request.StartDate.Value)
        {
            return (null, "End date cannot be earlier than start date.");
        }

        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        var roundedAmount = Math.Round(request.Amount.Value, 2, MidpointRounding.AwayFromZero);

        return (
            new ValidatedRecurringCommitment(
                name,
                roundedAmount,
                commitmentType,
                cadence,
                request.StartDate.Value,
                request.EndDate,
                request.CategoryId,
                request.SavingsGoalId,
                request.IsActive ?? true,
                notes
            ),
            null
        );
    }

    // Check user ownership of optional foreign keys so callers cannot link another user's records.
    private static async Task<string?> ValidateReferencesAsync(
        RecurringRepository recurringRepository,
        Guid userId,
        ValidatedRecurringCommitment input,
        CancellationToken ct
    )
    {
        if (
            input.CategoryId.HasValue
            && !await recurringRepository.CategoryExistsAsync(userId, input.CategoryId.Value, ct)
        )
        {
            return "Category not found.";
        }

        if (
            input.SavingsGoalId.HasValue
            && !await recurringRepository.SavingsGoalExistsAsync(
                userId,
                input.SavingsGoalId.Value,
                ct
            )
        )
        {
            return "Savings goal not found.";
        }

        return null;
    }
}
