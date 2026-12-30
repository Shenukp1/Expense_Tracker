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
        using HttpClient client = fixture.CreateCookieClient();
        HttpResponseMessage response = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Schema_ContainsAllElevenTables()
    {
        string[] expected =
        [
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
        ];

        List<string> actual = await fixture.QueryColumnAsync(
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
        using HttpClient client = fixture.CreateCookieClient();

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
                    new ChangePasswordRequest("password123", "newpassword123")
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PutAsJsonAsync(
                    "/api/account/currency",
                    new UpdateCurrencyRequest("CAD")
                )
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
        using HttpClient client = fixture.CreateCookieClient();
        HttpResponseMessage response = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest("alice", "password123", "wrong-code")
        );

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Register_ValidatesUsernameAndPassword()
    {
        using HttpClient client = fixture.CreateCookieClient();

        HttpResponseMessage shortUser = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest("ab", "password123", PostgresTestFixture.TestInviteCode)
        );
        Assert.Equal(HttpStatusCode.BadRequest, shortUser.StatusCode);

        HttpResponseMessage shortPassword = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest("alice", "short", PostgresTestFixture.TestInviteCode)
        );
        Assert.Equal(HttpStatusCode.BadRequest, shortPassword.StatusCode);
    }

    [Fact]
    public async Task Register_CreatesUserStarterCategoriesAndHashedSessionCookie()
    {
        using HttpClient client = fixture.CreateCookieClient();
        HttpResponseMessage response = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest("Alice", "password123", PostgresTestFixture.TestInviteCode)
        );

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var user = await response.Content.ReadFromJsonAsync<UserDto>();
        Assert.NotNull(user);
        Assert.Equal("Alice", user.Username);
        Assert.Equal("USD", user.CurrencyCode);

        Assert.True(
            response.Headers.TryGetValues("Set-Cookie", out IEnumerable<string>? setCookies)
        );
        string sidHeader = Assert.Single(
            setCookies,
            h => h.StartsWith("sid=", StringComparison.Ordinal)
        );
        Assert.Contains("httponly", sidHeader, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=lax", sidHeader, StringComparison.OrdinalIgnoreCase);

        string rawToken = sidHeader.Split(';', 2)[0]["sid=".Length..];
        string expectedHash = Convert
            .ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken)))
            .ToLowerInvariant();
        string? storedHash = await fixture.QueryScalarAsync<string>(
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
        using HttpClient firstClient = fixture.CreateCookieClient();
        HttpResponseMessage first = await RegisterAsync(firstClient, "Alice", "password123");
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        using HttpClient secondClient = fixture.CreateCookieClient();
        HttpResponseMessage duplicate = await RegisterAsync(secondClient, "alice", "password456");
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [Fact]
    public async Task Login_Logout_AndLogoutAll_WorkEndToEnd()
    {
        using HttpClient deviceA = fixture.CreateCookieClient();
        Assert.Equal(
            HttpStatusCode.Created,
            (await RegisterAsync(deviceA, "Alice", "password123")).StatusCode
        );

        using HttpClient deviceB = fixture.CreateCookieClient();
        HttpResponseMessage wrongPassword = await deviceB.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest("Alice", "wrong-password")
        );
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPassword.StatusCode);

        HttpResponseMessage loginB = await deviceB.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest("alice", "password123")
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
                    new LoginRequest("Alice", "password123")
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
        using HttpClient deviceA = fixture.CreateCookieClient();
        await RegisterAsync(deviceA, "Alice", "oldpassword123");

        using HttpClient deviceB = fixture.CreateCookieClient();
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await deviceB.PostAsJsonAsync(
                    "/api/auth/login",
                    new LoginRequest("Alice", "oldpassword123")
                )
            ).StatusCode
        );

        HttpResponseMessage wrongCurrent = await deviceA.PutAsJsonAsync(
            "/api/account/password",
            new ChangePasswordRequest("incorrect", "newpassword123")
        );
        Assert.Equal(HttpStatusCode.Unauthorized, wrongCurrent.StatusCode);

        HttpResponseMessage changed = await deviceA.PutAsJsonAsync(
            "/api/account/password",
            new ChangePasswordRequest("oldpassword123", "newpassword123")
        );
        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await deviceA.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await deviceB.GetAsync("/api/auth/me")).StatusCode
        );

        using HttpClient loginClient = fixture.CreateCookieClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await loginClient.PostAsJsonAsync(
                    "/api/auth/login",
                    new LoginRequest("Alice", "oldpassword123")
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await loginClient.PostAsJsonAsync(
                    "/api/auth/login",
                    new LoginRequest("Alice", "newpassword123")
                )
            ).StatusCode
        );
    }

    [Fact]
    public async Task UpdateCurrency_SupportsUsdAndCadAndRejectsInvalid()
    {
        using HttpClient client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        HttpResponseMessage invalid = await client.PutAsJsonAsync(
            "/api/account/currency",
            new UpdateCurrencyRequest("EUR")
        );
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        HttpResponseMessage updated = await client.PutAsJsonAsync(
            "/api/account/currency",
            new UpdateCurrencyRequest("cad")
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
        using HttpClient client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        HttpResponseMessage create = await client.PostAsJsonAsync(
            "/api/categories",
            new CategoryRequest("Pets")
        );
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<CategoryDto>();
        Assert.NotNull(created);
        Assert.Equal("Pets", created.Name);

        HttpResponseMessage duplicate = await client.PostAsJsonAsync(
            "/api/categories",
            new CategoryRequest("pets")
        );
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        HttpResponseMessage empty = await client.PostAsJsonAsync(
            "/api/categories",
            new CategoryRequest("   ")
        );
        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);

        HttpResponseMessage conflictRename = await client.PutAsJsonAsync(
            $"/api/categories/{created.Id}",
            new CategoryRequest("groceries")
        );
        Assert.Equal(HttpStatusCode.Conflict, conflictRename.StatusCode);

        HttpResponseMessage rename = await client.PutAsJsonAsync(
            $"/api/categories/{created.Id}",
            new CategoryRequest("Veterinary")
        );
        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        var renamed = await rename.Content.ReadFromJsonAsync<CategoryDto>();
        Assert.Equal("Veterinary", renamed?.Name);

        HttpResponseMessage delete = await client.DeleteAsync($"/api/categories/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        HttpResponseMessage deleteAgain = await client.DeleteAsync($"/api/categories/{created.Id}");
        Assert.Equal(HttpStatusCode.NotFound, deleteAgain.StatusCode);
    }

    [Fact]
    public async Task Categories_AreStrictlyIsolatedPerUser()
    {
        using HttpClient userAClient = fixture.CreateCookieClient();
        await RegisterAsync(userAClient, "Alice", "password123");

        using HttpClient userBClient = fixture.CreateCookieClient();
        await RegisterAsync(userBClient, "Bob", "password123");

        HttpResponseMessage createA = await userAClient.PostAsJsonAsync(
            "/api/categories",
            new CategoryRequest("Secret Fund")
        );
        Assert.Equal(HttpStatusCode.Created, createA.StatusCode);
        var categoryA = await createA.Content.ReadFromJsonAsync<CategoryDto>();
        Assert.NotNull(categoryA);

        var listB = await userBClient.GetFromJsonAsync<List<CategoryDto>>("/api/categories");
        Assert.NotNull(listB);
        Assert.Equal(8, listB.Count);
        Assert.DoesNotContain(listB, c => c.Id == categoryA.Id || c.Name == "Secret Fund");

        HttpResponseMessage editAttempt = await userBClient.PutAsJsonAsync(
            $"/api/categories/{categoryA.Id}",
            new CategoryRequest("Hijacked")
        );
        Assert.Equal(HttpStatusCode.NotFound, editAttempt.StatusCode);

        HttpResponseMessage deleteAttempt = await userBClient.DeleteAsync(
            $"/api/categories/{categoryA.Id}"
        );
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
            new RegisterRequest(username, password, PostgresTestFixture.TestInviteCode)
        );
}
