// The purpose of this file is to integration test income streams, recurring
// commitments, lazy materialization, arrears, and postToBudget against Postgres.

using System.Net;
using System.Net.Http.Json;
using backend.Models;
using Xunit;

namespace backend.Tests;

[Collection("Postgres")]
public sealed class RecurringIntegrationTests(PostgresTestFixture fixture) : IAsyncLifetime
{
    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task UnauthenticatedRequests_Return401()
    {
        using var client = fixture.CreateCookieClient();

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/income-streams")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/recurring?month=2026-12")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PatchAsJsonAsync(
                    $"/api/recurring/occurrences/{Guid.NewGuid()}",
                    new { status = "paid" }
                )
            ).StatusCode
        );
    }

    [Fact]
    public async Task IncomeStreams_CrudValidationAndMonthlyProjection()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var invalidDateRange = await client.PostAsJsonAsync(
            "/api/income-streams",
            new
            {
                name = "Bad Dates",
                amount = 1000,
                cadence = "monthly",
                startDate = "2026-06-15",
                endDate = "2026-06-01",
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, invalidDateRange.StatusCode);

        var weeklyResp = await client.PostAsJsonAsync(
            "/api/income-streams",
            new
            {
                name = "Paycheck",
                amount = 500,
                cadence = "weekly",
                startDate = "2026-01-02",
                notes = "Every Friday",
            }
        );
        Assert.Equal(HttpStatusCode.Created, weeklyResp.StatusCode);
        var weekly = await weeklyResp.Content.ReadFromJsonAsync<IncomeStreamDto>();
        Assert.NotNull(weekly);

        var bonusResp = await client.PostAsJsonAsync(
            "/api/income-streams",
            new
            {
                name = "Tax Refund",
                amount = 800,
                cadence = "one_time",
                startDate = "2026-05-10",
            }
        );
        Assert.Equal(HttpStatusCode.Created, bonusResp.StatusCode);

        // May 2026 has 5 Fridays (5 * 500 = 2500) + one-time bonus (800) = 3300.
        var may = await client.GetFromJsonAsync<IncomeStreamsResponse>(
            "/api/income-streams?month=2026-05"
        );
        Assert.NotNull(may);
        Assert.Equal("2026-05", may.Month);
        Assert.Equal(3300m, may.ProjectedMonthlyTotal);
        Assert.Equal(2, may.Streams.Count);

        // April 2026 has 4 Fridays (4 * 500 = 2000) and no bonus.
        var april = await client.GetFromJsonAsync<IncomeStreamsResponse>(
            "/api/income-streams?month=2026-04"
        );
        Assert.NotNull(april);
        Assert.Equal(2000m, april.ProjectedMonthlyTotal);

        var updateResp = await client.PutAsJsonAsync(
            $"/api/income-streams/{weekly.Id}",
            new
            {
                name = "Paycheck (Updated)",
                amount = 600,
                cadence = "weekly",
                startDate = "2026-01-02",
                isActive = true,
                notes = "Raise",
            }
        );
        Assert.Equal(HttpStatusCode.OK, updateResp.StatusCode);

        var aprilUpdated = await client.GetFromJsonAsync<IncomeStreamsResponse>(
            "/api/income-streams?month=2026-04"
        );
        Assert.Equal(2400m, aprilUpdated?.ProjectedMonthlyTotal);

        var deleteResp = await client.DeleteAsync($"/api/income-streams/{weekly.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        var badMonth = await client.GetAsync("/api/income-streams?month=2026-99");
        Assert.Equal(HttpStatusCode.BadRequest, badMonth.StatusCode);
    }

    [Fact]
    public async Task Recurring_LazyMaterializationSnapshotImmutabilityAndArrearsRecalculation()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var createResp = await client.PostAsJsonAsync(
            "/api/recurring",
            new
            {
                name = "Internet",
                amount = 100,
                commitmentType = "bill",
                cadence = "monthly",
                startDate = "2026-10-31",
            }
        );
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<RecurringCommitmentDto>();
        Assert.NotNull(created);

        // Materialize Oct & Nov at $100 (also verifies idempotency on repeated GET).
        var novFirst = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-11"
        );
        var novSecond = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-11"
        );
        Assert.NotNull(novFirst);
        Assert.NotNull(novSecond);
        var novItem = Assert.Single(novFirst.Commitments);
        Assert.Equal(2, novItem.UnpaidCount);
        Assert.Equal(2, novItem.UnpaidMultiplier);
        Assert.Equal(200m, novItem.CumulativeAmountDue);
        Assert.Equal(100m, novItem.CarriedArrearsAmount);
        Assert.Equal(100m, novItem.DueThisMonthAmount);
        Assert.Equal(
            new DateOnly(2026, 11, 30),
            Assert.Single(novItem.CurrentMonthOccurrences).DueDate
        );
        Assert.Equal(
            new DateOnly(2026, 10, 31),
            Assert.Single(novItem.PriorUnpaidOccurrences).DueDate
        );
        Assert.Equal(2, Assert.Single(novSecond.Commitments).UnpaidCount);

        var totalRowsAfterNov = await fixture.QueryScalarAsync<long>(
            "SELECT COUNT(*) FROM recurring_occurrences WHERE recurring_commitment_id = @Id;",
            ("Id", created.Id)
        );
        Assert.Equal(2L, totalRowsAfterNov);

        // Edit commitment price to $125 -> Oct & Nov snapshots stay $100, Dec gets $125.
        var editResp = await client.PutAsJsonAsync(
            $"/api/recurring/{created.Id}",
            new
            {
                name = "Internet",
                amount = 125,
                commitmentType = "bill",
                cadence = "monthly",
                startDate = "2026-10-31",
                isActive = true,
            }
        );
        Assert.Equal(HttpStatusCode.OK, editResp.StatusCode);

        var dec = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-12"
        );
        Assert.NotNull(dec);
        var decItem = Assert.Single(dec.Commitments);
        Assert.Equal(3, decItem.UnpaidCount);
        Assert.Equal(3, decItem.UnpaidMultiplier);
        Assert.Equal(325m, decItem.CumulativeAmountDue);
        Assert.Equal(200m, decItem.CarriedArrearsAmount);
        Assert.Equal(125m, decItem.DueThisMonthAmount);
        Assert.Equal(125m, Assert.Single(decItem.CurrentMonthOccurrences).AmountDue);
        Assert.All(decItem.PriorUnpaidOccurrences, o => Assert.Equal(100m, o.AmountDue));

        // Retroactively mark October paid and November skipped -> December becomes 1x ($125).
        var octOcc = decItem.PriorUnpaidOccurrences.Single(o =>
            o.DueDate == new DateOnly(2026, 10, 31)
        );
        var novOcc = decItem.PriorUnpaidOccurrences.Single(o =>
            o.DueDate == new DateOnly(2026, 11, 30)
        );

        var payOct = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{octOcc.Id}",
            new { status = "paid" }
        );
        Assert.Equal(HttpStatusCode.OK, payOct.StatusCode);

        var decAfterOct = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-12"
        );
        var decItemAfterOct = Assert.Single(decAfterOct!.Commitments);
        Assert.Equal(2, decItemAfterOct.UnpaidCount);
        Assert.Equal(225m, decItemAfterOct.CumulativeAmountDue);
        Assert.Equal(100m, decItemAfterOct.CarriedArrearsAmount);

        var skipNov = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{novOcc.Id}",
            new { status = "skipped" }
        );
        Assert.Equal(HttpStatusCode.OK, skipNov.StatusCode);

        var decAfterNov = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-12"
        );
        var decItemAfterNov = Assert.Single(decAfterNov!.Commitments);
        Assert.Equal(1, decItemAfterNov.UnpaidCount);
        Assert.Equal(125m, decItemAfterNov.CumulativeAmountDue);
        Assert.Equal(0m, decItemAfterNov.CarriedArrearsAmount);
        Assert.Empty(decItemAfterNov.PriorUnpaidOccurrences);
    }

    [Fact]
    public async Task Recurring_PostToBudgetCreatesDeletesLinkedTransactionAndReturns409WhenMissingAllocation()
    {
        using var client = fixture.CreateCookieClient();
        var user = await RegisterAsync(client, "Alice", "password123");

        var categories = await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories");
        Assert.NotNull(categories);
        var category = categories[0];

        var createResp = await client.PostAsJsonAsync(
            "/api/recurring",
            new
            {
                name = "Rent",
                amount = 1500,
                commitmentType = "bill",
                cadence = "monthly",
                startDate = "2026-11-01",
                categoryId = category.Id,
            }
        );
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);

        var view = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-11"
        );
        var occ = Assert.Single(Assert.Single(view!.Commitments).CurrentMonthOccurrences);

        // No month_allocations row for 2026-11 -> 409 Conflict and stays unpaid.
        var missingAllocResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occ.Id}",
            new { status = "paid", postToBudget = true }
        );
        Assert.Equal(HttpStatusCode.Conflict, missingAllocResp.StatusCode);

        var statusAfterConflict = await fixture.QueryScalarAsync<string>(
            "SELECT status FROM recurring_occurrences WHERE id = @Id;",
            ("Id", occ.Id)
        );
        Assert.Equal("unpaid", statusAfterConflict);

        // Seed tracker + month_allocation for 2026-11 directly in Postgres.
        var trackerId = await fixture.QueryScalarAsync<Guid>(
            """
            INSERT INTO monthly_budget_trackers (user_id, start_year, start_month, end_year, end_month)
            VALUES (@UserId, 2026, 11, 2026, 11)
            RETURNING id;
            """,
            ("UserId", user.Id)
        );
        var allocId = await fixture.QueryScalarAsync<Guid>(
            """
            INSERT INTO month_allocations (tracker_id, user_id, year, month, budget_amount)
            VALUES (@TrackerId, @UserId, 2026, 11, 3000)
            RETURNING id;
            """,
            ("TrackerId", trackerId),
            ("UserId", user.Id)
        );

        var postResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occ.Id}",
            new { status = "paid", postToBudget = true }
        );
        Assert.Equal(HttpStatusCode.OK, postResp.StatusCode);
        var paidOcc = await postResp.Content.ReadFromJsonAsync<RecurringOccurrenceDto>();
        Assert.NotNull(paidOcc);
        Assert.Equal("paid", paidOcc.Status);
        Assert.NotNull(paidOcc.PaidAt);
        Assert.NotNull(paidOcc.TransactionId);

        var txAmount = await fixture.QueryScalarAsync<decimal>(
            "SELECT amount FROM transactions WHERE id = @TxId AND month_allocation_id = @AllocId;",
            ("TxId", paidOcc.TransactionId.Value),
            ("AllocId", allocId)
        );
        Assert.Equal(1500m, txAmount);

        // Re-marking paid with postToBudget=true does not create a duplicate transaction.
        var rePayResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occ.Id}",
            new { status = "paid", postToBudget = true }
        );
        Assert.Equal(HttpStatusCode.OK, rePayResp.StatusCode);
        var txCountAfterRepay = await fixture.QueryScalarAsync<long>(
            "SELECT COUNT(*) FROM transactions WHERE user_id = @UserId;",
            ("UserId", user.Id)
        );
        Assert.Equal(1L, txCountAfterRepay);

        // Transitioning back to unpaid unlinks and deletes the linked transaction.
        var unpayResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occ.Id}",
            new { status = "unpaid" }
        );
        Assert.Equal(HttpStatusCode.OK, unpayResp.StatusCode);
        var unpaidOcc = await unpayResp.Content.ReadFromJsonAsync<RecurringOccurrenceDto>();
        Assert.Equal("unpaid", unpaidOcc!.Status);
        Assert.Null(unpaidOcc.PaidAt);
        Assert.Null(unpaidOcc.TransactionId);

        var txCountAfterUnpay = await fixture.QueryScalarAsync<long>(
            "SELECT COUNT(*) FROM transactions WHERE user_id = @UserId;",
            ("UserId", user.Id)
        );
        Assert.Equal(0L, txCountAfterUnpay);
    }

    [Fact]
    public async Task Recurring_ValidatesBillSavingsConstraintArchivesWithoutLosingHistoryAndIsolatesUsers()
    {
        using var aliceClient = fixture.CreateCookieClient();
        var alice = await RegisterAsync(aliceClient, "Alice", "password123");

        using var bobClient = fixture.CreateCookieClient();
        await RegisterAsync(bobClient, "Bob", "password123");

        var goalId = await fixture.QueryScalarAsync<Guid>(
            """
            INSERT INTO savings_goals (user_id, name, target_amount)
            VALUES (@UserId, 'Emergency Fund', 5000)
            RETURNING id;
            """,
            ("UserId", alice.Id)
        );

        // Bill commitment cannot link a savings goal.
        var invalidBill = await aliceClient.PostAsJsonAsync(
            "/api/recurring",
            new
            {
                name = "Bad Bill",
                amount = 50,
                commitmentType = "bill",
                cadence = "monthly",
                startDate = "2026-10-01",
                savingsGoalId = goalId,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, invalidBill.StatusCode);

        // Savings commitment linked to Alice's goal succeeds.
        var savingsResp = await aliceClient.PostAsJsonAsync(
            "/api/recurring",
            new
            {
                name = "Emergency Transfer",
                amount = 200,
                commitmentType = "savings",
                cadence = "monthly",
                startDate = "2026-10-01",
                savingsGoalId = goalId,
            }
        );
        Assert.Equal(HttpStatusCode.Created, savingsResp.StatusCode);
        var savings = await savingsResp.Content.ReadFromJsonAsync<RecurringCommitmentDto>();
        Assert.NotNull(savings);
        Assert.Equal("Emergency Fund", savings.SavingsGoalName);

        // Bob cannot link Alice's savings goal or modify Alice's commitment/occurrences.
        var bobGoalAttempt = await bobClient.PostAsJsonAsync(
            "/api/recurring",
            new
            {
                name = "Stolen Goal",
                amount = 50,
                commitmentType = "savings",
                cadence = "monthly",
                startDate = "2026-10-01",
                savingsGoalId = goalId,
            }
        );
        Assert.Equal(HttpStatusCode.NotFound, bobGoalAttempt.StatusCode);

        var aliceOct = await aliceClient.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-10"
        );
        var aliceOcc = Assert.Single(Assert.Single(aliceOct!.Commitments).CurrentMonthOccurrences);

        var bobList = await bobClient.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-10"
        );
        Assert.Empty(bobList!.Commitments);

        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bobClient.PatchAsJsonAsync(
                    $"/api/recurring/occurrences/{aliceOcc.Id}",
                    new { status = "paid" }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await bobClient.DeleteAsync($"/api/recurring/{savings.Id}")).StatusCode
        );

        // Mark Alice's October occurrence paid, then archive commitment.
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await aliceClient.PatchAsJsonAsync(
                    $"/api/recurring/occurrences/{aliceOcc.Id}",
                    new { status = "paid" }
                )
            ).StatusCode
        );
        var archiveResp = await aliceClient.DeleteAsync($"/api/recurring/{savings.Id}");
        Assert.Equal(HttpStatusCode.OK, archiveResp.StatusCode);
        var archived = await archiveResp.Content.ReadFromJsonAsync<RecurringCommitmentDto>();
        Assert.False(archived!.IsActive);
        Assert.NotNull(archived.EndDate);

        // History remains intact in October, and no new rows are materialized in future months.
        var octAfterArchive = await aliceClient.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-10"
        );
        var archivedOct = Assert.Single(octAfterArchive!.Commitments);
        Assert.False(archivedOct.IsActive);
        Assert.Equal("paid", Assert.Single(archivedOct.CurrentMonthOccurrences).Status);

        var novAfterArchive = await aliceClient.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-11"
        );
        Assert.Empty(novAfterArchive!.Commitments);
        var totalOccs = await fixture.QueryScalarAsync<long>(
            "SELECT COUNT(*) FROM recurring_occurrences WHERE recurring_commitment_id = @Id;",
            ("Id", savings.Id)
        );
        Assert.Equal(1L, totalOccs);
    }

    private static async Task<UserDto> RegisterAsync(
        HttpClient client,
        string username,
        string password
    )
    {
        var resp = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username,
                password,
                inviteCode = PostgresTestFixture.TestInviteCode,
            }
        );
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);
        return (await resp.Content.ReadFromJsonAsync<UserDto>())!;
    }
}
