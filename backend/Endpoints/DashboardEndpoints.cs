// The purpose of this file is to expose the authenticated cash-flow overview and spending analytics endpoints.
using System.Globalization;
using backend.Middleware;
using backend.Models;
using backend.Services;
using Dapper;
using Npgsql;

namespace backend.Endpoints;

public static class DashboardEndpoints
{
    public static void MapDashboardEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/dashboard/cashflow",
                async (
                    string? month,
                    HttpContext httpContext,
                    NpgsqlDataSource dataSource,
                    CancellationToken ct
                ) =>
                {
                    DashboardYearMonth targetMonth;
                    if (string.IsNullOrWhiteSpace(month))
                    {
                        targetMonth = DashboardMath.CurrentUtcYearMonth();
                    }
                    else if (!DashboardMath.TryParseYearMonth(month, out targetMonth))
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Query parameter 'month' must use YYYY-MM format.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    var monthStart = targetMonth.FirstDay;
                    var monthEnd = targetMonth.LastDay;

                    await using var conn = await dataSource.OpenConnectionAsync(ct);

                    var incomeRows = (
                        await conn.QueryAsync<IncomeRow>(
                            new CommandDefinition(
                                """
                                SELECT
                                    amount,
                                    cadence,
                                    TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
                                    TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
                                FROM income_streams
                                WHERE user_id = @UserId AND is_active = TRUE;
                                """,
                                new { UserId = user.Id },
                                cancellationToken: ct
                            )
                        )
                    ).ToList();

                    var projectedIncome = 0m;
                    foreach (var stream in incomeRows)
                    {
                        var start = ParseDate(stream.StartDate);
                        var end = stream.EndDate is null
                            ? (DateOnly?)null
                            : ParseDate(stream.EndDate);
                        var count = DashboardMath
                            .EnumerateDueDates(stream.Cadence, start, end, monthStart, monthEnd)
                            .Count;
                        projectedIncome += stream.Amount * count;
                    }

                    var commitments = (
                        await conn.QueryAsync<CommitmentRow>(
                            new CommandDefinition(
                                """
                                SELECT
                                    id,
                                    amount,
                                    commitment_type,
                                    cadence,
                                    TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
                                    TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
                                    is_active
                                FROM recurring_commitments
                                WHERE user_id = @UserId;
                                """,
                                new { UserId = user.Id },
                                cancellationToken: ct
                            )
                        )
                    ).ToList();

                    var occurrences = (
                        await conn.QueryAsync<OccurrenceRow>(
                            new CommandDefinition(
                                """
                                SELECT
                                    recurring_commitment_id,
                                    TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
                                    amount_due,
                                    status
                                FROM recurring_occurrences
                                WHERE user_id = @UserId AND due_date <= CAST(@MonthEnd AS DATE);
                                """,
                                new
                                {
                                    UserId = user.Id,
                                    MonthEnd = monthEnd.ToString(
                                        "yyyy-MM-dd",
                                        CultureInfo.InvariantCulture
                                    ),
                                },
                                cancellationToken: ct
                            )
                        )
                    ).ToList();

                    var occByCommitment = occurrences
                        .GroupBy(o => o.RecurringCommitmentId)
                        .ToDictionary(
                            g => g.Key,
                            g => g.ToDictionary(o => ParseDate(o.DueDate), o => o)
                        );

                    var recurringBillsTotal = 0m;
                    var recurringArrearsTotal = 0m;
                    var recurringSavingsTotal = 0m;

                    foreach (var commitment in commitments)
                    {
                        var start = ParseDate(commitment.StartDate);
                        var end = commitment.EndDate is null
                            ? (DateOnly?)null
                            : ParseDate(commitment.EndDate);
                        occByCommitment.TryGetValue(commitment.Id, out var existingMap);

                        var dueDates = new SortedSet<DateOnly>();
                        if (commitment.IsActive)
                        {
                            foreach (
                                var d in DashboardMath.EnumerateDueDates(
                                    commitment.Cadence,
                                    start,
                                    end,
                                    start,
                                    monthEnd
                                )
                            )
                            {
                                dueDates.Add(d);
                            }
                        }

                        if (existingMap is not null)
                        {
                            foreach (var d in existingMap.Keys)
                            {
                                if (d <= monthEnd)
                                {
                                    dueDates.Add(d);
                                }
                            }
                        }

                        foreach (var dueDate in dueDates)
                        {
                            OccurrenceRow? occ = null;
                            existingMap?.TryGetValue(dueDate, out occ);

                            if (
                                occ is not null
                                && string.Equals(occ.Status, "skipped", StringComparison.Ordinal)
                            )
                            {
                                continue;
                            }

                            var amountDue = occ?.AmountDue ?? commitment.Amount;

                            // Count both materialized unpaid rows and lazy unmaterialized past dues as arrears.
                            if (dueDate < monthStart)
                            {
                                var isUnpaid =
                                    occ is null
                                    || string.Equals(
                                        occ.Status,
                                        "unpaid",
                                        StringComparison.Ordinal
                                    );
                                if (isUnpaid)
                                {
                                    recurringArrearsTotal += amountDue;
                                }
                            }
                            else if (
                                string.Equals(
                                    commitment.CommitmentType,
                                    "savings",
                                    StringComparison.Ordinal
                                )
                            )
                            {
                                recurringSavingsTotal += amountDue;
                            }
                            else
                            {
                                recurringBillsTotal += amountDue;
                            }
                        }
                    }

                    var freelySpendable =
                        projectedIncome - recurringBillsTotal - recurringSavingsTotal;

                    var allocations = await LoadAllocationInputsAsync(
                        conn,
                        user.Id,
                        targetMonth,
                        ct
                    );
                    var rolloverMap = DashboardMath.ComputeRolloverMap(allocations);
                    var hasBudgetTracker = rolloverMap.TryGetValue(
                        targetMonth,
                        out var monthRollover
                    );

                    var savingsSummary = await conn.QuerySingleAsync<SavingsSummaryRow>(
                        new CommandDefinition(
                            """
                            SELECT
                                (
                                    SELECT COUNT(*)::int
                                    FROM savings_goals
                                    WHERE user_id = @UserId AND is_archived = FALSE
                                ) AS savings_goals_count,
                                COALESCE(
                                    (
                                        SELECT SUM(
                                            CASE WHEN sc.type = 'deposit' THEN sc.amount ELSE -sc.amount END
                                        )
                                        FROM savings_contributions sc
                                        INNER JOIN savings_goals sg ON sg.id = sc.savings_goal_id
                                        WHERE sc.user_id = @UserId
                                          AND sg.user_id = @UserId
                                          AND sg.is_archived = FALSE
                                    ),
                                    0
                                ) AS total_saved;
                            """,
                            new { UserId = user.Id },
                            cancellationToken: ct
                        )
                    );

                    var response = new CashflowOverviewResponse(
                        Month: targetMonth.ToString(),
                        ProjectedIncome: RoundCurrency(projectedIncome),
                        RecurringBillsTotal: RoundCurrency(recurringBillsTotal),
                        RecurringArrearsTotal: RoundCurrency(recurringArrearsTotal),
                        RecurringSavingsTotal: RoundCurrency(recurringSavingsTotal),
                        FreelySpendable: RoundCurrency(freelySpendable),
                        BudgetBase: hasBudgetTracker
                            ? RoundCurrency(monthRollover!.BudgetAmount)
                            : 0m,
                        RolloverIn: hasBudgetTracker
                            ? RoundCurrency(monthRollover!.RolloverIn)
                            : 0m,
                        EffectiveBudget: hasBudgetTracker
                            ? RoundCurrency(monthRollover!.EffectiveBudget)
                            : 0m,
                        ActualExpenses: hasBudgetTracker
                            ? RoundCurrency(monthRollover!.Expenses)
                            : 0m,
                        ActualDeposits: hasBudgetTracker
                            ? RoundCurrency(monthRollover!.Deposits)
                            : 0m,
                        RemainingBudget: hasBudgetTracker
                            ? RoundCurrency(monthRollover!.RemainingBudget)
                            : 0m,
                        HasBudgetTracker: hasBudgetTracker,
                        TotalSaved: RoundCurrency(savingsSummary.TotalSaved),
                        SavingsGoalsCount: savingsSummary.SavingsGoalsCount
                    );

                    return Results.Ok(response);
                }
            )
            .RequireAuth();

        app.MapGet(
                "/api/analytics/spending",
                async (
                    string? from,
                    string? to,
                    HttpContext httpContext,
                    NpgsqlDataSource dataSource,
                    CancellationToken ct
                ) =>
                {
                    var current = DashboardMath.CurrentUtcYearMonth();
                    DashboardYearMonth toMonth = current;
                    DashboardYearMonth fromMonth = current.AddMonths(-5);

                    if (
                        !string.IsNullOrWhiteSpace(to)
                        && !DashboardMath.TryParseYearMonth(to, out toMonth)
                    )
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Query parameter 'to' must use YYYY-MM format.")
                        );
                    }

                    if (
                        !string.IsNullOrWhiteSpace(from)
                        && !DashboardMath.TryParseYearMonth(from, out fromMonth)
                    )
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Query parameter 'from' must use YYYY-MM format.")
                        );
                    }

                    if (string.IsNullOrWhiteSpace(from) && !string.IsNullOrWhiteSpace(to))
                    {
                        fromMonth = toMonth.AddMonths(-5);
                    }

                    if (fromMonth.CompareTo(toMonth) > 0)
                    {
                        return Results.BadRequest(
                            new ErrorResponse("'from' month must be on or before 'to' month.")
                        );
                    }

                    var months = DashboardMath.EnumerateMonths(fromMonth, toMonth);
                    if (months.Count > 60)
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Analytics range cannot exceed 60 months.")
                        );
                    }

                    var user = httpContext.GetAuthenticatedUser()!;
                    await using var conn = await dataSource.OpenConnectionAsync(ct);

                    var allocations = await LoadAllocationInputsAsync(conn, user.Id, toMonth, ct);
                    var rolloverMap = DashboardMath.ComputeRolloverMap(allocations);

                    var trend = months
                        .Select(m =>
                        {
                            if (rolloverMap.TryGetValue(m, out var result))
                            {
                                var netSpent = result.Expenses - result.Deposits;
                                return new MonthlySpendingTrendPoint(
                                    m.ToString(),
                                    RoundCurrency(result.BudgetAmount),
                                    RoundCurrency(result.EffectiveBudget),
                                    RoundCurrency(result.Expenses),
                                    RoundCurrency(result.Deposits),
                                    RoundCurrency(netSpent)
                                );
                            }

                            return new MonthlySpendingTrendPoint(m.ToString(), 0m, 0m, 0m, 0m, 0m);
                        })
                        .ToList();

                    var categoryRows = (
                        await conn.QueryAsync<CategoryBreakdownRow>(
                            new CommandDefinition(
                                """
                                SELECT
                                    c.id AS category_id,
                                    COALESCE(c.name, 'Uncategorized') AS category_name,
                                    SUM(t.amount) AS total_spent,
                                    COUNT(*)::int AS count
                                FROM transactions t
                                INNER JOIN month_allocations ma
                                    ON ma.id = t.month_allocation_id AND ma.user_id = t.user_id
                                LEFT JOIN categories c
                                    ON c.id = t.category_id AND c.user_id = t.user_id
                                WHERE t.user_id = @UserId
                                  AND t.type = 'expense'
                                  AND (ma.year * 12 + (ma.month - 1)) BETWEEN @FromTotal AND @ToTotal
                                GROUP BY c.id, COALESCE(c.name, 'Uncategorized')
                                ORDER BY total_spent DESC, category_name ASC;
                                """,
                                new
                                {
                                    UserId = user.Id,
                                    FromTotal = fromMonth.TotalMonths,
                                    ToTotal = toMonth.TotalMonths,
                                },
                                cancellationToken: ct
                            )
                        )
                    ).ToList();

                    var breakdown = categoryRows
                        .Select(r => new CategorySpendingBreakdownItem(
                            r.CategoryId,
                            r.CategoryName,
                            RoundCurrency(r.TotalSpent),
                            r.Count
                        ))
                        .ToList();

                    return Results.Ok(
                        new SpendingAnalyticsResponse(
                            fromMonth.ToString(),
                            toMonth.ToString(),
                            trend,
                            breakdown
                        )
                    );
                }
            )
            .RequireAuth();
    }

    private static async Task<List<AllocationRolloverInput>> LoadAllocationInputsAsync(
        NpgsqlConnection conn,
        Guid userId,
        DashboardYearMonth upToMonth,
        CancellationToken ct
    )
    {
        const string sql = """
            SELECT
                ma.tracker_id,
                ma.year,
                ma.month,
                mbt.carry_over_from_previous,
                ma.budget_amount,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS expenses,
                COALESCE(SUM(CASE WHEN t.type = 'deposit' THEN t.amount ELSE 0 END), 0) AS deposits
            FROM month_allocations ma
            INNER JOIN monthly_budget_trackers mbt
                ON mbt.id = ma.tracker_id AND mbt.user_id = ma.user_id
            LEFT JOIN transactions t
                ON t.month_allocation_id = ma.id AND t.user_id = ma.user_id
            WHERE ma.user_id = @UserId
              AND (ma.year * 12 + (ma.month - 1)) <= @UpToTotal
            GROUP BY ma.id, ma.tracker_id, ma.year, ma.month, mbt.carry_over_from_previous, ma.budget_amount
            ORDER BY ma.year ASC, ma.month ASC;
            """;

        var rows = await conn.QueryAsync<AllocationRolloverRow>(
            new CommandDefinition(
                sql,
                new { UserId = userId, UpToTotal = upToMonth.TotalMonths },
                cancellationToken: ct
            )
        );

        return rows.Select(r => new AllocationRolloverInput(
                r.TrackerId,
                r.Year,
                r.Month,
                r.CarryOverFromPrevious,
                r.BudgetAmount,
                r.Expenses,
                r.Deposits
            ))
            .ToList();
    }

    private static DateOnly ParseDate(string iso) =>
        DateOnly.ParseExact(iso, "yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static decimal RoundCurrency(decimal value) =>
        Math.Round(value, 2, MidpointRounding.AwayFromZero);

    private sealed class IncomeRow
    {
        public decimal Amount { get; set; }
        public string Cadence { get; set; } = string.Empty;
        public string StartDate { get; set; } = string.Empty;
        public string? EndDate { get; set; }
    }

    private sealed class CommitmentRow
    {
        public Guid Id { get; set; }
        public decimal Amount { get; set; }
        public string CommitmentType { get; set; } = "bill";
        public string Cadence { get; set; } = string.Empty;
        public string StartDate { get; set; } = string.Empty;
        public string? EndDate { get; set; }
        public bool IsActive { get; set; }
    }

    private sealed class OccurrenceRow
    {
        public Guid RecurringCommitmentId { get; set; }
        public string DueDate { get; set; } = string.Empty;
        public decimal AmountDue { get; set; }
        public string Status { get; set; } = "unpaid";
    }

    private sealed class AllocationRolloverRow
    {
        public Guid TrackerId { get; set; }
        public short Year { get; set; }
        public short Month { get; set; }
        public bool CarryOverFromPrevious { get; set; }
        public decimal BudgetAmount { get; set; }
        public decimal Expenses { get; set; }
        public decimal Deposits { get; set; }
    }

    private sealed class SavingsSummaryRow
    {
        public int SavingsGoalsCount { get; set; }
        public decimal TotalSaved { get; set; }
    }

    private sealed class CategoryBreakdownRow
    {
        public Guid? CategoryId { get; set; }
        public string CategoryName { get; set; } = "Uncategorized";
        public decimal TotalSpent { get; set; }
        public int Count { get; set; }
    }
}
