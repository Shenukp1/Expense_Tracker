// The purpose of this file is to expose authenticated CSV export, preview, and transactional import endpoints.
using System.Globalization;
using System.Text;
using backend.Middleware;
using backend.Models;
using backend.Services;
using Dapper;
using Npgsql;

namespace backend.Endpoints;

public static class CsvEndpoints
{
    public static void MapCsvEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/csv/export",
                async (
                    string? from,
                    string? to,
                    HttpContext httpContext,
                    NpgsqlDataSource dataSource,
                    CancellationToken ct
                ) =>
                {
                    DateOnly? fromDate = null;
                    DateOnly? toDate = null;

                    if (!string.IsNullOrWhiteSpace(from))
                    {
                        if (!DashboardMath.TryParseYearMonth(from, out var fromYm))
                        {
                            return Results.BadRequest(
                                new ErrorResponse("Query parameter 'from' must use YYYY-MM format.")
                            );
                        }
                        fromDate = fromYm.FirstDay;
                    }

                    if (!string.IsNullOrWhiteSpace(to))
                    {
                        if (!DashboardMath.TryParseYearMonth(to, out var toYm))
                        {
                            return Results.BadRequest(
                                new ErrorResponse("Query parameter 'to' must use YYYY-MM format.")
                            );
                        }
                        toDate = toYm.LastDay;
                    }

                    if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
                    {
                        return Results.BadRequest(
                            new ErrorResponse("'from' month must be on or before 'to' month.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    await using var conn = await dataSource.OpenConnectionAsync(ct);

                    const string sql = """
                        SELECT
                            TO_CHAR(t.occurred_on, 'YYYY-MM-DD') AS date,
                            t.name,
                            t.amount,
                            t.type,
                            c.name AS category,
                            t.notes
                        FROM transactions t
                        LEFT JOIN categories c
                            ON c.id = t.category_id AND c.user_id = t.user_id
                        WHERE t.user_id = @UserId
                          AND (@FromDate IS NULL OR t.occurred_on >= CAST(@FromDate AS DATE))
                          AND (@ToDate IS NULL OR t.occurred_on <= CAST(@ToDate AS DATE))
                        ORDER BY t.occurred_on ASC, t.created_at ASC, t.id ASC;
                        """;

                    var rows = (
                        await conn.QueryAsync<ExportQueryRow>(
                            new CommandDefinition(
                                sql,
                                new
                                {
                                    UserId = user.Id,
                                    FromDate = fromDate?.ToString(
                                        "yyyy-MM-dd",
                                        CultureInfo.InvariantCulture
                                    ),
                                    ToDate = toDate?.ToString(
                                        "yyyy-MM-dd",
                                        CultureInfo.InvariantCulture
                                    ),
                                },
                                cancellationToken: ct
                            )
                        )
                    ).Select(r => new CsvExportRow(
                        r.Date,
                        r.Name,
                        r.Amount,
                        r.Type,
                        r.Category,
                        r.Notes
                    ));

                    var csv = CsvService.SerializeExport(rows);
                    return Results.File(
                        Encoding.UTF8.GetBytes(csv),
                        "text/csv; charset=utf-8",
                        "budget-tracker-export.csv"
                    );
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/csv/preview",
                async (
                    CsvPreviewRequest request,
                    HttpContext httpContext,
                    NpgsqlDataSource dataSource,
                    CancellationToken ct
                ) =>
                {
                    if (string.IsNullOrWhiteSpace(request.CsvContent))
                    {
                        return Results.BadRequest(new ErrorResponse("CSV content is required."));
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    await using var conn = await dataSource.OpenConnectionAsync(ct);

                    var existingMonths = await LoadExistingMonthsAsync(conn, user.Id, ct);
                    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
                    // Rows whose month has no existing month_allocation are flagged as skipped rather than
                    // auto-creating trackers, keeping every imported transaction tied to a user-owned budget.
                    var preview = CsvService.Preview(
                        request.CsvContent,
                        request.Mapping,
                        existingMonths.Keys.ToHashSet()
                    );

                    return Results.Ok(preview);
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/csv/import",
                async (
                    CsvImportRequest request,
                    HttpContext httpContext,
                    NpgsqlDataSource dataSource,
                    CancellationToken ct
                ) =>
                {
                    var hasRows = request.Rows is not null;
                    var hasCsv = !string.IsNullOrWhiteSpace(request.CsvContent);
                    if (!hasRows && !hasCsv)
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Provide either rows or csvContent to import.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    await using var conn = await dataSource.OpenConnectionAsync(ct);
                    await using var tx = await conn.BeginTransactionAsync(ct);

                    var existingMonths = await LoadExistingMonthsAsync(conn, user.Id, ct, tx);
                    List<CsvTransactionRow> rowsToImport = [];
                    var skippedCount = 0;

                    if (hasRows)
                    {
                        foreach (var row in request.Rows!)
                        {
                            var (validated, error) = CsvService.ValidateTransactionRow(row);
                            if (error is not null || validated is null)
                            {
                                return Results.BadRequest(
                                    new ErrorResponse($"Row {row.RowNumber}: {error}")
                                );
                            }

                            rowsToImport.Add(validated);
                        }
                    }
                    else
                    {
                        var preview = CsvService.Preview(
                            request.CsvContent,
                            request.Mapping,
                            existingMonths.Keys.ToHashSet()
                        );
                        rowsToImport.AddRange(preview.ReadyRows);
                        skippedCount += preview.SkippedRows.Count + preview.ErrorRows.Count;
                    }

                    var categories = (
                        await conn.QueryAsync<CategoryLookupRow>(
                            new CommandDefinition(
                                "SELECT id, name FROM categories WHERE user_id = @UserId;",
                                new { UserId = user.Id },
                                transaction: tx,
                                cancellationToken: ct
                            )
                        )
                    ).ToDictionary(
                        c => c.Name.Trim().ToLowerInvariant(),
                        c => c.Id,
                        StringComparer.Ordinal
                    );

                    var importedCount = 0;

                    foreach (var row in rowsToImport)
                    {
                        var date = DateOnly.ParseExact(
                            row.Date,
                            "yyyy-MM-dd",
                            CultureInfo.InvariantCulture
                        );
                        if (
                            !existingMonths.TryGetValue(
                                (date.Year, date.Month),
                                out var allocationId
                            )
                        )
                        {
                            skippedCount++;
                            continue;
                        }

                        Guid? categoryId = null;
                        if (!string.IsNullOrWhiteSpace(row.CategoryName))
                        {
                            var trimmedCategory = row.CategoryName.Trim();
                            var key = trimmedCategory.ToLowerInvariant();
                            if (!categories.TryGetValue(key, out var existingId))
                            {
                                existingId = await conn.QuerySingleAsync<Guid>(
                                    new CommandDefinition(
                                        // Match categories case-insensitively and reuse existing rows atomically within the import transaction.
                                        """
                                        INSERT INTO categories (user_id, name)
                                        VALUES (@UserId, @Name)
                                        ON CONFLICT (user_id, LOWER(name))
                                        DO UPDATE SET name = categories.name
                                        RETURNING id;
                                        """,
                                        new { UserId = user.Id, Name = trimmedCategory },
                                        transaction: tx,
                                        cancellationToken: ct
                                    )
                                );
                                categories[key] = existingId;
                            }

                            categoryId = existingId;
                        }

                        await conn.ExecuteAsync(
                            new CommandDefinition(
                                """
                                INSERT INTO transactions (
                                    user_id,
                                    month_allocation_id,
                                    category_id,
                                    name,
                                    amount,
                                    type,
                                    occurred_on,
                                    notes
                                )
                                VALUES (
                                    @UserId,
                                    @MonthAllocationId,
                                    @CategoryId,
                                    @Name,
                                    @Amount,
                                    @Type,
                                    CAST(@OccurredOn AS DATE),
                                    @Notes
                                );
                                """,
                                new
                                {
                                    UserId = user.Id,
                                    MonthAllocationId = allocationId,
                                    CategoryId = categoryId,
                                    row.Name,
                                    row.Amount,
                                    row.Type,
                                    OccurredOn = row.Date,
                                    row.Notes,
                                },
                                transaction: tx,
                                cancellationToken: ct
                            )
                        );
                        importedCount++;
                    }

                    await tx.CommitAsync(ct);
                    return Results.Ok(new CsvImportResponse(importedCount, skippedCount));
                }
            )
            .RequireAuth();
    }

    private static async Task<Dictionary<(int Year, int Month), Guid>> LoadExistingMonthsAsync(
        NpgsqlConnection conn,
        Guid userId,
        CancellationToken ct,
        NpgsqlTransaction? tx = null
    )
    {
        var rows = await conn.QueryAsync<AllocationLookupRow>(
            new CommandDefinition(
                "SELECT id, year, month FROM month_allocations WHERE user_id = @UserId;",
                new { UserId = userId },
                transaction: tx,
                cancellationToken: ct
            )
        );

        return rows.ToDictionary(r => ((int)r.Year, (int)r.Month), r => r.Id);
    }

    private sealed class AllocationLookupRow
    {
        public Guid Id { get; set; }
        public short Year { get; set; }
        public short Month { get; set; }
    }

    private sealed class CategoryLookupRow
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
    }

    private sealed class ExportQueryRow
    {
        public string Date { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string Type { get; set; } = string.Empty;
        public string? Category { get; set; }
        public string? Notes { get; set; }
    }
}
