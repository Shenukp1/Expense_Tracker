// The purpose of this file is to integration test tracker and transaction API
// endpoints against PostgreSQL, covering overlaps, rollover, search escaping,
// and strict per-user isolation.

using System.Net;
using System.Net.Http.Json;
using backend.Models;
using Xunit;

namespace backend.Tests;

[Collection("Postgres")]
public sealed class TrackerIntegrationTests(PostgresTestFixture fixture) : IAsyncLifetime
{
    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task UnauthenticatedTrackerAndTransactionRequests_Return401()
    {
        using var client = fixture.CreateCookieClient();
        var dummyId = Guid.NewGuid();

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/trackers")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/trackers", new { })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PutAsJsonAsync($"/api/trackers/{dummyId}", new { })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.DeleteAsync($"/api/trackers/{dummyId}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/transactions")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/transactions", new { })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PutAsJsonAsync($"/api/transactions/{dummyId}", new { })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.DeleteAsync($"/api/transactions/{dummyId}")).StatusCode
        );
    }

    [Fact]
    public async Task Trackers_CrudOverlapValidationAndDeleteGuardrails()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        // Create tracker spanning Jul-Sep 2026
        var createResp = await client.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-07",
                endMonthKey = "2026-09",
                carryOverFromPrevious = true,
                months = new[]
                {
                    new { monthKey = "2026-07", budget = 1000m },
                    new { monthKey = "2026-08", budget = 1200m },
                    new { monthKey = "2026-09", budget = 1100m },
                },
            }
        );
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var tracker = await createResp.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>();
        Assert.NotNull(tracker);
        Assert.Equal(3, tracker.Months.Count);
        Assert.Equal(6, tracker.Months[0].Month); // July -> 0-indexed 6
        Assert.Equal(7, tracker.Months[1].Month); // August -> 0-indexed 7
        Assert.Equal(8, tracker.Months[2].Month); // September -> 0-indexed 8

        // Overlapping single month returns 409 naming August 2026
        var overlapSingle = await client.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-08",
                endMonthKey = "2026-08",
                carryOverFromPrevious = true,
                months = new[] { new { monthKey = "2026-08", budget = 900m } },
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, overlapSingle.StatusCode);
        var singleErr = await overlapSingle.Content.ReadFromJsonAsync<ErrorResponse>();
        Assert.Contains("August 2026", singleErr?.Error);

        // Overlapping multiple months names both months
        var overlapMulti = await client.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-08",
                endMonthKey = "2026-10",
                carryOverFromPrevious = true,
                months = new[]
                {
                    new { monthKey = "2026-08", budget = 900m },
                    new { monthKey = "2026-09", budget = 900m },
                    new { monthKey = "2026-10", budget = 900m },
                },
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, overlapMulti.StatusCode);
        var multiErr = await overlapMulti.Content.ReadFromJsonAsync<ErrorResponse>();
        Assert.Contains("August 2026", multiErr?.Error);
        Assert.Contains("September 2026", multiErr?.Error);

        // Add a transaction to September 2026
        var sepMonth = tracker.Months[2];
        var txResp = await client.PostAsJsonAsync(
            "/api/transactions",
            new
            {
                monthAllocationId = sepMonth.Id,
                name = "Flight",
                amount = 450m,
                type = "expense",
                occurredOn = "2026-09-12",
                notes = "Autumn trip",
            }
        );
        Assert.Equal(HttpStatusCode.Created, txResp.StatusCode);
        var createdTx = await txResp.Content.ReadFromJsonAsync<TransactionDto>();
        Assert.NotNull(createdTx);

        // Shrinking tracker to exclude September is blocked with 409
        var shrinkBlocked = await client.PutAsJsonAsync(
            $"/api/trackers/{tracker.Id}",
            new
            {
                startMonthKey = "2026-07",
                endMonthKey = "2026-08",
                carryOverFromPrevious = true,
                months = new[]
                {
                    new { monthKey = "2026-07", budget = 1000m },
                    new { monthKey = "2026-08", budget = 1200m },
                },
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, shrinkBlocked.StatusCode);
        var shrinkErr = await shrinkBlocked.Content.ReadFromJsonAsync<ErrorResponse>();
        Assert.Contains("September 2026", shrinkErr?.Error);

        // Deleting tracker while September has a transaction is blocked with 409
        var deleteBlocked = await client.DeleteAsync($"/api/trackers/{tracker.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deleteBlocked.StatusCode);

        // Delete the transaction, then shrinking & deleting succeed
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await client.DeleteAsync($"/api/transactions/{createdTx.Id}")).StatusCode
        );

        var shrinkOk = await client.PutAsJsonAsync(
            $"/api/trackers/{tracker.Id}",
            new
            {
                startMonthKey = "2026-07",
                endMonthKey = "2026-08",
                carryOverFromPrevious = false,
                months = new[]
                {
                    new { monthKey = "2026-07", budget = 1000m },
                    new { monthKey = "2026-08", budget = 1200m },
                },
            }
        );
        Assert.Equal(HttpStatusCode.OK, shrinkOk.StatusCode);
        var updated = await shrinkOk.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>();
        Assert.NotNull(updated);
        Assert.Equal(2, updated.Months.Count);
        Assert.False(updated.CarryOverFromPrevious);

        Assert.Equal(
            HttpStatusCode.NoContent,
            (await client.DeleteAsync($"/api/trackers/{tracker.Id}")).StatusCode
        );

        var listAfterDelete = await client.GetFromJsonAsync<List<MonthlyBudgetTrackerDto>>(
            "/api/trackers"
        );
        Assert.NotNull(listAfterDelete);
        Assert.Empty(listAfterDelete);
    }

    [Fact]
    public async Task SignedRollover_RecalculatesAcrossTrackersAndGapMonthsOnEdit()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        // Tracker 1: Jan 2026 ($1000)
        var t1Resp = await client.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-01",
                endMonthKey = "2026-01",
                carryOverFromPrevious = true,
                months = new[] { new { monthKey = "2026-01", budget = 1000m } },
            }
        );
        var t1 = (await t1Resp.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>())!;

        // Tracker 2: Mar 2026 ($800) with carryOverFromPrevious = true (gap: Feb 2026)
        var t2Resp = await client.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-03",
                endMonthKey = "2026-03",
                carryOverFromPrevious = true,
                months = new[] { new { monthKey = "2026-03", budget = 800m } },
            }
        );
        var t2 = (await t2Resp.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>())!;

        // Initially Jan ends +1000 -> Mar inherits +1000 (effective 1800)
        Assert.Equal(1000m, t2.Months[0].RolloverIn);
        Assert.Equal(1800m, t2.Months[0].EffectiveBudget);

        // Spend $1250 in Jan -> ending -250 -> Mar inherits -250 (effective 550)
        var txResp = await client.PostAsJsonAsync(
            "/api/transactions",
            new
            {
                monthAllocationId = t1.Months[0].Id,
                name = "Emergency Repair",
                amount = 1250m,
                type = "expense",
                occurredOn = "2026-01-15",
            }
        );
        Assert.Equal(HttpStatusCode.Created, txResp.StatusCode);

        var trackersAfterExpense = await client.GetFromJsonAsync<List<MonthlyBudgetTrackerDto>>(
            "/api/trackers"
        );
        Assert.NotNull(trackersAfterExpense);
        Assert.Equal(-250m, trackersAfterExpense[0].Months[0].EndingBalance);
        Assert.Equal(-250m, trackersAfterExpense[1].Months[0].RolloverIn);
        Assert.Equal(550m, trackersAfterExpense[1].Months[0].EffectiveBudget);

        // Edit Jan budget to $1500 -> ending +250 -> Mar inherits +250 (effective 1050)
        var editT1 = await client.PutAsJsonAsync(
            $"/api/trackers/{t1.Id}",
            new
            {
                startMonthKey = "2026-01",
                endMonthKey = "2026-01",
                carryOverFromPrevious = true,
                months = new[] { new { monthKey = "2026-01", budget = 1500m } },
            }
        );
        Assert.Equal(HttpStatusCode.OK, editT1.StatusCode);

        var trackersAfterBudgetEdit = await client.GetFromJsonAsync<List<MonthlyBudgetTrackerDto>>(
            "/api/trackers"
        );
        Assert.NotNull(trackersAfterBudgetEdit);
        Assert.Equal(250m, trackersAfterBudgetEdit[0].Months[0].EndingBalance);
        Assert.Equal(250m, trackersAfterBudgetEdit[1].Months[0].RolloverIn);
        Assert.Equal(1050m, trackersAfterBudgetEdit[1].Months[0].EffectiveBudget);

        // Toggle carryOverFromPrevious = false on Tracker 2 -> rollover resets to 0
        var disableCarry = await client.PutAsJsonAsync(
            $"/api/trackers/{t2.Id}",
            new
            {
                startMonthKey = "2026-03",
                endMonthKey = "2026-03",
                carryOverFromPrevious = false,
                months = new[] { new { monthKey = "2026-03", budget = 800m } },
            }
        );
        Assert.Equal(HttpStatusCode.OK, disableCarry.StatusCode);
        var updatedT2 = await disableCarry.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>();
        Assert.NotNull(updatedT2);
        Assert.Equal(0m, updatedT2.Months[0].RolloverIn);
        Assert.Equal(800m, updatedT2.Months[0].EffectiveBudget);
    }

    [Fact]
    public async Task Transactions_CrudMoveSearchAndFiltersWorkEndToEnd()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var categories = await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories");
        Assert.NotNull(categories);
        var groceries = categories.Single(c => c.Name == "Groceries");
        var utilities = categories.Single(c => c.Name == "Utilities");

        var trackerResp = await client.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-04",
                endMonthKey = "2026-05",
                carryOverFromPrevious = true,
                months = new[]
                {
                    new { monthKey = "2026-04", budget = 1000m },
                    new { monthKey = "2026-05", budget = 1000m },
                },
            }
        );
        var tracker = (await trackerResp.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>())!;
        var aprId = tracker.Months[0].Id;
        var mayId = tracker.Months[1].Id;

        var tx1 = await CreateTxAsync(
            client,
            aprId,
            groceries.Id,
            "Whole Foods Market",
            120.50m,
            "expense",
            "2026-04-05",
            "Organic veggies"
        );
        Assert.Equal("Groceries", tx1.CategoryName);
        Assert.Equal("2026-04", tx1.MonthKey);
        Assert.Equal("2026-04-05", tx1.OccurredOn);

        var tx2 = await CreateTxAsync(
            client,
            mayId,
            utilities.Id,
            "Electric Bill",
            85m,
            "expense",
            "2026-05-10",
            "Hydro monthly"
        );
        await CreateTxAsync(
            client,
            mayId,
            groceries.Id,
            "Store Rebate",
            25m,
            "deposit",
            "2026-05-15",
            "Coupon refund"
        );

        // Search by keyword in notes (ILIKE)
        var byNotes = await client.GetFromJsonAsync<List<TransactionDto>>(
            "/api/transactions?q=VEGGIES"
        );
        Assert.NotNull(byNotes);
        Assert.Single(byNotes);
        Assert.Equal(tx1.Id, byNotes[0].Id);

        // Search with wildcard characters treated literally
        var byWildcard = await client.GetFromJsonAsync<List<TransactionDto>>(
            "/api/transactions?q=%25"
        );
        Assert.NotNull(byWildcard);
        Assert.Empty(byWildcard);

        // Filter by categoryId and type
        var byCatAndType = await client.GetFromJsonAsync<List<TransactionDto>>(
            $"/api/transactions?categoryId={groceries.Id}&type=deposit"
        );
        Assert.NotNull(byCatAndType);
        Assert.Single(byCatAndType);
        Assert.Equal("Store Rebate", byCatAndType[0].Name);

        // Filter by date range
        var byDate = await client.GetFromJsonAsync<List<TransactionDto>>(
            "/api/transactions?from=2026-05-01&to=2026-05-12"
        );
        Assert.NotNull(byDate);
        Assert.Single(byDate);
        Assert.Equal(tx2.Id, byDate[0].Id);

        // Edit & move tx1 from April to May
        var moveResp = await client.PutAsJsonAsync(
            $"/api/transactions/{tx1.Id}",
            new
            {
                monthAllocationId = mayId,
                categoryId = utilities.Id,
                name = "Whole Foods Moved",
                amount = 130m,
                type = "expense",
                occurredOn = "2026-05-02",
                notes = "Moved to May",
            }
        );
        Assert.Equal(HttpStatusCode.OK, moveResp.StatusCode);
        var moved = await moveResp.Content.ReadFromJsonAsync<TransactionDto>();
        Assert.NotNull(moved);
        Assert.Equal(mayId, moved.MonthAllocationId);
        Assert.Equal("2026-05", moved.MonthKey);
        Assert.Equal("Utilities", moved.CategoryName);
        Assert.Equal("2026-05-02", moved.OccurredOn);

        // Delete tx2
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await client.DeleteAsync($"/api/transactions/{tx2.Id}")).StatusCode
        );
    }

    [Fact]
    public async Task TrackersTransactionsAndCategories_AreStrictlyIsolatedPerUser()
    {
        using var alice = fixture.CreateCookieClient();
        await RegisterAsync(alice, "Alice", "password123");

        using var bob = fixture.CreateCookieClient();
        await RegisterAsync(bob, "Bob", "password123");

        var aliceCategories = (await alice.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!;
        var aliceCat = aliceCategories[0];

        var aliceTrackerResp = await alice.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-06",
                endMonthKey = "2026-06",
                carryOverFromPrevious = true,
                months = new[] { new { monthKey = "2026-06", budget = 1000m } },
            }
        );
        var aliceTracker = (
            await aliceTrackerResp.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>()
        )!;
        var aliceMonthId = aliceTracker.Months[0].Id;

        var aliceTx = await CreateTxAsync(
            alice,
            aliceMonthId,
            aliceCat.Id,
            "Alice Secret Expense",
            99m,
            "expense",
            "2026-06-05",
            "Private"
        );

        // Bob has his own tracker in June (no cross-user conflict)
        var bobTrackerResp = await bob.PostAsJsonAsync(
            "/api/trackers",
            new
            {
                startMonthKey = "2026-06",
                endMonthKey = "2026-06",
                carryOverFromPrevious = true,
                months = new[] { new { monthKey = "2026-06", budget = 500m } },
            }
        );
        Assert.Equal(HttpStatusCode.Created, bobTrackerResp.StatusCode);
        var bobTracker = (
            await bobTrackerResp.Content.ReadFromJsonAsync<MonthlyBudgetTrackerDto>()
        )!;
        var bobMonthId = bobTracker.Months[0].Id;

        // Bob cannot see Alice's transactions in search
        var bobSearch = await bob.GetFromJsonAsync<List<TransactionDto>>("/api/transactions");
        Assert.NotNull(bobSearch);
        Assert.Empty(bobSearch);

        // Bob cannot edit or delete Alice's tracker
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bob.PutAsJsonAsync(
                    $"/api/trackers/{aliceTracker.Id}",
                    new
                    {
                        startMonthKey = "2026-06",
                        endMonthKey = "2026-06",
                        carryOverFromPrevious = false,
                        months = new[] { new { monthKey = "2026-06", budget = 1m } },
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await bob.DeleteAsync($"/api/trackers/{aliceTracker.Id}")).StatusCode
        );

        // Bob cannot post a transaction into Alice's month allocation
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bob.PostAsJsonAsync(
                    "/api/transactions",
                    new
                    {
                        monthAllocationId = aliceMonthId,
                        name = "Intrusion",
                        amount = 10m,
                        type = "expense",
                        occurredOn = "2026-06-10",
                    }
                )
            ).StatusCode
        );

        // Bob cannot use Alice's category on his own month allocation
        var foreignCategoryAttempt = await bob.PostAsJsonAsync(
            "/api/transactions",
            new
            {
                monthAllocationId = bobMonthId,
                categoryId = aliceCat.Id,
                name = "Foreign Cat",
                amount = 10m,
                type = "expense",
                occurredOn = "2026-06-10",
            }
        );
        Assert.True(
            foreignCategoryAttempt.StatusCode
                is HttpStatusCode.NotFound
                    or HttpStatusCode.BadRequest
        );

        // Bob cannot edit or delete Alice's transaction
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bob.PutAsJsonAsync(
                    $"/api/transactions/{aliceTx.Id}",
                    new
                    {
                        monthAllocationId = bobMonthId,
                        name = "Hijacked",
                        amount = 1m,
                        type = "expense",
                        occurredOn = "2026-06-10",
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await bob.DeleteAsync($"/api/transactions/{aliceTx.Id}")).StatusCode
        );
    }

    private static async Task<TransactionDto> CreateTxAsync(
        HttpClient client,
        Guid monthAllocationId,
        Guid? categoryId,
        string name,
        decimal amount,
        string type,
        string occurredOn,
        string? notes
    )
    {
        var resp = await client.PostAsJsonAsync(
            "/api/transactions",
            new
            {
                monthAllocationId,
                categoryId,
                name,
                amount,
                type,
                occurredOn,
                notes,
            }
        );
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);
        return (await resp.Content.ReadFromJsonAsync<TransactionDto>())!;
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
