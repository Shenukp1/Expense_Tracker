// The purpose of this file is to run SQL queries for users, sessions, and starter category seeding.

using backend.Models;
using Dapper;
using Npgsql;

namespace backend.Repositories;

public sealed class UserRepository(NpgsqlDataSource dataSource)
{
    public static readonly IReadOnlyList<string> DefaultCategories =
    [
        "Groceries",
        "Housing",
        "Utilities",
        "Dining",
        "Transport",
        "Subscriptions",
        "Entertainment",
        "Savings",
    ];

    public async Task<UserRecord?> GetByUsernameAsync(
        string username,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        // Match usernames case-insensitively to align with `uq_users_username_lower`.
        const string sql = """
            SELECT id, username, password_hash, currency_code, created_at, updated_at
            FROM users
            WHERE LOWER(username) = LOWER(@Username);
            """;

        return await conn.QuerySingleOrDefaultAsync<UserRecord>(
            new CommandDefinition(sql, new { Username = username }, cancellationToken: ct)
        );
    }

    public async Task<UserRecord?> GetByIdAsync(Guid userId, CancellationToken ct = default)
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT id, username, password_hash, currency_code, created_at, updated_at
            FROM users
            WHERE id = @UserId;
            """;

        return await conn.QuerySingleOrDefaultAsync<UserRecord>(
            new CommandDefinition(sql, new { UserId = userId }, cancellationToken: ct)
        );
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Create the user and seed all 8 starter categories in one DB transaction
    // so a partial failure never leaves a user without default categories.
    public async Task<UserRecord> CreateUserWithDefaultCategoriesAsync(
        string username,
        string passwordHash,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        await using NpgsqlTransaction tx = await conn.BeginTransactionAsync(ct);

        const string insertUserSql = """
            INSERT INTO users (username, password_hash)
            VALUES (@Username, @PasswordHash)
            RETURNING id, username, password_hash, currency_code, created_at, updated_at;
            """;

        var user = await conn.QuerySingleAsync<UserRecord>(
            new CommandDefinition(
                insertUserSql,
                new { Username = username, PasswordHash = passwordHash },
                transaction: tx,
                cancellationToken: ct
            )
        );

        const string insertCategorySql = """
            INSERT INTO categories (user_id, name)
            VALUES (@UserId, @Name);
            """;

        foreach (string categoryName in DefaultCategories)
        {
            await conn.ExecuteAsync(
                new CommandDefinition(
                    insertCategorySql,
                    new { UserId = user.Id, Name = categoryName },
                    transaction: tx,
                    cancellationToken: ct
                )
            );
        }

        await tx.CommitAsync(ct);
        return user;
    }

    public async Task CreateSessionAsync(
        Guid userId,
        string tokenHash,
        DateTimeOffset expiresAt,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            INSERT INTO sessions (user_id, token_hash, expires_at)
            VALUES (@UserId, @TokenHash, @ExpiresAt);
            """;

        await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new
                {
                    UserId = userId,
                    TokenHash = tokenHash,
                    ExpiresAt = expiresAt,
                },
                cancellationToken: ct
            )
        );
    }

    public async Task<SessionUserRecord?> GetActiveSessionUserAsync(
        string tokenHash,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT s.id AS session_id, u.id AS user_id, u.username, u.currency_code, s.expires_at
            FROM sessions s
            INNER JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = @TokenHash AND s.expires_at > NOW();
            """;

        return await conn.QuerySingleOrDefaultAsync<SessionUserRecord>(
            new CommandDefinition(sql, new { TokenHash = tokenHash }, cancellationToken: ct)
        );
    }

    public async Task TouchSessionAsync(
        Guid sessionId,
        DateTimeOffset expiresAt,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE sessions
            SET last_seen_at = NOW(), expires_at = @ExpiresAt
            WHERE id = @SessionId;
            """;

        await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { SessionId = sessionId, ExpiresAt = expiresAt },
                cancellationToken: ct
            )
        );
    }

    public async Task DeleteSessionByTokenHashAsync(
        string tokenHash,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = "DELETE FROM sessions WHERE token_hash = @TokenHash;";
        await conn.ExecuteAsync(
            new CommandDefinition(sql, new { TokenHash = tokenHash }, cancellationToken: ct)
        );
    }

    public async Task DeleteAllSessionsForUserAsync(Guid userId, CancellationToken ct = default)
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = "DELETE FROM sessions WHERE user_id = @UserId;";
        await conn.ExecuteAsync(
            new CommandDefinition(sql, new { UserId = userId }, cancellationToken: ct)
        );
    }

    public async Task DeleteOtherSessionsForUserAsync(
        Guid userId,
        Guid keepSessionId,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            DELETE FROM sessions
            WHERE user_id = @UserId AND id <> @KeepSessionId;
            """;

        await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { UserId = userId, KeepSessionId = keepSessionId },
                cancellationToken: ct
            )
        );
    }

    public async Task UpdatePasswordHashAsync(
        Guid userId,
        string newPasswordHash,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE users
            SET password_hash = @PasswordHash, updated_at = NOW()
            WHERE id = @UserId;
            """;

        await conn.ExecuteAsync(
            new CommandDefinition(
                sql,
                new { UserId = userId, PasswordHash = newPasswordHash },
                cancellationToken: ct
            )
        );
    }

    public async Task<UserRecord?> UpdateCurrencyAsync(
        Guid userId,
        string currencyCode,
        CancellationToken ct = default
    )
    {
        await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE users
            SET currency_code = @CurrencyCode, updated_at = NOW()
            WHERE id = @UserId
            RETURNING id, username, password_hash, currency_code, created_at, updated_at;
            """;

        return await conn.QuerySingleOrDefaultAsync<UserRecord>(
            new CommandDefinition(
                sql,
                new { UserId = userId, CurrencyCode = currencyCode },
                cancellationToken: ct
            )
        );
    }
}
