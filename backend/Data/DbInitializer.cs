// The purpose of this file is to normalize Postgres connection strings and run embedded DbUp migrations on startup.

using Dapper;
using DbUp;
using DbUp.Engine;
using Npgsql;

namespace backend.Data;

public static class DbInitializer
{
    public static string NormalizeConnectionString(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            throw new InvalidOperationException("DATABASE_URL is required.");
        }

        // Pass through standard Npgsql key/value connection strings unchanged.
        if (
            !raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            && !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)
        )
        {
            return raw;
        }

        var uri = new Uri(raw);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            string[] parts = uri.UserInfo.Split(':', 2);
            builder.Username = Uri.UnescapeDataString(parts[0]);
            if (parts.Length > 1)
            {
                builder.Password = Uri.UnescapeDataString(parts[1]);
            }
        }

        if (!string.IsNullOrEmpty(uri.Query))
        {
            string[] query = uri
                .Query.TrimStart('?')
                .Split('&', StringSplitOptions.RemoveEmptyEntries);
            foreach (string pair in query)
            {
                string[] kv = pair.Split('=', 2);
                if (
                    kv.Length == 2
                    && string.Equals(kv[0], "sslmode", StringComparison.OrdinalIgnoreCase)
                    && Enum.TryParse<SslMode>(
                        Uri.UnescapeDataString(kv[1]),
                        true,
                        out SslMode sslMode
                    )
                )
                {
                    builder.SslMode = sslMode;
                }
            }
        }

        return builder.ConnectionString;
    }

    public static void Initialize(string connectionString)
    {
        // Map Postgres snake_case columns to C# PascalCase properties automatically.
        DefaultTypeMap.MatchNamesWithUnderscores = true;

        UpgradeEngine upgrader = DeployChanges
            .To.PostgresqlDatabase(connectionString)
            .WithScriptsEmbeddedInAssembly(typeof(DbInitializer).Assembly)
            .WithTransactionPerScript()
            .LogToConsole()
            .Build();

        DatabaseUpgradeResult result = upgrader.PerformUpgrade();
        if (!result.Successful)
        {
            throw new InvalidOperationException(
                $"Database migration failed: {result.Error.Message}",
                result.Error
            );
        }
    }
}
