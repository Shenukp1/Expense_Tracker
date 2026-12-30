// The purpose of this file is to expose authenticated /api/transactions endpoints
// and validate search filters and transaction create/update payloads.

using System.Globalization;
using backend.Middleware;
using backend.Models;
using backend.Repositories;

namespace backend.Endpoints;

public static class TransactionEndpoints
{
    private const decimal MaxAmount = 9_999_999_999.99m;
    private const int MaxNameLength = 100;
    private const int MaxNotesLength = 2000;

    public static void MapTransactionEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/transactions",
                async (
                    string? q,
                    string? categoryId,
                    string? type,
                    string? from,
                    string? to,
                    HttpContext httpContext,
                    TransactionRepository transactionRepository,
                    CancellationToken ct
                ) =>
                {
                    var (filter, error) = ValidateSearchFilter(q, categoryId, type, from, to);
                    if (error is not null || filter is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid search filter.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var transactions = await transactionRepository.SearchAsync(user.Id, filter, ct);
                    return Results.Ok(transactions);
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/transactions",
                async (
                    SaveTransactionRequest request,
                    HttpContext httpContext,
                    TransactionRepository transactionRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = ValidateTransactionRequest(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid transaction.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await transactionRepository.CreateAsync(user.Id, validated, ct);
                    if (
                        result.StatusCode != StatusCodes.Status201Created
                        || result.Transaction is null
                    )
                    {
                        return Results.Json(
                            new ErrorResponse(result.Error ?? "Failed to create transaction."),
                            statusCode: result.StatusCode
                        );
                    }

                    return Results.Created(
                        $"/api/transactions/{result.Transaction.Id}",
                        result.Transaction
                    );
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/transactions/{id:guid}",
                async (
                    Guid id,
                    SaveTransactionRequest request,
                    HttpContext httpContext,
                    TransactionRepository transactionRepository,
                    CancellationToken ct
                ) =>
                {
                    var (validated, error) = ValidateTransactionRequest(request);
                    if (error is not null || validated is null)
                    {
                        return Results.BadRequest(
                            new ErrorResponse(error ?? "Invalid transaction.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var result = await transactionRepository.UpdateAsync(
                        user.Id,
                        id,
                        validated,
                        ct
                    );
                    if (result.StatusCode != StatusCodes.Status200OK || result.Transaction is null)
                    {
                        return Results.Json(
                            new ErrorResponse(result.Error ?? "Failed to update transaction."),
                            statusCode: result.StatusCode
                        );
                    }

                    return Results.Ok(result.Transaction);
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/transactions/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    TransactionRepository transactionRepository,
                    CancellationToken ct
                ) =>
                {
                    var user = httpContext.GetAuthenticatedUser()!;
                    var deleted = await transactionRepository.DeleteAsync(user.Id, id, ct);
                    return deleted
                        ? Results.NoContent()
                        : Results.NotFound(new ErrorResponse("Transaction not found."));
                }
            )
            .RequireAuth();
    }

    private static (TransactionSearchFilter? Filter, string? Error) ValidateSearchFilter(
        string? q,
        string? rawCategoryId,
        string? rawType,
        string? rawFrom,
        string? rawTo
    )
    {
        Guid? categoryId = null;
        if (!string.IsNullOrWhiteSpace(rawCategoryId))
        {
            if (!Guid.TryParse(rawCategoryId.Trim(), out var parsedCategoryId))
            {
                return (null, "Invalid category filter.");
            }

            categoryId = parsedCategoryId;
        }

        string? normalizedType = null;
        if (!string.IsNullOrWhiteSpace(rawType))
        {
            normalizedType = rawType.Trim().ToLowerInvariant();
            if (normalizedType is not ("expense" or "deposit"))
            {
                return (null, "Type filter must be 'expense' or 'deposit'.");
            }
        }

        DateOnly? from = null;
        if (!string.IsNullOrWhiteSpace(rawFrom))
        {
            if (!TryParseDate(rawFrom, out var parsedFrom))
            {
                return (null, "Invalid 'from' date (expected YYYY-MM-DD).");
            }

            from = parsedFrom;
        }

        DateOnly? to = null;
        if (!string.IsNullOrWhiteSpace(rawTo))
        {
            if (!TryParseDate(rawTo, out var parsedTo))
            {
                return (null, "Invalid 'to' date (expected YYYY-MM-DD).");
            }

            to = parsedTo;
        }

        if (from is not null && to is not null && from.Value > to.Value)
        {
            return (null, "'from' date cannot be after 'to' date.");
        }

        var trimmedQuery = string.IsNullOrWhiteSpace(q) ? null : q.Trim();
        return (
            new TransactionSearchFilter(trimmedQuery, categoryId, normalizedType, from, to),
            null
        );
    }

    private static (ValidatedTransactionInput? Input, string? Error) ValidateTransactionRequest(
        SaveTransactionRequest request
    )
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length == 0)
        {
            return (null, "Enter a transaction name.");
        }

        if (name.Length > MaxNameLength)
        {
            return (null, $"Transaction name cannot exceed {MaxNameLength} characters.");
        }

        if (request.Amount <= 0 || request.Amount > MaxAmount)
        {
            return (null, "Enter a valid amount greater than 0.");
        }

        if (decimal.Round(request.Amount, 2) != request.Amount)
        {
            return (null, "Amount cannot have more than 2 decimal places.");
        }

        var type = request.Type?.Trim().ToLowerInvariant() ?? string.Empty;
        if (type is not ("expense" or "deposit"))
        {
            return (null, "Transaction type must be 'expense' or 'deposit'.");
        }

        // Accept either monthAllocationId or monthKey so callers can target a month either way.
        YearMonth? month = null;
        if (request.MonthAllocationId is null || request.MonthAllocationId == Guid.Empty)
        {
            if (!TrackerEndpoints.TryParseMonthKey(request.MonthKey, out var parsedMonth))
            {
                return (null, "Select a valid budget month.");
            }

            month = parsedMonth;
        }
        else if (!string.IsNullOrWhiteSpace(request.MonthKey))
        {
            if (!TrackerEndpoints.TryParseMonthKey(request.MonthKey, out var parsedMonth))
            {
                return (null, "Select a valid budget month.");
            }

            month = parsedMonth;
        }

        // Default blank dates to the first of the target month (or today UTC if only allocation ID was sent).
        DateOnly occurredOn;
        if (string.IsNullOrWhiteSpace(request.OccurredOn))
        {
            occurredOn = month is not null
                ? new DateOnly(month.Year, month.Month, 1)
                : DateOnly.FromDateTime(DateTime.UtcNow);
        }
        else if (!TryParseDate(request.OccurredOn, out occurredOn))
        {
            return (null, "Enter a valid transaction date (YYYY-MM-DD).");
        }

        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        if (notes is not null && notes.Length > MaxNotesLength)
        {
            return (null, $"Notes cannot exceed {MaxNotesLength} characters.");
        }

        var allocationId =
            request.MonthAllocationId is { } id && id != Guid.Empty ? id : (Guid?)null;
        var categoryId =
            request.CategoryId is { } catId && catId != Guid.Empty ? catId : (Guid?)null;

        return (
            new ValidatedTransactionInput(
                allocationId,
                month,
                categoryId,
                name,
                request.Amount,
                type,
                occurredOn,
                notes
            ),
            null
        );
    }

    private static bool TryParseDate(string raw, out DateOnly date) =>
        DateOnly.TryParseExact(
            raw.Trim(),
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out date
        );
}
