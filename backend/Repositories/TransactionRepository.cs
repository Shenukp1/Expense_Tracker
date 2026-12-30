// The purpose of this file is to search, create, update, and delete user
// transactions in PostgreSQL with strict per-user ownership checks.

using backend.Models;
using Dapper;
using Npgsql;

namespace backend.Repositories;

public sealed class TransactionRepository(NpgsqlDataSource dataSource)
{
    public async Task<IReadOnlyList<TransactionDto>> SearchAsync(
        Guid userId,
        TransactionSearchFilter filter,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);

        var conditions = new List<string> { "t.user_id = @UserId" };
        var parameters = new DynamicParameters();
        parameters.Add("UserId", userId);

        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Escape \, %, and _ before wrapping the query in %...% for ILIKE so literal
        // punctuation in user search text never acts as SQL wildcards.
        if (!string.IsNullOrWhiteSpace(filter.Query))
        {
            var escaped = EscapeLikePattern(filter.Query.Trim());
            conditions.Add(
                "(t.name ILIKE @Pattern ESCAPE '\\' OR COALESCE(t.notes, '') ILIKE @Pattern ESCAPE '\\')"
            );
            parameters.Add("Pattern", $"%{escaped}%");
        }

        if (filter.CategoryId is not null)
        {
            conditions.Add("t.category_id = @CategoryId");
            parameters.Add("CategoryId", filter.CategoryId.Value);
        }

        if (!string.IsNullOrWhiteSpace(filter.Type))
        {
            conditions.Add("t.type = @Type");
            parameters.Add("Type", filter.Type);
        }

        if (filter.From is not null)
        {
            conditions.Add("t.occurred_on >= CAST(@From AS DATE)");
            parameters.Add("From", filter.From.Value.ToString("yyyy-MM-dd"));
        }

        if (filter.To is not null)
        {
            conditions.Add("t.occurred_on <= CAST(@To AS DATE)");
            parameters.Add("To", filter.To.Value.ToString("yyyy-MM-dd"));
        }

        var whereClause = string.Join(" AND ", conditions);
        var sql = $"""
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
            WHERE {whereClause}
            ORDER BY t.occurred_on DESC, t.created_at DESC, t.id;
            """;

        var rows = await conn.QueryAsync<TransactionRow>(
            new CommandDefinition(sql, parameters, cancellationToken: ct)
        );
        return rows.Select(r => r.ToDto()).ToList();
    }

    public async Task<TransactionMutationResult> CreateAsync(
        Guid userId,
        ValidatedTransactionInput input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);

        var allocationId = await ResolveAllocationIdAsync(
            conn,
            userId,
            input.MonthAllocationId,
            input.Month,
            ct
        );
        if (allocationId is null)
        {
            return TransactionMutationResult.NotFound("Month allocation not found.");
        }

        if (
            input.CategoryId is not null
            && !await CategoryExistsForUserAsync(conn, userId, input.CategoryId.Value, ct)
        )
        {
            return TransactionMutationResult.NotFound("Category not found.");
        }

        const string insertSql = """
            INSERT INTO transactions
                (user_id, month_allocation_id, category_id, name, amount, type, occurred_on, notes)
            VALUES
                (@UserId, @MonthAllocationId, @CategoryId, @Name, @Amount, @Type, CAST(@OccurredOn AS DATE), @Notes)
            RETURNING id;
            """;

        var createdId = await conn.QuerySingleAsync<Guid>(
            new CommandDefinition(
                insertSql,
                new
                {
                    UserId = userId,
                    MonthAllocationId = allocationId.Value,
                    input.CategoryId,
                    input.Name,
                    input.Amount,
                    input.Type,
                    OccurredOn = input.OccurredOn.ToString("yyyy-MM-dd"),
                    input.Notes,
                },
                cancellationToken: ct
            )
        );

        var created = await GetByIdAsync(conn, userId, createdId, ct);
        return TransactionMutationResult.Created(created!);
    }

    public async Task<TransactionMutationResult> UpdateAsync(
        Guid userId,
        Guid transactionId,
        ValidatedTransactionInput input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);

        var existing = await GetByIdAsync(conn, userId, transactionId, ct);
        if (existing is null)
        {
            return TransactionMutationResult.NotFound("Transaction not found.");
        }

        var allocationId = await ResolveAllocationIdAsync(
            conn,
            userId,
            input.MonthAllocationId,
            input.Month,
            ct
        );
        if (allocationId is null)
        {
            return TransactionMutationResult.NotFound("Month allocation not found.");
        }

        if (
            input.CategoryId is not null
            && !await CategoryExistsForUserAsync(conn, userId, input.CategoryId.Value, ct)
        )
        {
            return TransactionMutationResult.NotFound("Category not found.");
        }

        const string updateSql = """
            UPDATE transactions
            SET month_allocation_id = @MonthAllocationId,
                category_id = @CategoryId,
                name = @Name,
                amount = @Amount,
                type = @Type,
                occurred_on = CAST(@OccurredOn AS DATE),
                notes = @Notes,
                updated_at = NOW()
            WHERE id = @TransactionId AND user_id = @UserId;
            """;

        await conn.ExecuteAsync(
            new CommandDefinition(
                updateSql,
                new
                {
                    TransactionId = transactionId,
                    UserId = userId,
                    MonthAllocationId = allocationId.Value,
                    input.CategoryId,
                    input.Name,
                    input.Amount,
                    input.Type,
                    OccurredOn = input.OccurredOn.ToString("yyyy-MM-dd"),
                    input.Notes,
                },
                cancellationToken: ct
            )
        );

        var updated = await GetByIdAsync(conn, userId, transactionId, ct);
        return TransactionMutationResult.Ok(updated!);
    }

    public async Task<bool> DeleteAsync(
        Guid userId,
        Guid transactionId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            DELETE FROM transactions
            WHERE id = @TransactionId AND user_id = @UserId;
            """;

        var affected = await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { TransactionId = transactionId, UserId = userId },
                cancellationToken: ct
            )
        );
        return affected > 0;
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Validate month_allocation_id and category_id against the session user_id on
    // every write so users cannot attach transactions to another user's records.
    // Missing and foreign IDs both return 404 to avoid leaking existence.
    private static async Task<Guid?> ResolveAllocationIdAsync(
        NpgsqlConnection conn,
        Guid userId,
        Guid? monthAllocationId,
        YearMonth? month,
        CancellationToken ct
    )
    {
        if (monthAllocationId is not null)
        {
            const string sql = """
                SELECT id
                FROM month_allocations
                WHERE id = @Id AND user_id = @UserId;
                """;
            return await conn.QuerySingleOrDefaultAsync<Guid?>(
                new CommandDefinition(
                    sql,
                    new { Id = monthAllocationId.Value, UserId = userId },
                    cancellationToken: ct
                )
            );
        }

        if (month is not null)
        {
            const string sql = """
                SELECT id
                FROM month_allocations
                WHERE user_id = @UserId AND year = @Year AND month = @Month;
                """;
            return await conn.QuerySingleOrDefaultAsync<Guid?>(
                new CommandDefinition(
                    sql,
                    new
                    {
                        UserId = userId,
                        Year = (short)month.Year,
                        Month = (short)month.Month,
                    },
                    cancellationToken: ct
                )
            );
        }

        return null;
    }

    private static async Task<bool> CategoryExistsForUserAsync(
        NpgsqlConnection conn,
        Guid userId,
        Guid categoryId,
        CancellationToken ct
    )
    {
        const string sql = """
            SELECT EXISTS (
                SELECT 1
                FROM categories
                WHERE id = @CategoryId AND user_id = @UserId
            );
            """;

        return await conn.ExecuteScalarAsync<bool>(
            new CommandDefinition(
                sql,
                new { CategoryId = categoryId, UserId = userId },
                cancellationToken: ct
            )
        );
    }

    private static async Task<TransactionDto?> GetByIdAsync(
        NpgsqlConnection conn,
        Guid userId,
        Guid transactionId,
        CancellationToken ct
    )
    {
        const string sql = """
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
            WHERE t.id = @TransactionId AND t.user_id = @UserId;
            """;

        var row = await conn.QuerySingleOrDefaultAsync<TransactionRow>(
            new CommandDefinition(
                sql,
                new { TransactionId = transactionId, UserId = userId },
                cancellationToken: ct
            )
        );
        return row?.ToDto();
    }

    // Replace backslash first so we do not double-escape the backslashes added below.
    private static string EscapeLikePattern(string value) =>
        value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
