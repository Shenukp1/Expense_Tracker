// The purpose of this file is to test schema setup, auth flows, account settings, and category isolation against Postgres.

using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using backend.Models;
using Xunit;

namespace backend.Tests;

[Collection("Postgres")]
public sealed class AuthAndCategoryIntegrationTests(PostgresTestFixture fixture) : IAsyncLifetime
{
    // Wipe all user-owned rows before each test via cascading foreign keys.
    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Health_ReturnsOk()
    {
        using var client = fixture.CreateCookieClient();
        var response = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Schema_ContainsAllElevenTables()
    {
        var expected = new[]
        {
            "categories",
            "income_streams",
            "month_allocations",
            "monthly_budget_trackers",
            "recurring_commitments",
            "recurring_occurrences",
            "savings_contributions",
            "savings_goals",
            "sessions",
            "transactions",
            "users",
        };

        var actual = await fixture.QueryColumnAsync(
            """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name <> 'schemaversions'
            ORDER BY table_name;
            """
        );

        Assert.Equal(expected, actual);
    }

    [Fact]
    public async Task UnauthenticatedRequests_Return401()
    {
        using var client = fixture.CreateCookieClient();

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/auth/me")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsync("/api/auth/logout-all", null)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PutAsJsonAsync(
                    "/api/account/password",
                    new { currentPassword = "password123", newPassword = "newpassword123" }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PutAsJsonAsync("/api/account/currency", new { currencyCode = "CAD" })
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/categories")).StatusCode
        );
    }

    [Fact]
    public async Task Register_RejectsInvalidInviteCode()
    {
        using var client = fixture.CreateCookieClient();
        var response = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username = "alice",
                password = "password123",
                inviteCode = "wrong-code",
            }
        );

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Register_ValidatesUsernameAndPassword()
    {
        using var client = fixture.CreateCookieClient();

        var shortUser = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username = "ab",
                password = "password123",
                inviteCode = PostgresTestFixture.TestInviteCode,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, shortUser.StatusCode);

        var shortPassword = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username = "alice",
                password = "short",
                inviteCode = PostgresTestFixture.TestInviteCode,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, shortPassword.StatusCode);
    }

    [Fact]
    public async Task Register_CreatesUserStarterCategoriesAndHashedSessionCookie()
    {
        using var client = fixture.CreateCookieClient();
        var response = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username = "Alice",
                password = "password123",
                inviteCode = PostgresTestFixture.TestInviteCode,
            }
        );

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var user = await response.Content.ReadFromJsonAsync<UserDto>();
        Assert.NotNull(user);
        Assert.Equal("Alice", user.Username);
        Assert.Equal("USD", user.CurrencyCode);

        Assert.True(response.Headers.TryGetValues("Set-Cookie", out var setCookies));
        var sidHeader = Assert.Single(
            setCookies,
            h => h.StartsWith("sid=", StringComparison.Ordinal)
        );
        Assert.Contains("httponly", sidHeader, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=lax", sidHeader, StringComparison.OrdinalIgnoreCase);

        var rawToken = sidHeader.Split(';', 2)[0]["sid=".Length..];
        var expectedHash = Convert
            .ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken)))
            .ToLowerInvariant();
        var storedHash = await fixture.QueryScalarAsync<string>(
            "SELECT token_hash FROM sessions WHERE user_id = @UserId;",
            ("UserId", user.Id)
        );
        Assert.Equal(expectedHash, storedHash);

        var categories = await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories");
        Assert.NotNull(categories);
        Assert.Equal(8, categories.Count);
        Assert.Contains(categories, c => c.Name == "Groceries");
        Assert.Contains(categories, c => c.Name == "Savings");

        var me = await client.GetFromJsonAsync<UserDto>("/api/auth/me");
        Assert.NotNull(me);
        Assert.Equal(user.Id, me.Id);
    }

    [Fact]
    public async Task Register_RejectsDuplicateUsernameCaseInsensitive()
    {
        using var firstClient = fixture.CreateCookieClient();
        var first = await RegisterAsync(firstClient, "Alice", "password123");
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        using var secondClient = fixture.CreateCookieClient();
        var duplicate = await RegisterAsync(secondClient, "alice", "password456");
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [Fact]
    public async Task Login_Logout_AndLogoutAll_WorkEndToEnd()
    {
        using var deviceA = fixture.CreateCookieClient();
        Assert.Equal(
            HttpStatusCode.Created,
            (await RegisterAsync(deviceA, "Alice", "password123")).StatusCode
        );

        using var deviceB = fixture.CreateCookieClient();
        var wrongPassword = await deviceB.PostAsJsonAsync(
            "/api/auth/login",
            new { username = "Alice", password = "wrong-password" }
        );
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPassword.StatusCode);

        var loginB = await deviceB.PostAsJsonAsync(
            "/api/auth/login",
            new { username = "alice", password = "password123" }
        );
        Assert.Equal(HttpStatusCode.OK, loginB.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await deviceA.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await deviceB.GetAsync("/api/auth/me")).StatusCode);

        Assert.Equal(
            HttpStatusCode.NoContent,
            (await deviceA.PostAsync("/api/auth/logout", null)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await deviceA.GetAsync("/api/auth/me")).StatusCode
        );
        Assert.Equal(HttpStatusCode.OK, (await deviceB.GetAsync("/api/auth/me")).StatusCode);

        Assert.Equal(
            HttpStatusCode.OK,
            (
                await deviceA.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = "Alice", password = "password123" }
                )
            ).StatusCode
        );

        Assert.Equal(
            HttpStatusCode.NoContent,
            (await deviceB.PostAsync("/api/auth/logout-all", null)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await deviceA.GetAsync("/api/auth/me")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await deviceB.GetAsync("/api/auth/me")).StatusCode
        );
    }

    [Fact]
    public async Task ChangePassword_UpdatesCredentialsAndRevokesOtherSessions()
    {
        using var deviceA = fixture.CreateCookieClient();
        await RegisterAsync(deviceA, "Alice", "oldpassword123");

        using var deviceB = fixture.CreateCookieClient();
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await deviceB.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = "Alice", password = "oldpassword123" }
                )
            ).StatusCode
        );

        var wrongCurrent = await deviceA.PutAsJsonAsync(
            "/api/account/password",
            new { currentPassword = "incorrect", newPassword = "newpassword123" }
        );
        Assert.Equal(HttpStatusCode.Unauthorized, wrongCurrent.StatusCode);

        var changed = await deviceA.PutAsJsonAsync(
            "/api/account/password",
            new { currentPassword = "oldpassword123", newPassword = "newpassword123" }
        );
        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await deviceA.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await deviceB.GetAsync("/api/auth/me")).StatusCode
        );

        using var loginClient = fixture.CreateCookieClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await loginClient.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = "Alice", password = "oldpassword123" }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await loginClient.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = "Alice", password = "newpassword123" }
                )
            ).StatusCode
        );
    }

    [Fact]
    public async Task UpdateCurrency_SupportsUsdAndCadAndRejectsInvalid()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var invalid = await client.PutAsJsonAsync(
            "/api/account/currency",
            new { currencyCode = "EUR" }
        );
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var updated = await client.PutAsJsonAsync(
            "/api/account/currency",
            new { currencyCode = "cad" }
        );
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var dto = await updated.Content.ReadFromJsonAsync<UserDto>();
        Assert.Equal("CAD", dto?.CurrencyCode);

        var me = await client.GetFromJsonAsync<UserDto>("/api/auth/me");
        Assert.Equal("CAD", me?.CurrencyCode);
    }

    [Fact]
    public async Task Categories_CrudAndDuplicateValidation()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var create = await client.PostAsJsonAsync("/api/categories", new { name = "Pets" });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<CategoryDto>();
        Assert.NotNull(created);
        Assert.Equal("Pets", created.Name);

        var duplicate = await client.PostAsJsonAsync("/api/categories", new { name = "pets" });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var empty = await client.PostAsJsonAsync("/api/categories", new { name = "   " });
        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);

        var conflictRename = await client.PutAsJsonAsync(
            $"/api/categories/{created.Id}",
            new { name = "groceries" }
        );
        Assert.Equal(HttpStatusCode.Conflict, conflictRename.StatusCode);

        var rename = await client.PutAsJsonAsync(
            $"/api/categories/{created.Id}",
            new { name = "Veterinary" }
        );
        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        var renamed = await rename.Content.ReadFromJsonAsync<CategoryDto>();
        Assert.Equal("Veterinary", renamed?.Name);

        var delete = await client.DeleteAsync($"/api/categories/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var deleteAgain = await client.DeleteAsync($"/api/categories/{created.Id}");
        Assert.Equal(HttpStatusCode.NotFound, deleteAgain.StatusCode);
    }

    [Fact]
    public async Task Categories_AreStrictlyIsolatedPerUser()
    {
        using var userAClient = fixture.CreateCookieClient();
        await RegisterAsync(userAClient, "Alice", "password123");

        using var userBClient = fixture.CreateCookieClient();
        await RegisterAsync(userBClient, "Bob", "password123");

        var createA = await userAClient.PostAsJsonAsync(
            "/api/categories",
            new { name = "Secret Fund" }
        );
        Assert.Equal(HttpStatusCode.Created, createA.StatusCode);
        var categoryA = await createA.Content.ReadFromJsonAsync<CategoryDto>();
        Assert.NotNull(categoryA);

        var listB = await userBClient.GetFromJsonAsync<List<CategoryDto>>("/api/categories");
        Assert.NotNull(listB);
        Assert.Equal(8, listB.Count);
        Assert.DoesNotContain(listB, c => c.Id == categoryA.Id || c.Name == "Secret Fund");

        var editAttempt = await userBClient.PutAsJsonAsync(
            $"/api/categories/{categoryA.Id}",
            new { name = "Hijacked" }
        );
        Assert.Equal(HttpStatusCode.NotFound, editAttempt.StatusCode);

        var deleteAttempt = await userBClient.DeleteAsync($"/api/categories/{categoryA.Id}");
        Assert.Equal(HttpStatusCode.NotFound, deleteAttempt.StatusCode);

        var listA = await userAClient.GetFromJsonAsync<List<CategoryDto>>("/api/categories");
        Assert.NotNull(listA);
        Assert.Contains(listA, c => c.Id == categoryA.Id && c.Name == "Secret Fund");
    }

    private static Task<HttpResponseMessage> RegisterAsync(
        HttpClient client,
        string username,
        string password
    ) =>
        client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username,
                password,
                inviteCode = PostgresTestFixture.TestInviteCode,
            }
        );
}
