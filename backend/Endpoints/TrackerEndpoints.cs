// The purpose of this file is to expose authenticated /api/trackers endpoints
// and validate tracker date ranges and per-month budget amounts.

using System.Globalization;
using backend.Middleware;
using backend.Models;
using backend.Repositories;

namespace backend.Endpoints;

public static class TrackerEndpoints
{
    private const decimal MaxAmount = 9_999_999_999.99m;

    public static void MapTrackerEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/trackers",
                async (
                    HttpContext httpContext,
                    TrackerRepository trackerRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var trackers = await trackerRepository.ListAsync(user.Id, ct);
                    return Results.Ok(trackers);
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/trackers",
                async (
                    SaveTrackerRequest request,
                    HttpContext httpContext,
                    TrackerRepository trackerRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = ValidateTrackerRequest(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(new ErrorResponse(error ?? "Invalid tracker."));
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await trackerRepository.CreateAsync(user.Id, validated, ct);
                    if (result.StatusCode != StatusCodes.Status201Created || result.Tracker is null)
                    {
                        return Results.Json(
                            new ErrorResponse(result.Error ?? "Failed to create tracker."),
                            statusCode: result.StatusCode
                        );
                    }

                    return Results.Created($"/api/trackers/{result.Tracker.Id}", result.Tracker);
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/trackers/{id:guid}",
                async (
                    Guid id,
                    SaveTrackerRequest request,
                    HttpContext httpContext,
                    TrackerRepository trackerRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = ValidateTrackerRequest(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(new ErrorResponse(error ?? "Invalid tracker."));
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await trackerRepository.UpdateAsync(user.Id, id, validated, ct);
                    if (result.StatusCode != StatusCodes.Status200OK || result.Tracker is null)
                    {
                        return Results.Json(
                            new ErrorResponse(result.Error ?? "Failed to update tracker."),
                            statusCode: result.StatusCode
                        );
                    }

                    return Results.Ok(result.Tracker);
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/trackers/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    TrackerRepository trackerRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await trackerRepository.DeleteAsync(user.Id, id, ct);
                    return result.StatusCode == StatusCodes.Status204NoContent
                        ? Results.NoContent()
                        : Results.Json(
                            new ErrorResponse(result.Error ?? "Failed to delete tracker."),
                            statusCode: result.StatusCode
                        );
                }
            )
            .RequireAuth();
    }

    // Parses YYYY-MM into 1-indexed DB month numbers (1..12); API responses convert back to 0..11.
    internal static bool TryParseMonthKey(string? raw, out YearMonth yearMonth)
    {
        yearMonth = default!;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return false;
        }

        var trimmed = raw.Trim();
        if (
            trimmed.Length != 7
            || trimmed[4] != '-'
            || !int.TryParse(
                trimmed[..4],
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out var year
            )
            || !int.TryParse(
                trimmed[5..],
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out var month
            )
        )
        {
            return false;
        }

        if (year is < 1900 or > 2200 || month is < 1 or > 12)
        {
            return false;
        }

        yearMonth = new YearMonth(year, month);
        return true;
    }

    private static (ValidatedTrackerInput? Input, string? Error) ValidateTrackerRequest(
        SaveTrackerRequest request
    )
    {
        if (!TryParseMonthKey(request.StartMonthKey, out var start))
        {
            return (null, "Enter a valid start month (YYYY-MM).");
        }

        if (!TryParseMonthKey(request.EndMonthKey, out var end))
        {
            return (null, "Enter a valid end month (YYYY-MM).");
        }

        if (end.CompareTo(start) < 0)
        {
            return (null, "End month must be the same as or after the start month.");
        }

        if (request.Months is null || request.Months.Count == 0)
        {
            return (null, "Provide a budget for each month in the range.");
        }

        var expectedMonths = new List<YearMonth>();
        var cursor = start;
        while (cursor.CompareTo(end) <= 0)
        {
            expectedMonths.Add(cursor);
            // Cap ranges at 10 years so a mistyped year cannot generate an unbounded allocation batch.
            if (expectedMonths.Count > 120)
            {
                return (null, "Tracker range cannot exceed 120 months.");
            }
            cursor = cursor.NextMonth();
        }

        var budgetsByMonth = new Dictionary<YearMonth, decimal>();
        foreach (var entry in request.Months)
        {
            if (!TryParseMonthKey(entry.MonthKey, out var ym))
            {
                return (null, "Each month entry must have a valid monthKey (YYYY-MM).");
            }

            if (ym.CompareTo(start) < 0 || ym.CompareTo(end) > 0)
            {
                return (null, $"{ym.ToDisplayName()} is outside the tracker range.");
            }

            if (entry.Budget <= 0 || entry.Budget > MaxAmount)
            {
                return (null, $"Enter a valid budget greater than 0 for {ym.ToDisplayName()}.");
            }

            if (decimal.Round(entry.Budget, 2) != entry.Budget)
            {
                return (
                    null,
                    $"Budget for {ym.ToDisplayName()} cannot have more than 2 decimal places."
                );
            }

            if (!budgetsByMonth.TryAdd(ym, entry.Budget))
            {
                return (null, $"Duplicate budget entry for {ym.ToDisplayName()}.");
            }
        }

        var validatedMonths = new List<(YearMonth YearMonth, decimal Budget)>(expectedMonths.Count);
        foreach (var ym in expectedMonths)
        {
            if (!budgetsByMonth.TryGetValue(ym, out var budget))
            {
                return (null, $"Missing budget amount for {ym.ToDisplayName()}.");
            }

            validatedMonths.Add((ym, budget));
        }

        return (
            new ValidatedTrackerInput(
                start,
                end,
                request.CarryOverFromPrevious ?? true,
                validatedMonths
            ),
            null
        );
    }
}
