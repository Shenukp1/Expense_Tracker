// The purpose of this file is to persist monthly budget trackers and month
// allocations in PostgreSQL and return them with computed rollover balances.

using backend.Models;
using backend.Services;
using Dapper;
using Npgsql;

namespace backend.Repositories;

public sealed class TrackerRepository(NpgsqlDataSource dataSource)
{
    public async Task<IReadOnlyList<MonthlyBudgetTrackerDto>> ListAsync(
        Guid userId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        return await LoadTrackersAsync(conn, userId, ct);
    }

    public async Task<TrackerMutationResult> CreateAsync(
        Guid userId,
        ValidatedTrackerInput input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        Guid trackerId;
        try
        {
            const string insertTrackerSql = """
                INSERT INTO monthly_budget_trackers
                    (user_id, start_year, start_month, end_year, end_month, carry_over_from_previous)
                VALUES
                    (@UserId, @StartYear, @StartMonth, @EndYear, @EndMonth, @CarryOverFromPrevious)
                RETURNING id;
                """;

            trackerId = await conn.QuerySingleAsync<Guid>(
                new CommandDefinition(
                    insertTrackerSql,
                    new
                    {
                        UserId = userId,
                        StartYear = (short)input.Start.Year,
                        StartMonth = (short)input.Start.Month,
                        EndYear = (short)input.End.Year,
                        EndMonth = (short)input.End.Month,
                        input.CarryOverFromPrevious,
                    },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            const string insertAllocationSql = """
                INSERT INTO month_allocations
                    (tracker_id, user_id, year, month, budget_amount)
                VALUES
                    (@TrackerId, @UserId, @Year, @Month, @BudgetAmount);
                """;

            foreach (var (ym, budget) in input.Months)
            {
                await conn.ExecuteAsync(
                    new CommandDefinition(
                        insertAllocationSql,
                        new
                        {
                            TrackerId = trackerId,
                            UserId = userId,
                            Year = (short)ym.Year,
                            Month = (short)ym.Month,
                            BudgetAmount = budget,
                        },
                        transaction: tx,
                        cancellationToken: ct
                    )
                );
            }

            await tx.CommitAsync(ct);
        }
        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Rely on Postgres 23505 (UNIQUE(user_id, year, month)) instead of a racy
        // pre-check, then query colliding rows to return a friendly 409 naming the
        // exact overlapping month(s).
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            await tx.RollbackAsync(ct);
            var message = await BuildOverlapMessageAsync(conn, userId, input.Months, null, ct);
            return TrackerMutationResult.Conflict(message);
        }

        var trackers = await LoadTrackersAsync(conn, userId, ct);
        var created = trackers.Single(t => t.Id == trackerId);
        return TrackerMutationResult.Created(created);
    }

    public async Task<TrackerMutationResult> UpdateAsync(
        Guid userId,
        Guid trackerId,
        ValidatedTrackerInput input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        try
        {
            // Lock the tracker row so concurrent shrink/delete checks cannot race with new transactions.
            const string lockTrackerSql = """
                SELECT id
                FROM monthly_budget_trackers
                WHERE id = @TrackerId AND user_id = @UserId
                FOR UPDATE;
                """;

            var existingTracker = await conn.QuerySingleOrDefaultAsync<Guid?>(
                new CommandDefinition(
                    lockTrackerSql,
                    new { TrackerId = trackerId, UserId = userId },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            if (existingTracker is null)
            {
                await tx.RollbackAsync(ct);
                return TrackerMutationResult.NotFound("Budget tracker not found.");
            }

            const string existingAllocationsSql = """
                SELECT id, tracker_id, year, month, budget_amount
                FROM month_allocations
                WHERE tracker_id = @TrackerId AND user_id = @UserId;
                """;

            var existingAllocations = (
                await conn.QueryAsync<MonthAllocationRow>(
                    new CommandDefinition(
                        existingAllocationsSql,
                        new { TrackerId = trackerId, UserId = userId },
                        transaction: tx,
                        cancellationToken: ct
                    )
                )
            ).ToList();

            var requestedMap = input.Months.ToDictionary(m => m.YearMonth, m => m.Budget);
            var existingByYm = existingAllocations.ToDictionary(
                a => new YearMonth(a.Year, a.Month),
                a => a
            );

            var removedAllocations = existingAllocations
                .Where(a => !requestedMap.ContainsKey(new YearMonth(a.Year, a.Month)))
                .OrderBy(a => a.Year)
                .ThenBy(a => a.Month)
                .ToList();

            if (removedAllocations.Count > 0)
            {
                var blockedMonths = await FindMonthsWithTransactionsAsync(
                    conn,
                    tx,
                    userId,
                    removedAllocations.Select(a => a.Id).ToArray(),
                    ct
                );

                if (blockedMonths.Count > 0)
                {
                    await tx.RollbackAsync(ct);
                    return TrackerMutationResult.Conflict(
                        BuildRemovalBlockedMessage(blockedMonths)
                    );
                }

                const string deleteAllocationsSql = """
                    DELETE FROM month_allocations
                    WHERE user_id = @UserId AND tracker_id = @TrackerId AND id = ANY(@Ids);
                    """;

                await conn.ExecuteAsync(
                    new CommandDefinition(
                        deleteAllocationsSql,
                        new
                        {
                            UserId = userId,
                            TrackerId = trackerId,
                            Ids = removedAllocations.Select(a => a.Id).ToArray(),
                        },
                        transaction: tx,
                        cancellationToken: ct
                    )
                );
            }

            const string updateTrackerSql = """
                UPDATE monthly_budget_trackers
                SET start_year = @StartYear,
                    start_month = @StartMonth,
                    end_year = @EndYear,
                    end_month = @EndMonth,
                    carry_over_from_previous = @CarryOverFromPrevious,
                    updated_at = NOW()
                WHERE id = @TrackerId AND user_id = @UserId;
                """;

            await conn.ExecuteAsync(
                new CommandDefinition(
                    updateTrackerSql,
                    new
                    {
                        TrackerId = trackerId,
                        UserId = userId,
                        StartYear = (short)input.Start.Year,
                        StartMonth = (short)input.Start.Month,
                        EndYear = (short)input.End.Year,
                        EndMonth = (short)input.End.Month,
                        input.CarryOverFromPrevious,
                    },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            const string updateAllocationSql = """
                UPDATE month_allocations
                SET budget_amount = @BudgetAmount,
                    updated_at = NOW()
                WHERE id = @Id AND user_id = @UserId AND tracker_id = @TrackerId;
                """;

            const string insertAllocationSql = """
                INSERT INTO month_allocations
                    (tracker_id, user_id, year, month, budget_amount)
                VALUES
                    (@TrackerId, @UserId, @Year, @Month, @BudgetAmount);
                """;

            foreach (var (ym, budget) in input.Months)
            {
                if (existingByYm.TryGetValue(ym, out var existing))
                {
                    await conn.ExecuteAsync(
                        new CommandDefinition(
                            updateAllocationSql,
                            new
                            {
                                existing.Id,
                                UserId = userId,
                                TrackerId = trackerId,
                                BudgetAmount = budget,
                            },
                            transaction: tx,
                            cancellationToken: ct
                        )
                    );
                }
                else
                {
                    await conn.ExecuteAsync(
                        new CommandDefinition(
                            insertAllocationSql,
                            new
                            {
                                TrackerId = trackerId,
                                UserId = userId,
                                Year = (short)ym.Year,
                                Month = (short)ym.Month,
                                BudgetAmount = budget,
                            },
                            transaction: tx,
                            cancellationToken: ct
                        )
                    );
                }
            }

            await tx.CommitAsync(ct);
        }
        // Same 23505 overlap guardrail when extending an existing tracker range.
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            await tx.RollbackAsync(ct);
            var message = await BuildOverlapMessageAsync(conn, userId, input.Months, trackerId, ct);
            return TrackerMutationResult.Conflict(message);
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            await tx.RollbackAsync(ct);
            return TrackerMutationResult.Conflict(
                "Cannot remove months that have existing transactions. Move or delete those transactions first."
            );
        }

        var trackers = await LoadTrackersAsync(conn, userId, ct);
        var updated = trackers.Single(t => t.Id == trackerId);
        return TrackerMutationResult.Ok(updated);
    }

    public async Task<DeleteResult> DeleteAsync(
        Guid userId,
        Guid trackerId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        try
        {
            // Lock the tracker row so concurrent shrink/delete checks cannot race with new transactions.
            const string lockTrackerSql = """
                SELECT id
                FROM monthly_budget_trackers
                WHERE id = @TrackerId AND user_id = @UserId
                FOR UPDATE;
                """;

            var existingTracker = await conn.QuerySingleOrDefaultAsync<Guid?>(
                new CommandDefinition(
                    lockTrackerSql,
                    new { TrackerId = trackerId, UserId = userId },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            if (existingTracker is null)
            {
                await tx.RollbackAsync(ct);
                return DeleteResult.NotFound("Budget tracker not found.");
            }

            const string allocationIdsSql = """
                SELECT id
                FROM month_allocations
                WHERE tracker_id = @TrackerId AND user_id = @UserId;
                """;

            var allocationIds = (
                await conn.QueryAsync<Guid>(
                    new CommandDefinition(
                        allocationIdsSql,
                        new { TrackerId = trackerId, UserId = userId },
                        transaction: tx,
                        cancellationToken: ct
                    )
                )
            ).ToArray();

            if (allocationIds.Length > 0)
            {
                var blockedMonths = await FindMonthsWithTransactionsAsync(
                    conn,
                    tx,
                    userId,
                    allocationIds,
                    ct
                );

                if (blockedMonths.Count > 0)
                {
                    await tx.RollbackAsync(ct);
                    var labels = string.Join(", ", blockedMonths.Select(m => m.ToDisplayName()));
                    return DeleteResult.Conflict(
                        $"Cannot delete this tracker because {labels} {(blockedMonths.Count == 1 ? "has" : "have")} existing transactions. Move or delete those transactions first."
                    );
                }
            }

            const string deleteTrackerSql = """
                DELETE FROM monthly_budget_trackers
                WHERE id = @TrackerId AND user_id = @UserId;
                """;

            await conn.ExecuteAsync(
                new CommandDefinition(
                    deleteTrackerSql,
                    new { TrackerId = trackerId, UserId = userId },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            await tx.CommitAsync(ct);
            return DeleteResult.NoContent();
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            await tx.RollbackAsync(ct);
            return DeleteResult.Conflict(
                "Cannot delete this tracker because it has existing transactions. Move or delete those transactions first."
            );
        }
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Postgres stores months as 1..12 so DB constraints and DATE formatting stay
    // standard, while RolloverCalculator returns 0..11 in JSON to match existing
    // frontend helpers and MONTH_NAMES indexing.
    private static async Task<IReadOnlyList<MonthlyBudgetTrackerDto>> LoadTrackersAsync(
        NpgsqlConnection conn,
        Guid userId,
        CancellationToken ct
    )
    {
        const string trackersSql = """
            SELECT id, start_year, start_month, end_year, end_month, carry_over_from_previous
            FROM monthly_budget_trackers
            WHERE user_id = @UserId
            ORDER BY start_year, start_month, id;
            """;

        const string allocationsSql = """
            SELECT id, tracker_id, year, month, budget_amount
            FROM month_allocations
            WHERE user_id = @UserId
            ORDER BY year, month, id;
            """;

        const string transactionsSql = """
            SELECT
                t.id,
                t.month_allocation_id,
                ma.year,
                ma.month,
                t.category_id,
                c.name AS category_name,
                t.name,
                t.amount,
                t.type,
                TO_CHAR(t.occurred_on, 'YYYY-MM-DD') AS occurred_on,
                t.notes
            FROM transactions t
            INNER JOIN month_allocations ma
                ON ma.id = t.month_allocation_id AND ma.user_id = t.user_id
            LEFT JOIN categories c
                ON c.id = t.category_id AND c.user_id = t.user_id
            WHERE t.user_id = @UserId
            ORDER BY t.occurred_on DESC, t.created_at DESC, t.id;
            """;

        var trackers = (
            await conn.QueryAsync<TrackerRow>(
                new CommandDefinition(trackersSql, new { UserId = userId }, cancellationToken: ct)
            )
        ).ToList();

        var allocations = (
            await conn.QueryAsync<MonthAllocationRow>(
                new CommandDefinition(
                    allocationsSql,
                    new { UserId = userId },
                    cancellationToken: ct
                )
            )
        ).ToList();

        var transactions = (
            await conn.QueryAsync<TransactionRow>(
                new CommandDefinition(
                    transactionsSql,
                    new { UserId = userId },
                    cancellationToken: ct
                )
            )
        ).ToList();

        return RolloverCalculator.ComputeTrackers(trackers, allocations, transactions);
    }

    private static async Task<IReadOnlyList<YearMonth>> FindMonthsWithTransactionsAsync(
        NpgsqlConnection conn,
        NpgsqlTransaction tx,
        Guid userId,
        Guid[] allocationIds,
        CancellationToken ct
    )
    {
        const string sql = """
            SELECT DISTINCT ma.year, ma.month
            FROM month_allocations ma
            INNER JOIN transactions t
                ON t.month_allocation_id = ma.id AND t.user_id = ma.user_id
            WHERE ma.user_id = @UserId AND ma.id = ANY(@Ids)
            ORDER BY ma.year, ma.month;
            """;

        var rows = await conn.QueryAsync<YearMonthRow>(
            new CommandDefinition(
                sql,
                new { UserId = userId, Ids = allocationIds },
                transaction: tx,
                cancellationToken: ct
            )
        );

        return rows.Select(r => new YearMonth(r.Year, r.Month)).ToList();
    }

    private static async Task<string> BuildOverlapMessageAsync(
        NpgsqlConnection conn,
        Guid userId,
        IReadOnlyList<(YearMonth YearMonth, decimal Budget)> requestedMonths,
        Guid? excludeTrackerId,
        CancellationToken ct
    )
    {
        // Pack (year, month) as YYYYMM ints so Postgres can match them in one ANY() query.
        var keys = requestedMonths
            .Select(m => m.YearMonth.Year * 100 + m.YearMonth.Month)
            .ToArray();
        const string sql = """
            SELECT year, month
            FROM month_allocations
            WHERE user_id = @UserId
              AND (year * 100 + month) = ANY(@YearMonthKeys)
              AND (@ExcludeTrackerId IS NULL OR tracker_id <> @ExcludeTrackerId)
            ORDER BY year, month;
            """;

        var rows = (
            await conn.QueryAsync<YearMonthRow>(
                new CommandDefinition(
                    sql,
                    new
                    {
                        UserId = userId,
                        YearMonthKeys = keys,
                        ExcludeTrackerId = excludeTrackerId,
                    },
                    cancellationToken: ct
                )
            )
        ).Select(r => new YearMonth(r.Year, r.Month).ToDisplayName()).ToList();

        if (rows.Count == 0)
        {
            return "One or more selected months already exist in another budget tracker.";
        }

        var labels = string.Join(", ", rows);
        return rows.Count == 1
            ? $"{labels} already exists in another budget tracker."
            : $"{labels} already exist in another budget tracker.";
    }

    private static string BuildRemovalBlockedMessage(IReadOnlyList<YearMonth> blockedMonths)
    {
        var labels = string.Join(", ", blockedMonths.Select(m => m.ToDisplayName()));
        return blockedMonths.Count == 1
            ? $"Cannot remove {labels} because it has existing transactions. Move or delete those transactions first."
            : $"Cannot remove {labels} because they have existing transactions. Move or delete those transactions first.";
    }

    private sealed class YearMonthRow
    {
        public short Year { get; set; }
        public short Month { get; set; }
    }
}
