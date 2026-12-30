// The purpose of this file is to handle Postgres CRUD queries for income streams.

using System.Globalization;
using backend.Models;
using Dapper;
using Npgsql;

namespace backend.Repositories;

public sealed class IncomeRepository(NpgsqlDataSource dataSource)
{
    public async Task<IReadOnlyList<IncomeStreamDto>> ListAsync(
        Guid userId,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            SELECT
                id,
                name,
                amount,
                cadence,
                start_date::text AS start_date,
                end_date::text AS end_date,
                is_active,
                notes,
                created_at,
                updated_at
            FROM income_streams
            WHERE user_id = @UserId
            ORDER BY is_active DESC, LOWER(name), created_at;
            """;

        var rows = await conn.QueryAsync<IncomeStreamRow>(
            new CommandDefinition(sql, new { UserId = userId }, cancellationToken: ct)
        );
        // Monthly projection is filled in by IncomeEndpoints when ?month= is provided.
        return rows.Select(r => r.ToDto(null)).ToList();
    }

    public async Task<IncomeStreamDto> CreateAsync(
        Guid userId,
        ValidatedIncomeStream input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            INSERT INTO income_streams (
                user_id, name, amount, cadence, start_date, end_date, is_active, notes
            )
            VALUES (
                @UserId, @Name, @Amount, @Cadence, @StartDate::date, @EndDate::date, @IsActive, @Notes
            )
            RETURNING
                id,
                name,
                amount,
                cadence,
                start_date::text AS start_date,
                end_date::text AS end_date,
                is_active,
                notes,
                created_at,
                updated_at;
            """;

        var row = await conn.QuerySingleAsync<IncomeStreamRow>(
            new CommandDefinition(
                sql,
                new
                {
                    UserId = userId,
                    input.Name,
                    input.Amount,
                    input.Cadence,
                    StartDate = FormatDate(input.StartDate),
                    EndDate = input.EndDate.HasValue ? FormatDate(input.EndDate.Value) : null,
                    input.IsActive,
                    input.Notes,
                },
                cancellationToken: ct
            )
        );
        return row.ToDto(null);
    }

    public async Task<IncomeStreamDto?> UpdateAsync(
        Guid userId,
        Guid id,
        ValidatedIncomeStream input,
        CancellationToken ct = default
    )
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = """
            UPDATE income_streams
            SET
                name = @Name,
                amount = @Amount,
                cadence = @Cadence,
                start_date = @StartDate::date,
                end_date = @EndDate::date,
                is_active = @IsActive,
                notes = @Notes,
                updated_at = NOW()
            WHERE id = @Id AND user_id = @UserId
            RETURNING
                id,
                name,
                amount,
                cadence,
                start_date::text AS start_date,
                end_date::text AS end_date,
                is_active,
                notes,
                created_at,
                updated_at;
            """;

        var row = await conn.QuerySingleOrDefaultAsync<IncomeStreamRow>(
            new CommandDefinition(
                sql,
                new
                {
                    Id = id,
                    UserId = userId,
                    input.Name,
                    input.Amount,
                    input.Cadence,
                    StartDate = FormatDate(input.StartDate),
                    EndDate = input.EndDate.HasValue ? FormatDate(input.EndDate.Value) : null,
                    input.IsActive,
                    input.Notes,
                },
                cancellationToken: ct
            )
        );
        return row?.ToDto(null);
    }

    public async Task<bool> DeleteAsync(Guid userId, Guid id, CancellationToken ct = default)
    {
        await using var conn = await dataSource.OpenConnectionAsync(ct);
        const string sql = "DELETE FROM income_streams WHERE id = @Id AND user_id = @UserId;";
        var affected = await conn.ExecuteAsync(
            new CommandDefinition(sql, new { Id = id, UserId = userId }, cancellationToken: ct)
        );
        return affected > 0;
    }

    // Cast date columns as text in SQL so Dapper round-trips yyyy-MM-dd cleanly into DateOnly.
    private static string FormatDate(DateOnly date) =>
        date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private sealed class IncomeStreamRow
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string Cadence { get; set; } = string.Empty;
        public string StartDate { get; set; } = string.Empty;
        public string? EndDate { get; set; }
        public bool IsActive { get; set; }
        public string? Notes { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }

        public IncomeStreamDto ToDto(decimal? projectedMonthlyAmount) =>
            new(
                Id,
                Name,
                Amount,
                Cadence,
                DateOnly.ParseExact(StartDate, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                EndDate is null
                    ? null
                    : DateOnly.ParseExact(EndDate, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                IsActive,
                Notes,
                projectedMonthlyAmount,
                CreatedAt,
                UpdatedAt
            );
    }
}
