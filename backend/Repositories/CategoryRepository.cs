// The purpose of this file is to run user-scoped SQL queries for budget categories.

using backend.Models;
using Dapper;
using Npgsql;

namespace backend.Repositories;

// Every query filters by `user_id` so users can only access their own categories.
public sealed class CategoryRepository(NpgsqlDataSource dataSource)
{
    public async Task<IReadOnlyList<CategoryDto>> ListAsync(
        Guid userId,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT id, name, created_at
            FROM categories
            WHERE user_id = @UserId
            ORDER BY LOWER(name), name;
            """;

        IEnumerable<CategoryDto> rows = await conn.QueryAsync<CategoryDto>(
            new CommandDefinition(sql, new { UserId = userId }, cancellationToken: ct)
        );
        return rows.ToList();
    }

    public async Task<CategoryDto?> GetByIdAsync(
        Guid userId,
        Guid categoryId,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT id, name, created_at
            FROM categories
            WHERE id = @CategoryId AND user_id = @UserId;
            """;

        return await conn.QuerySingleOrDefaultAsync<CategoryDto>(
            new CommandDefinition(
                sql,
                new { CategoryId = categoryId, UserId = userId },
                cancellationToken: ct
            )
        );
    }

    public async Task<CategoryDto> CreateAsync(
        Guid userId,
        string name,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            INSERT INTO categories (user_id, name)
            VALUES (@UserId, @Name)
            RETURNING id, name, created_at;
            """;

        return await conn.QuerySingleAsync<CategoryDto>(
            new CommandDefinition(sql, new { UserId = userId, Name = name }, cancellationToken: ct)
        );
    }

    public async Task<CategoryDto?> UpdateAsync(
        Guid userId,
        Guid categoryId,
        string name,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE categories
            SET name = @Name
            WHERE id = @CategoryId AND user_id = @UserId
            RETURNING id, name, created_at;
            """;

        return await conn.QuerySingleOrDefaultAsync<CategoryDto>(
            new CommandDefinition(
                sql,
                new
                {
                    CategoryId = categoryId,
                    UserId = userId,
                    Name = name,
                },
                cancellationToken: ct
            )
        );
    }

    public async Task<bool> DeleteAsync(
        Guid userId,
        Guid categoryId,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = "DELETE FROM categories WHERE id = @CategoryId AND user_id = @UserId;";
        int affected = await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { CategoryId = categoryId, UserId = userId },
                cancellationToken: ct
            )
        );
        return affected > 0;
    }
}
