// The purpose of this file is to configure DI, migrations, auth middleware, API routes, and the reset-password CLI command.

using backend.Data;
using backend.Endpoints;
using backend.Middleware;
using backend.Models;
using backend.Repositories;
using backend.Services;
using Npgsql;

var rawDatabaseUrl =
    Environment.GetEnvironmentVariable("DATABASE_URL")
    ?? Environment.GetEnvironmentVariable("ConnectionStrings__Default");

// Short-circuit into the password-reset CLI (revoking active sessions) before building the web host.
if (args.Length > 0 && string.Equals(args[0], "reset-password", StringComparison.OrdinalIgnoreCase))
{
    Environment.ExitCode = await RunResetPasswordAsync(args, rawDatabaseUrl);
    return;
}

var builder = WebApplication.CreateBuilder(args);

rawDatabaseUrl ??= builder.Configuration.GetConnectionString("Default");
var connectionString = DbInitializer.NormalizeConnectionString(rawDatabaseUrl ?? string.Empty);

DbInitializer.Initialize(connectionString);

var inviteCode = builder.Configuration["INVITE_CODE"] ?? string.Empty;

// IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
// Default `COOKIE_SECURE` to true so session cookies require HTTPS over Tailscale;
// only set `COOKIE_SECURE=false` for local HTTP development or tests.
var cookieSecureValue = builder.Configuration["COOKIE_SECURE"];
var cookieSecure = !string.Equals(cookieSecureValue, "false", StringComparison.OrdinalIgnoreCase);

var allowedOriginsRaw = builder.Configuration["CORS_ALLOWED_ORIGINS"];
var allowedOrigins = string.IsNullOrWhiteSpace(allowedOriginsRaw)
    ? ["http://localhost:5173", "http://127.0.0.1:5173"]
    : allowedOriginsRaw.Split(
        ',',
        StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries
    );

builder.Services.AddSingleton(new AuthSettings(inviteCode, cookieSecure));
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connectionString));
builder.Services.AddSingleton<AuthService>();
builder.Services.AddScoped<UserRepository>();
builder.Services.AddScoped<CategoryRepository>();
builder.Services.AddScoped<TrackerRepository>();
builder.Services.AddScoped<TransactionRepository>();
builder.Services.AddScoped<IncomeRepository>();
builder.Services.AddScoped<RecurringRepository>();
builder.Services.AddScoped<SavingsRepository>();

builder.Services.AddCors(options =>
{
    options.AddPolicy(
        "Frontend",
        policy =>
        {
            policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
        }
    );
});

if (
    string.IsNullOrWhiteSpace(builder.Configuration["ASPNETCORE_URLS"])
    && string.IsNullOrWhiteSpace(builder.Configuration["ASPNETCORE_HTTP_PORTS"])
)
{
    builder.WebHost.UseUrls("http://0.0.0.0:8080");
}

var app = builder.Build();

app.UseCors("Frontend");
app.UseMiddleware<SessionAuthMiddleware>();

app.MapAuthEndpoints();
app.MapCategoryEndpoints();
app.MapTrackerEndpoints();
app.MapTransactionEndpoints();
app.MapIncomeEndpoints();
app.MapRecurringEndpoints();
app.MapSavingsEndpoints();
app.MapDashboardEndpoints();
app.MapCsvEndpoints();

app.Run();

static async Task<int> RunResetPasswordAsync(string[] args, string? rawDatabaseUrl)
{
    if (args.Length != 3)
    {
        Console.Error.WriteLine("Usage: reset-password <username> <new-password>");
        return 1;
    }

    var username = args[1].Trim();
    var newPassword = args[2];
    var passwordError = AuthService.ValidatePassword(newPassword);
    if (passwordError is not null)
    {
        Console.Error.WriteLine(passwordError);
        return 1;
    }

    string connectionString;
    try
    {
        connectionString = DbInitializer.NormalizeConnectionString(rawDatabaseUrl ?? string.Empty);
    }
    catch (Exception ex)
    {
        Console.Error.WriteLine(ex.Message);
        return 1;
    }

    DbInitializer.Initialize(connectionString);

    await using var dataSource = NpgsqlDataSource.Create(connectionString);
    var userRepository = new UserRepository(dataSource);
    var authService = new AuthService();

    var user = await userRepository.GetByUsernameAsync(username);
    if (user is null)
    {
        Console.Error.WriteLine($"User '{username}' not found.");
        return 1;
    }

    var newHash = authService.HashPassword(user, newPassword);
    await userRepository.UpdatePasswordHashAsync(user.Id, newHash);
    await userRepository.DeleteAllSessionsForUserAsync(user.Id);

    Console.WriteLine($"Password reset for '{user.Username}'. All active sessions revoked.");
    return 0;
}

// Exposed for WebApplicationFactory<Program> in backend.Tests.
public partial class Program { }
