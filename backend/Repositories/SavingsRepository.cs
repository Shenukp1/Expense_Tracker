// The purpose of this file is to handle Postgres reads and writes for savings goals and contributions.

using System.Globalization;
using backend.Models;
using Dapper;
using Npgsql;

namespace backend.Repositories;

public enum DeleteContributionResult
{
    Deleted,
    NotFound,
    AutoLogged,
}

public sealed class SavingsRepository(NpgsqlDataSource dataSource)
{
    private sealed class SavingsGoalRow
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal TargetAmount { get; set; }
        public string? TargetDate { get; set; }
        public string? Notes { get; set; }
        public bool IsArchived { get; set; }
        public decimal CurrentSaved { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    private sealed class LinkedRecurringRow
    {
        public Guid SavingsGoalId { get; set; }
        public string Name { get; set; } = string.Empty;
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // current_saved is summed from savings_contributions (deposit - withdrawal) on read
    // instead of stored as a mutable column so manual edits and recurring auto-syncs can never drift.
    public async Task<IReadOnlyList<SavingsGoalDto>> ListAsync(
        Guid userId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT
                g.id,
                g.name,
                g.target_amount,
                TO_CHAR(g.target_date, 'YYYY-MM-DD') AS target_date,
                g.notes,
                g.is_archived,
                COALESCE(
                    SUM(
                        CASE
                            WHEN c.type = 'deposit' THEN c.amount
                            WHEN c.type = 'withdrawal' THEN -c.amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS current_saved,
                g.created_at,
                g.updated_at
            FROM savings_goals g
            LEFT JOIN savings_contributions c
                ON c.savings_goal_id = g.id AND c.user_id = @UserId
            WHERE g.user_id = @UserId
            GROUP BY g.id
            ORDER BY g.is_archived ASC, g.target_date ASC NULLS LAST, LOWER(g.name), g.name;
            """;

        var rows = (
            await conn.QueryAsync<SavingsGoalRow>(
                new CommandDefinition(sql, new { UserId = userId }, cancellationToken: ct)
            )
        ).ToList();

        return await HydrateGoalsAsync(conn, userId, rows, ct);
    }

    public async Task<SavingsGoalDto?> GetByIdAsync(
        Guid userId,
        Guid goalId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT
                g.id,
                g.name,
                g.target_amount,
                TO_CHAR(g.target_date, 'YYYY-MM-DD') AS target_date,
                g.notes,
                g.is_archived,
                COALESCE(
                    SUM(
                        CASE
                            WHEN c.type = 'deposit' THEN c.amount
                            WHEN c.type = 'withdrawal' THEN -c.amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS current_saved,
                g.created_at,
                g.updated_at
            FROM savings_goals g
            LEFT JOIN savings_contributions c
                ON c.savings_goal_id = g.id AND c.user_id = @UserId
            WHERE g.id = @GoalId AND g.user_id = @UserId
            GROUP BY g.id;
            """;

        var row = await conn.QuerySingleOrDefaultAsync<SavingsGoalRow>(
            new CommandDefinition(
                sql,
                new { GoalId = goalId, UserId = userId },
                cancellationToken: ct
            )
        );

        if (row is null)
        {
            return null;
        }

        var hydrated = await HydrateGoalsAsync(conn, userId, [row], ct);
        return hydrated[0];
    }

    public async Task<SavingsGoalDto> CreateAsync(
        Guid userId,
        string name,
        decimal targetAmount,
        string? targetDate,
        string? notes,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            INSERT INTO savings_goals (user_id, name, target_amount, target_date, notes)
            VALUES (@UserId, @Name, @TargetAmount, CAST(@TargetDate AS date), @Notes)
            RETURNING
                id,
                name,
                target_amount,
                TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
                notes,
                is_archived,
                0::numeric(12, 2) AS current_saved,
                created_at,
                updated_at;
            """;

        var row = await conn.QuerySingleAsync<SavingsGoalRow>(
            new CommandDefinition(
                sql,
                new
                {
                    UserId = userId,
                    Name = name,
                    TargetAmount = targetAmount,
                    TargetDate = targetDate,
                    Notes = notes,
                },
                cancellationToken: ct
            )
        );

        return MapGoal(row, [], []);
    }

    public async Task<SavingsGoalDto?> UpdateAsync(
        Guid userId,
        Guid goalId,
        string name,
        decimal targetAmount,
        string? targetDate,
        string? notes,
        bool? isArchived,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE savings_goals
            SET name = @Name,
                target_amount = @TargetAmount,
                target_date = CAST(@TargetDate AS date),
                notes = @Notes,
                is_archived = COALESCE(@IsArchived, is_archived),
                updated_at = NOW()
            WHERE id = @GoalId AND user_id = @UserId
            RETURNING id;
            """;

        var updatedId = await conn.QuerySingleOrDefaultAsync<Guid?>(
            new CommandDefinition(
                sql,
                new
                {
                    GoalId = goalId,
                    UserId = userId,
                    Name = name,
                    TargetAmount = targetAmount,
                    TargetDate = targetDate,
                    Notes = notes,
                    IsArchived = isArchived,
                },
                cancellationToken: ct
            )
        );

        if (updatedId is null)
        {
            return null;
        }

        return await GetByIdAsync(userId, updatedId.Value, ct);
    }

    public async Task<bool> DeleteAsync(Guid userId, Guid goalId, CancellationToken ct = default)
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = "DELETE FROM savings_goals WHERE id = @GoalId AND user_id = @UserId;";
        var affected = await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { GoalId = goalId, UserId = userId },
                cancellationToken: ct
            )
        );
        return affected > 0;
    }

    public async Task<SavingsContributionDto?> AddContributionAsync(
        Guid userId,
        Guid goalId,
        decimal amount,
        string type,
        string contributedOn,
        string? notes,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            INSERT INTO savings_contributions (
                savings_goal_id,
                user_id,
                amount,
                type,
                contributed_on,
                notes
            )
            SELECT
                g.id,
                @UserId,
                @Amount,
                @Type,
                CAST(@ContributedOn AS date),
                @Notes
            FROM savings_goals g
            WHERE g.id = @GoalId AND g.user_id = @UserId
            RETURNING
                id,
                savings_goal_id,
                recurring_occurrence_id,
                amount,
                type,
                TO_CHAR(contributed_on, 'YYYY-MM-DD') AS contributed_on,
                notes,
                created_at;
            """;

        return await conn.QuerySingleOrDefaultAsync<SavingsContributionDto>(
            new CommandDefinition(
                sql,
                new
                {
                    GoalId = goalId,
                    UserId = userId,
                    Amount = amount,
                    Type = type,
                    ContributedOn = contributedOn,
                    Notes = notes,
                },
                cancellationToken: ct
            )
        );
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Only manual entries (recurring_occurrence_id IS NULL) can be deleted here.
    // Auto-logged rows return AutoLogged (HTTP 409) so recurring occurrence status stays the source of truth.
    public async Task<DeleteContributionResult> DeleteContributionAsync(
        Guid userId,
        Guid goalId,
        Guid contributionId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string lookupSql = """
            SELECT recurring_occurrence_id
            FROM savings_contributions
            WHERE id = @ContributionId
              AND savings_goal_id = @GoalId
              AND user_id = @UserId;
            """;

        var existsAndOccurrence = await conn.QueryAsync<Guid?>(
            new CommandDefinition(
                lookupSql,
                new
                {
                    ContributionId = contributionId,
                    GoalId = goalId,
                    UserId = userId,
                },
                cancellationToken: ct
            )
        );

        var matches = existsAndOccurrence.ToList();
        if (matches.Count == 0)
        {
            return DeleteContributionResult.NotFound;
        }

        if (matches[0].HasValue)
        {
            return DeleteContributionResult.AutoLogged;
        }

        const string deleteSql = """
            DELETE FROM savings_contributions
            WHERE id = @ContributionId
              AND savings_goal_id = @GoalId
              AND user_id = @UserId
              AND recurring_occurrence_id IS NULL;
            """;

        var affected = await conn.ExecuteAsync(
            new CommandDefinition(
                deleteSql,
                new
                {
                    ContributionId = contributionId,
                    GoalId = goalId,
                    UserId = userId,
                },
                cancellationToken: ct
            )
        );

        return affected > 0 ? DeleteContributionResult.Deleted : DeleteContributionResult.NotFound;
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Runs on the caller's open connection and transaction so updating recurring_occurrences.status
    // and syncing savings_contributions commit or roll back together. ON CONFLICT keeps repeat "paid" calls idempotent.
    public async Task<SavingsContributionDto?> UpsertOccurrenceContributionAsync(
        NpgsqlConnection conn,
        NpgsqlTransaction tx,
        Guid userId,
        Guid savingsGoalId,
        Guid occurrenceId,
        decimal amount,
        DateOnly contributedOn,
        string? note,
        CancellationToken ct = default
    )
    {
        var contributedOnText = contributedOn.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        const string sql = """
            INSERT INTO savings_contributions (
                savings_goal_id,
                user_id,
                recurring_occurrence_id,
                amount,
                type,
                contributed_on,
                notes
            )
            SELECT
                g.id,
                @UserId,
                @OccurrenceId,
                @Amount,
                'deposit',
                CAST(@ContributedOn AS date),
                @Note
            FROM savings_goals g
            WHERE g.id = @SavingsGoalId AND g.user_id = @UserId
            ON CONFLICT (recurring_occurrence_id) DO UPDATE
            SET savings_goal_id = EXCLUDED.savings_goal_id,
                amount = EXCLUDED.amount,
                type = 'deposit',
                contributed_on = EXCLUDED.contributed_on,
                notes = EXCLUDED.notes
            WHERE savings_contributions.user_id = EXCLUDED.user_id
            RETURNING
                id,
                savings_goal_id,
                recurring_occurrence_id,
                amount,
                type,
                TO_CHAR(contributed_on, 'YYYY-MM-DD') AS contributed_on,
                notes,
                created_at;
            """;

        return await conn.QuerySingleOrDefaultAsync<SavingsContributionDto>(
            new CommandDefinition(
                sql,
                new
                {
                    UserId = userId,
                    SavingsGoalId = savingsGoalId,
                    OccurrenceId = occurrenceId,
                    Amount = amount,
                    ContributedOn = contributedOnText,
                    Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim(),
                },
                transaction: tx,
                cancellationToken: ct
            )
        );
    }

    // Shares the caller's transaction so reverting an occurrence from "paid" removes the auto-logged row atomically.
    public async Task<bool> DeleteOccurrenceContributionAsync(
        NpgsqlConnection conn,
        NpgsqlTransaction tx,
        Guid userId,
        Guid occurrenceId,
        CancellationToken ct = default
    )
    {
        const string sql = """
            DELETE FROM savings_contributions
            WHERE recurring_occurrence_id = @OccurrenceId
              AND user_id = @UserId;
            """;

        var affected = await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { OccurrenceId = occurrenceId, UserId = userId },
                transaction: tx,
                cancellationToken: ct
            )
        );

        return affected > 0;
    }

    private static async Task<IReadOnlyList<SavingsGoalDto>> HydrateGoalsAsync(
        NpgsqlConnection conn,
        Guid userId,
        IReadOnlyList<SavingsGoalRow> rows,
        CancellationToken ct
    )
    {
        if (rows.Count == 0)
        {
            return [];
        }

        var goalIds = rows.Select(r => r.Id).ToArray();

        const string contributionsSql = """
            SELECT
                id,
                savings_goal_id,
                recurring_occurrence_id,
                amount,
                type,
                TO_CHAR(contributed_on, 'YYYY-MM-DD') AS contributed_on,
                notes,
                created_at
            FROM savings_contributions
            WHERE user_id = @UserId AND savings_goal_id = ANY(@GoalIds)
            ORDER BY contributed_on DESC, created_at DESC;
            """;

        const string linkedRecurringSql = """
            SELECT savings_goal_id, name
            FROM recurring_commitments
            WHERE user_id = @UserId AND savings_goal_id = ANY(@GoalIds)
            ORDER BY LOWER(name), name;
            """;

        var contributions = (
            await conn.QueryAsync<SavingsContributionDto>(
                new CommandDefinition(
                    contributionsSql,
                    new { UserId = userId, GoalIds = goalIds },
                    cancellationToken: ct
                )
            )
        )
            .GroupBy(c => c.SavingsGoalId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<SavingsContributionDto>)g.ToList());

        var linkedRecurring = (
            await conn.QueryAsync<LinkedRecurringRow>(
                new CommandDefinition(
                    linkedRecurringSql,
                    new { UserId = userId, GoalIds = goalIds },
                    cancellationToken: ct
                )
            )
        )
            .GroupBy(r => r.SavingsGoalId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<string>)g.Select(r => r.Name).ToList());

        return rows.Select(row =>
                MapGoal(
                    row,
                    linkedRecurring.GetValueOrDefault(row.Id, []),
                    contributions.GetValueOrDefault(row.Id, [])
                )
            )
            .ToList();
    }

    private static SavingsGoalDto MapGoal(
        SavingsGoalRow row,
        IReadOnlyList<string> linkedRecurringNames,
        IReadOnlyList<SavingsContributionDto> contributions
    )
    {
        // Clamp to 0..100 so over-funding caps at 100% and net withdrawals floor at 0%.
        var percent =
            row.TargetAmount <= 0
                ? 0m
                : Math.Clamp(Math.Round((row.CurrentSaved / row.TargetAmount) * 100m, 2), 0m, 100m);

        return new SavingsGoalDto
        {
            Id = row.Id,
            Name = row.Name,
            TargetAmount = row.TargetAmount,
            TargetDate = row.TargetDate,
            Notes = row.Notes,
            IsArchived = row.IsArchived,
            CurrentSaved = row.CurrentSaved,
            PercentComplete = percent,
            LinkedRecurringCount = linkedRecurringNames.Count,
            LinkedRecurringNames = linkedRecurringNames,
            Contributions = contributions,
            CreatedAt = row.CreatedAt,
            UpdatedAt = row.UpdatedAt,
        };
    }
}
