// The purpose of this file is to manage Postgres persistence for recurring
// commitments, lazy occurrence materialization, and occurrence status updates.

using System.Globalization;
using backend.Models;
using backend.Services;
using Dapper;
using Npgsql;

namespace backend.Repositories;

public enum OccurrenceUpdateOutcome
{
    Ok,
    NotFound,
    CategoryNotFound,
    MissingMonthAllocation,
}

public sealed record OccurrenceUpdateResult(
    OccurrenceUpdateOutcome Outcome,
    RecurringOccurrenceDto? Occurrence = null,
    string? ErrorMessage = null
);

public sealed class RecurringRepository(
    NpgsqlDataSource dataSource,
    SavingsRepository savingsRepository
)
{
    public async Task<bool> CategoryExistsAsync(
        Guid userId,
        Guid categoryId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql =
            "SELECT EXISTS (SELECT 1 FROM categories WHERE id = @CategoryId AND user_id = @UserId);";
        return await conn.ExecuteScalarAsync<bool>(
            new CommandDefinition(
                sql,
                new { CategoryId = categoryId, UserId = userId },
                cancellationToken: ct
            )
        );
    }

    public async Task<bool> SavingsGoalExistsAsync(
        Guid userId,
        Guid savingsGoalId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql =
            "SELECT EXISTS (SELECT 1 FROM savings_goals WHERE id = @SavingsGoalId AND user_id = @UserId);";
        return await conn.ExecuteScalarAsync<bool>(
            new CommandDefinition(
                sql,
                new { SavingsGoalId = savingsGoalId, UserId = userId },
                cancellationToken: ct
            )
        );
    }

    public async Task<RecurringMonthResponse> GetMonthViewAsync(
        Guid userId,
        int year,
        int month,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        var (_, monthEnd) = CadenceCalculator.GetMonthBounds(year, month);

        var commitments = await LoadCommitmentsAsync(conn, userId, ct);

        var insertCommitmentIds = new List<Guid>();
        var insertDueDates = new List<string>();
        var insertAmounts = new List<decimal>();

        foreach (var commitment in commitments)
        {
            if (!commitment.IsActive || commitment.StartDate > monthEnd)
            {
                continue;
            }

            var rangeEnd =
                commitment.EndDate.HasValue && commitment.EndDate.Value < monthEnd
                    ? commitment.EndDate.Value
                    : monthEnd;

            var dueDates = CadenceCalculator.GetDueDates(
                commitment.Cadence,
                commitment.StartDate,
                commitment.EndDate,
                commitment.StartDate,
                rangeEnd
            );

            foreach (var dueDate in dueDates)
            {
                insertCommitmentIds.Add(commitment.Id);
                insertDueDates.Add(FormatDate(dueDate));
                insertAmounts.Add(commitment.Amount);
            }
        }

        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Lazily materialize occurrences with ON CONFLICT DO NOTHING so existing rows keep
        // their original amount_due snapshot; editing a commitment's price only affects new rows.
        if (insertCommitmentIds.Count > 0)
        {
            const string insertSql = """
                INSERT INTO recurring_occurrences (
                    recurring_commitment_id, user_id, due_date, amount_due, status
                )
                SELECT u.commitment_id, @UserId, u.due_date::date, u.amount_due, 'unpaid'
                FROM UNNEST(@CommitmentIds, @DueDates, @Amounts)
                    AS u(commitment_id, due_date, amount_due)
                ON CONFLICT (recurring_commitment_id, due_date) DO NOTHING;
                """;

            await conn.ExecuteAsync(
                new CommandDefinition(
                    insertSql,
                    new
                    {
                        UserId = userId,
                        CommitmentIds = insertCommitmentIds.ToArray(),
                        DueDates = insertDueDates.ToArray(),
                        Amounts = insertAmounts.ToArray(),
                    },
                    cancellationToken: ct
                )
            );
        }

        const string occSql = """
            SELECT
                id,
                recurring_commitment_id,
                due_date::text AS due_date,
                amount_due,
                status,
                paid_at,
                transaction_id
            FROM recurring_occurrences
            WHERE user_id = @UserId AND due_date <= @MonthEnd::date
            ORDER BY due_date, id;
            """;

        var occurrenceRows = await conn.QueryAsync<RecurringOccurrenceRow>(
            new CommandDefinition(
                occSql,
                new { UserId = userId, MonthEnd = FormatDate(monthEnd) },
                cancellationToken: ct
            )
        );

        var occurrencesByCommitment = occurrenceRows
            .Select(r => r.ToDto())
            .GroupBy(o => o.RecurringCommitmentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var items = new List<RecurringCommitmentMonthDto>();
        decimal totalDueThisMonth = 0m;
        decimal totalCarriedArrears = 0m;
        decimal totalPaid = 0m;

        foreach (var commitment in commitments)
        {
            occurrencesByCommitment.TryGetValue(commitment.Id, out var occs);
            var snapshot = ArrearsCalculator.Calculate(occs ?? [], year, month);

            // Hide archived commitments in months with no current rows and no unpaid arrears.
            if (
                !commitment.IsActive
                && snapshot.CurrentMonthOccurrences.Count == 0
                && snapshot.PriorUnpaidOccurrences.Count == 0
            )
            {
                continue;
            }

            totalDueThisMonth += snapshot.DueThisMonthAmount;
            totalCarriedArrears += snapshot.CarriedArrearsAmount;
            totalPaid += snapshot.PaidThisMonthAmount;

            items.Add(
                new RecurringCommitmentMonthDto(
                    commitment.Id,
                    commitment.Name,
                    commitment.Amount,
                    commitment.CommitmentType,
                    commitment.Cadence,
                    commitment.StartDate,
                    commitment.EndDate,
                    commitment.CategoryId,
                    commitment.CategoryName,
                    commitment.SavingsGoalId,
                    commitment.SavingsGoalName,
                    commitment.IsActive,
                    commitment.Notes,
                    snapshot.CurrentMonthOccurrences,
                    snapshot.PriorUnpaidOccurrences,
                    snapshot.UnpaidCount,
                    snapshot.UnpaidMultiplier,
                    snapshot.CumulativeAmountDue,
                    snapshot.CarriedArrearsAmount,
                    snapshot.DueThisMonthAmount,
                    snapshot.PaidThisMonthAmount
                )
            );
        }

        return new RecurringMonthResponse(
            CadenceCalculator.FormatMonthKey(year, month),
            new RecurringMonthSummaryDto(totalDueThisMonth, totalCarriedArrears, totalPaid),
            items
        );
    }

    public async Task<RecurringCommitmentDto> CreateAsync(
        Guid userId,
        ValidatedRecurringCommitment input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string insertSql = """
            INSERT INTO recurring_commitments (
                user_id, category_id, savings_goal_id, name, amount,
                commitment_type, cadence, start_date, end_date, is_active, notes
            )
            VALUES (
                @UserId, @CategoryId, @SavingsGoalId, @Name, @Amount,
                @CommitmentType, @Cadence, @StartDate::date, @EndDate::date, @IsActive, @Notes
            )
            RETURNING id;
            """;

        var id = await conn.ExecuteScalarAsync<Guid>(
            new CommandDefinition(
                insertSql,
                new
                {
                    UserId = userId,
                    input.CategoryId,
                    input.SavingsGoalId,
                    input.Name,
                    input.Amount,
                    input.CommitmentType,
                    input.Cadence,
                    StartDate = FormatDate(input.StartDate),
                    EndDate = input.EndDate.HasValue ? FormatDate(input.EndDate.Value) : null,
                    input.IsActive,
                    input.Notes,
                },
                cancellationToken: ct
            )
        );

        return (await GetByIdAsync(conn, userId, id, ct))!;
    }

    public async Task<RecurringCommitmentDto?> UpdateAsync(
        Guid userId,
        Guid id,
        ValidatedRecurringCommitment input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string updateSql = """
            UPDATE recurring_commitments
            SET
                category_id = @CategoryId,
                savings_goal_id = @SavingsGoalId,
                name = @Name,
                amount = @Amount,
                commitment_type = @CommitmentType,
                cadence = @Cadence,
                start_date = @StartDate::date,
                end_date = @EndDate::date,
                is_active = @IsActive,
                notes = @Notes,
                updated_at = NOW()
            WHERE id = @Id AND user_id = @UserId;
            """;

        var affected = await conn.ExecuteAsync(
            new CommandDefinition(
                updateSql,
                new
                {
                    Id = id,
                    UserId = userId,
                    input.CategoryId,
                    input.SavingsGoalId,
                    input.Name,
                    input.Amount,
                    input.CommitmentType,
                    input.Cadence,
                    StartDate = FormatDate(input.StartDate),
                    EndDate = input.EndDate.HasValue ? FormatDate(input.EndDate.Value) : null,
                    input.IsActive,
                    input.Notes,
                },
                cancellationToken: ct
            )
        );

        if (affected == 0)
        {
            return null;
        }

        return await GetByIdAsync(conn, userId, id, ct);
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // DELETE archives commitments (is_active = false and caps end_date) instead of deleting rows
    // so payment history stays intact and no new occurrences materialize after today.
    public async Task<RecurringCommitmentDto?> ArchiveAsync(
        Guid userId,
        Guid id,
        DateOnly today,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE recurring_commitments
            SET
                is_active = FALSE,
                end_date = COALESCE(end_date, GREATEST(start_date, @Today::date)),
                updated_at = NOW()
            WHERE id = @Id AND user_id = @UserId;
            """;

        var affected = await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new
                {
                    Id = id,
                    UserId = userId,
                    Today = FormatDate(today),
                },
                cancellationToken: ct
            )
        );

        if (affected == 0)
        {
            return null;
        }

        return await GetByIdAsync(conn, userId, id, ct);
    }

    public async Task<OccurrenceUpdateResult> UpdateOccurrenceStatusAsync(
        Guid userId,
        Guid occurrenceId,
        string status,
        bool postToBudget,
        Guid? overrideCategoryId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Lock the occurrence row and keep status updates plus postToBudget transaction
        // inserts/deletes in one DB transaction so linked transactions never drift or duplicate.
        const string lockSql = """
            SELECT
                ro.id,
                ro.recurring_commitment_id,
                ro.due_date::text AS due_date,
                ro.amount_due,
                ro.status,
                ro.paid_at,
                ro.transaction_id,
                rc.name AS commitment_name,
                rc.category_id AS commitment_category_id,
                rc.commitment_type,
                rc.savings_goal_id
            FROM recurring_occurrences ro
            INNER JOIN recurring_commitments rc
                ON rc.id = ro.recurring_commitment_id AND rc.user_id = ro.user_id
            WHERE ro.id = @OccurrenceId AND ro.user_id = @UserId
            FOR UPDATE OF ro;
            """;

        var row = await conn.QuerySingleOrDefaultAsync<LockedOccurrenceRow>(
            new CommandDefinition(
                lockSql,
                new { OccurrenceId = occurrenceId, UserId = userId },
                transaction: tx,
                cancellationToken: ct
            )
        );

        if (row is null)
        {
            await tx.RollbackAsync(ct);
            return new OccurrenceUpdateResult(
                OccurrenceUpdateOutcome.NotFound,
                ErrorMessage: "Recurring occurrence not found."
            );
        }

        RecurringOccurrenceRow updatedRow;

        if (string.Equals(status, "paid", StringComparison.Ordinal))
        {
            var nextTransactionId = row.TransactionId;
            // Skip inserting when already linked so re-marking paid will not duplicate the transaction.
            if (postToBudget && nextTransactionId is null)
            {
                if (overrideCategoryId.HasValue)
                {
                    const string categoryCheckSql = """
                        SELECT EXISTS (
                            SELECT 1 FROM categories WHERE id = @CategoryId AND user_id = @UserId
                        );
                        """;
                    var categoryExists = await conn.ExecuteScalarAsync<bool>(
                        new CommandDefinition(
                            categoryCheckSql,
                            new { CategoryId = overrideCategoryId.Value, UserId = userId },
                            transaction: tx,
                            cancellationToken: ct
                        )
                    );
                    if (!categoryExists)
                    {
                        await tx.RollbackAsync(ct);
                        return new OccurrenceUpdateResult(
                            OccurrenceUpdateOutcome.CategoryNotFound,
                            ErrorMessage: "Category not found."
                        );
                    }
                }

                var dueDate = DateOnly.ParseExact(
                    row.DueDate,
                    "yyyy-MM-dd",
                    CultureInfo.InvariantCulture
                );
                const string allocationSql = """
                    SELECT id
                    FROM month_allocations
                    WHERE user_id = @UserId AND year = @Year AND month = @Month;
                    """;
                var monthAllocationId = await conn.ExecuteScalarAsync<Guid?>(
                    new CommandDefinition(
                        allocationSql,
                        new
                        {
                            UserId = userId,
                            Year = (short)dueDate.Year,
                            Month = (short)dueDate.Month,
                        },
                        transaction: tx,
                        cancellationToken: ct
                    )
                );

                if (monthAllocationId is null)
                {
                    var monthLabel = dueDate.ToString("MMMM yyyy", CultureInfo.InvariantCulture);
                    await tx.RollbackAsync(ct);
                    return new OccurrenceUpdateResult(
                        OccurrenceUpdateOutcome.MissingMonthAllocation,
                        ErrorMessage: $"No budget tracker exists for {monthLabel}. Create a budget tracker for that month first."
                    );
                }

                const string insertTxSql = """
                    INSERT INTO transactions (
                        user_id, month_allocation_id, category_id, name,
                        amount, type, occurred_on, notes
                    )
                    VALUES (
                        @UserId, @MonthAllocationId, @CategoryId, @Name,
                        @Amount, 'expense', @OccurredOn::date, 'Posted from recurring commitment'
                    )
                    RETURNING id;
                    """;
                nextTransactionId = await conn.ExecuteScalarAsync<Guid>(
                    new CommandDefinition(
                        insertTxSql,
                        new
                        {
                            UserId = userId,
                            MonthAllocationId = monthAllocationId.Value,
                            CategoryId = overrideCategoryId ?? row.CommitmentCategoryId,
                            Name = row.CommitmentName,
                            Amount = row.AmountDue,
                            OccurredOn = row.DueDate,
                        },
                        transaction: tx,
                        cancellationToken: ct
                    )
                );
            }

            const string markPaidSql = """
                UPDATE recurring_occurrences
                SET
                    status = 'paid',
                    -- Keep the original paid_at timestamp when updating an already-paid occurrence.
                    paid_at = CASE WHEN status = 'paid' THEN COALESCE(paid_at, NOW()) ELSE NOW() END,
                    transaction_id = @TransactionId,
                    updated_at = NOW()
                WHERE id = @OccurrenceId AND user_id = @UserId
                RETURNING
                    id,
                    recurring_commitment_id,
                    due_date::text AS due_date,
                    amount_due,
                    status,
                    paid_at,
                    transaction_id;
                """;
            updatedRow = await conn.QuerySingleAsync<RecurringOccurrenceRow>(
                new CommandDefinition(
                    markPaidSql,
                    new
                    {
                        OccurrenceId = occurrenceId,
                        UserId = userId,
                        TransactionId = nextTransactionId,
                    },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
            // Auto-sync runs inside the same DB transaction as updating recurring_occurrences.status
            // so a paid occurrence and its savings contribution can never end up out of sync if either write fails.
            if (
                string.Equals(row.CommitmentType, "savings", StringComparison.Ordinal)
                && row.SavingsGoalId.HasValue
            )
            {
                var dueDate = DateOnly.ParseExact(
                    row.DueDate,
                    "yyyy-MM-dd",
                    CultureInfo.InvariantCulture
                );
                await savingsRepository.UpsertOccurrenceContributionAsync(
                    conn,
                    tx,
                    userId,
                    row.SavingsGoalId.Value,
                    occurrenceId,
                    row.AmountDue,
                    dueDate,
                    $"Auto-logged from recurring savings: {row.CommitmentName}",
                    ct
                );
            }
        }
        else
        {
            const string clearPaidSql = """
                UPDATE recurring_occurrences
                SET
                    status = @Status,
                    paid_at = NULL,
                    transaction_id = NULL,
                    updated_at = NOW()
                WHERE id = @OccurrenceId AND user_id = @UserId
                RETURNING
                    id,
                    recurring_commitment_id,
                    due_date::text AS due_date,
                    amount_due,
                    status,
                    paid_at,
                    transaction_id;
                """;
            updatedRow = await conn.QuerySingleAsync<RecurringOccurrenceRow>(
                new CommandDefinition(
                    clearPaidSql,
                    new
                    {
                        OccurrenceId = occurrenceId,
                        UserId = userId,
                        Status = status,
                    },
                    transaction: tx,
                    cancellationToken: ct
                )
            );

            // Moving away from paid removes the linked budget transaction inside the same tx.
            if (row.TransactionId.HasValue)
            {
                const string deleteTxSql =
                    "DELETE FROM transactions WHERE id = @TransactionId AND user_id = @UserId;";
                await conn.ExecuteAsync(
                    new CommandDefinition(
                        deleteTxSql,
                        new { TransactionId = row.TransactionId.Value, UserId = userId },
                        transaction: tx,
                        cancellationToken: ct
                    )
                );
            }

            // Clean up any auto-logged deposit inside the same transaction when leaving "paid".
            await savingsRepository.DeleteOccurrenceContributionAsync(
                conn,
                tx,
                userId,
                occurrenceId,
                ct
            );
        }

        await tx.CommitAsync(ct);
        return new OccurrenceUpdateResult(OccurrenceUpdateOutcome.Ok, updatedRow.ToDto());
    }

    private static async Task<List<RecurringCommitmentDto>> LoadCommitmentsAsync(
        NpgsqlConnection conn,
        Guid userId,
        CancellationToken ct
    )
    {
        const string sql = """
            SELECT
                rc.id,
                rc.name,
                rc.amount,
                rc.commitment_type,
                rc.cadence,
                rc.start_date::text AS start_date,
                rc.end_date::text AS end_date,
                rc.category_id,
                c.name AS category_name,
                rc.savings_goal_id,
                sg.name AS savings_goal_name,
                rc.is_active,
                rc.notes,
                rc.created_at,
                rc.updated_at
            FROM recurring_commitments rc
            LEFT JOIN categories c
                ON c.id = rc.category_id AND c.user_id = rc.user_id
            LEFT JOIN savings_goals sg
                ON sg.id = rc.savings_goal_id AND sg.user_id = rc.user_id
            WHERE rc.user_id = @UserId
            ORDER BY rc.is_active DESC, LOWER(rc.name), rc.created_at;
            """;

        var rows = await conn.QueryAsync<RecurringCommitmentRow>(
            new CommandDefinition(sql, new { UserId = userId }, cancellationToken: ct)
        );
        return rows.Select(r => r.ToDto()).ToList();
    }

    private static async Task<RecurringCommitmentDto?> GetByIdAsync(
        NpgsqlConnection conn,
        Guid userId,
        Guid id,
        CancellationToken ct
    )
    {
        const string sql = """
            SELECT
                rc.id,
                rc.name,
                rc.amount,
                rc.commitment_type,
                rc.cadence,
                rc.start_date::text AS start_date,
                rc.end_date::text AS end_date,
                rc.category_id,
                c.name AS category_name,
                rc.savings_goal_id,
                sg.name AS savings_goal_name,
                rc.is_active,
                rc.notes,
                rc.created_at,
                rc.updated_at
            FROM recurring_commitments rc
            LEFT JOIN categories c
                ON c.id = rc.category_id AND c.user_id = rc.user_id
            LEFT JOIN savings_goals sg
                ON sg.id = rc.savings_goal_id AND sg.user_id = rc.user_id
            WHERE rc.id = @Id AND rc.user_id = @UserId;
            """;

        var row = await conn.QuerySingleOrDefaultAsync<RecurringCommitmentRow>(
            new CommandDefinition(sql, new { Id = id, UserId = userId }, cancellationToken: ct)
        );
        return row?.ToDto();
    }

    // Cast date columns as text in SQL so Dapper round-trips yyyy-MM-dd cleanly into DateOnly.
    private static string FormatDate(DateOnly date) =>
        date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private sealed class RecurringCommitmentRow
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string CommitmentType { get; set; } = "bill";
        public string Cadence { get; set; } = string.Empty;
        public string StartDate { get; set; } = string.Empty;
        public string? EndDate { get; set; }
        public Guid? CategoryId { get; set; }
        public string? CategoryName { get; set; }
        public Guid? SavingsGoalId { get; set; }
        public string? SavingsGoalName { get; set; }
        public bool IsActive { get; set; }
        public string? Notes { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }

        public RecurringCommitmentDto ToDto() =>
            new(
                Id,
                Name,
                Amount,
                CommitmentType,
                Cadence,
                DateOnly.ParseExact(StartDate, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                EndDate is null
                    ? null
                    : DateOnly.ParseExact(EndDate, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                CategoryId,
                CategoryName,
                SavingsGoalId,
                SavingsGoalName,
                IsActive,
                Notes,
                CreatedAt,
                UpdatedAt
            );
    }

    private sealed class RecurringOccurrenceRow
    {
        public Guid Id { get; set; }
        public Guid RecurringCommitmentId { get; set; }
        public string DueDate { get; set; } = string.Empty;
        public decimal AmountDue { get; set; }
        public string Status { get; set; } = "unpaid";
        public DateTimeOffset? PaidAt { get; set; }
        public Guid? TransactionId { get; set; }

        public RecurringOccurrenceDto ToDto() =>
            new(
                Id,
                RecurringCommitmentId,
                DateOnly.ParseExact(DueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                AmountDue,
                Status,
                PaidAt,
                TransactionId
            );
    }

    private sealed class LockedOccurrenceRow
    {
        public Guid Id { get; set; }
        public Guid RecurringCommitmentId { get; set; }
        public string DueDate { get; set; } = string.Empty;
        public decimal AmountDue { get; set; }
        public string Status { get; set; } = "unpaid";
        public DateTimeOffset? PaidAt { get; set; }
        public Guid? TransactionId { get; set; }
        public string CommitmentName { get; set; } = string.Empty;
        public Guid? CommitmentCategoryId { get; set; }
        public string CommitmentType { get; set; } = "bill";
        public Guid? SavingsGoalId { get; set; }
    }
}
