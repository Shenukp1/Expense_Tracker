// The purpose of this file is to expose authenticated CRUD and monthly projection
// endpoints for income streams.

using backend.Middleware;
using backend.Models;
using backend.Repositories;
using backend.Services;

namespace backend.Endpoints;

public static class IncomeEndpoints
{
    private const decimal MaxAmount = 9_999_999_999.99m;

    public static void MapIncomeEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/income-streams",
                async (
                    string? month,
                    HttpContext httpContext,
                    IncomeRepository incomeRepository,
                    CancellationToken ct
                ) =>
                {
                    int? year = null;
                    int? monthNumber = null;
                    string? normalizedMonth = null;

                    if (!string.IsNullOrWhiteSpace(month))
                    {
                        if (!CadenceCalculator.TryParseMonthKey(month, out var y, out var m))
                        {
                            return Results.BadRequest(
                                new ErrorResponse("Month must use YYYY-MM format.")
                            );
                        }

                        year = y;
                        monthNumber = m;
                        normalizedMonth = CadenceCalculator.FormatMonthKey(y, m);
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var streams = await incomeRepository.ListAsync(user.Id, ct);

                    // Only compute projected monthly amounts when ?month= is supplied.
                    if (year.HasValue && monthNumber.HasValue)
                    {
                        var projected = streams
                            .Select(s =>
                                s with
                                {
                                    ProjectedMonthlyAmount = CadenceCalculator.ProjectMonthlyAmount(
                                        s.Cadence,
                                        s.Amount,
                                        s.StartDate,
                                        s.EndDate,
                                        year.Value,
                                        monthNumber.Value,
                                        s.IsActive
                                    ),
                                }
                            )
                            .ToList();

                        var total = projected.Sum(s => s.ProjectedMonthlyAmount ?? 0m);
                        return Results.Ok(
                            new IncomeStreamsResponse(projected, normalizedMonth, total)
                        );
                    }

                    return Results.Ok(new IncomeStreamsResponse(streams, null, null));
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/income-streams",
                async (
                    IncomeStreamRequest request,
                    HttpContext httpContext,
                    IncomeRepository incomeRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = Validate(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid income stream.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var created = await incomeRepository.CreateAsync(user.Id, validated, ct);
                    return Results.Created($"/api/income-streams/{created.Id}", created);
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/income-streams/{id:guid}",
                async (
                    Guid id,
                    IncomeStreamRequest request,
                    HttpContext httpContext,
                    IncomeRepository incomeRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = Validate(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid income stream.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var updated = await incomeRepository.UpdateAsync(user.Id, id, validated, ct);
                    return updated is null
                        ? Results.NotFound(new ErrorResponse("Income stream not found."))
                        : Results.Ok(updated);
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/income-streams/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    IncomeRepository incomeRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var deleted = await incomeRepository.DeleteAsync(user.Id, id, ct);
                    return deleted
                        ? Results.NoContent()
                        : Results.NotFound(new ErrorResponse("Income stream not found."));
                }
            )
            .RequireAuth();
    }

    private static (ValidatedIncomeStream? Value, string? Error) Validate(
        IncomeStreamRequest request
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

        var cadence = request.Cadence?.Trim().ToLowerInvariant() ?? string.Empty;
        if (!RecurringConstants.IncomeCadences.Contains(cadence))
        {
            return (null, "Invalid cadence for income stream.");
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
        // Round away from zero to match standard currency cents stored in Postgres.
        var roundedAmount = Math.Round(request.Amount.Value, 2, MidpointRounding.AwayFromZero);

        return (
            new ValidatedIncomeStream(
                name,
                roundedAmount,
                cadence,
                request.StartDate.Value,
                request.EndDate,
                request.IsActive ?? true,
                notes
            ),
            null
        );
    }
}
