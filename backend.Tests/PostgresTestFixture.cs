// The purpose of this file is to set up a test Postgres database and WebApplicationFactory with cookie support.

using backend.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Npgsql;
using Testcontainers.PostgreSql;
using Xunit;

namespace backend.Tests;

[CollectionDefinition("Postgres")]
public sealed class PostgresCollection : ICollectionFixture<PostgresTestFixture>;

public sealed class PostgresTestFixture : IAsyncLifetime
{
    public const string TestInviteCode = "test-invite";

    private PostgreSqlContainer? _container;
    private WebApplicationFactory<Program>? _factory;

    public string ConnectionString { get; private set; } = string.Empty;

    public async Task InitializeAsync()
    {
        // Prefer the Compose Postgres service when running in Docker; otherwise start Testcontainers.
        string? externalDbUrl = Environment.GetEnvironmentVariable("TEST_DATABASE_URL");
        if (!string.IsNullOrWhiteSpace(externalDbUrl))
        {
            ConnectionString = DbInitializer.NormalizeConnectionString(externalDbUrl);
        }
        else
        {
            _container = new PostgreSqlBuilder().WithImage("postgres:16-alpine").Build();
            await _container.StartAsync();
            ConnectionString = _container.GetConnectionString();
        }

        // Run migrations twice to verify DbUp scripts are idempotent.
        DbInitializer.Initialize(ConnectionString);
        DbInitializer.Initialize(ConnectionString);

        Environment.SetEnvironmentVariable("DATABASE_URL", ConnectionString);
        Environment.SetEnvironmentVariable("INVITE_CODE", TestInviteCode);
        Environment.SetEnvironmentVariable("COOKIE_SECURE", "false");

        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration(
                (_, config) =>
                {
                    config.AddInMemoryCollection(
                        new Dictionary<string, string?>
                        {
                            ["DATABASE_URL"] = ConnectionString,
                            ["INVITE_CODE"] = TestInviteCode,
                            ["COOKIE_SECURE"] = "false",
                        }
                    );
                }
            );
        });
    }

    public HttpClient CreateCookieClient()
    {
        if (_factory is null)
        {
            throw new InvalidOperationException("Test factory is not initialized.");
        }

        return _factory.CreateClient(
            new WebApplicationFactoryClientOptions
            {
                AllowAutoRedirect = false,
                HandleCookies = true,
            }
        );
    }

    public async Task ResetDatabaseAsync()
    {
        await using var conn = new NpgsqlConnection(ConnectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand("TRUNCATE TABLE users CASCADE;", conn);
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<T?> QueryScalarAsync<T>(string sql, params (string Name, object Value)[] args)
    {
        await using var conn = new NpgsqlConnection(ConnectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, conn);
        foreach ((string name, object value) in args)
        {
            cmd.Parameters.AddWithValue(name, value);
        }

        object? result = await cmd.ExecuteScalarAsync();
        if (result is null or DBNull)
        {
            return default;
        }

        return (T)result;
    }

    public async Task<List<string>> QueryColumnAsync(string sql)
    {
        var values = new List<string>();
        await using var conn = new NpgsqlConnection(ConnectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, conn);
        await using NpgsqlDataReader reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            values.Add(reader.GetString(0));
        }

        return values;
    }

    public async Task DisposeAsync()
    {
        if (_factory is not null)
        {
            await _factory.DisposeAsync();
        }

        if (_container is not null)
        {
            await _container.DisposeAsync();
        }
    }
}
