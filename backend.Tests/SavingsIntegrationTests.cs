// The purpose of this file is to integration-test savings goal CRUD, contribution math, recurring auto-sync, and per-user isolation against Postgres.

using System.Net;
using System.Net.Http.Json;
using backend.Models;
using backend.Repositories;
using Npgsql;
using Xunit;

namespace backend.Tests;

[Collection("Postgres")]
public sealed class SavingsIntegrationTests(PostgresTestFixture fixture) : IAsyncLifetime
{
    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task UnauthenticatedSavingsRequests_Return401()
    {
        using var client = fixture.CreateCookieClient();
        var dummyId = Guid.NewGuid();

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/savings-goals")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync($"/api/savings-goals/{dummyId}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(
                    "/api/savings-goals",
                    new { name = "Fund", targetAmount = 1000m }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PutAsJsonAsync(
                    $"/api/savings-goals/{dummyId}",
                    new { name = "Fund", targetAmount = 1000m }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.DeleteAsync($"/api/savings-goals/{dummyId}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(
                    $"/api/savings-goals/{dummyId}/contributions",
                    new
                    {
                        amount = 100m,
                        type = "deposit",
                        contributedOn = "2026-12-01",
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.DeleteAsync($"/api/savings-goals/{dummyId}/contributions/{dummyId}")
            ).StatusCode
        );
    }

    [Fact]
    public async Task SavingsGoals_CrudAndValidation_WorkEndToEnd()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var invalid = await client.PostAsJsonAsync(
            "/api/savings-goals",
            new { name = "   ", targetAmount = 500m }
        );
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var badAmount = await client.PostAsJsonAsync(
            "/api/savings-goals",
            new { name = "Bad Goal", targetAmount = 0m }
        );
        Assert.Equal(HttpStatusCode.BadRequest, badAmount.StatusCode);

        var badDate = await client.PostAsJsonAsync(
            "/api/savings-goals",
            new
            {
                name = "Bad Date",
                targetAmount = 500m,
                targetDate = "12/31/2027",
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, badDate.StatusCode);

        var createResponse = await client.PostAsJsonAsync(
            "/api/savings-goals",
            new
            {
                name = "Emergency Fund",
                targetAmount = 1000m,
                targetDate = "2027-06-30",
                notes = "Six months cushion",
            }
        );
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);

        var created = await createResponse.Content.ReadFromJsonAsync<SavingsGoalDto>();
        Assert.NotNull(created);
        Assert.Equal("Emergency Fund", created.Name);
        Assert.Equal(1000m, created.TargetAmount);
        Assert.Equal("2027-06-30", created.TargetDate);
        Assert.Equal("Six months cushion", created.Notes);
        Assert.False(created.IsArchived);
        Assert.Equal(0m, created.CurrentSaved);
        Assert.Equal(0m, created.PercentComplete);
        Assert.Equal(0, created.LinkedRecurringCount);
        Assert.Empty(created.LinkedRecurringNames);
        Assert.Empty(created.Contributions);

        // Update without specifying isArchived preserves existing value
        var updateResponse = await client.PutAsJsonAsync(
            $"/api/savings-goals/{created.Id}",
            new
            {
                name = "Emergency Reserve",
                targetAmount = 2000m,
                targetDate = "2027-12-31",
                notes = "Updated target",
                isArchived = true,
            }
        );
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);

        var archived = await updateResponse.Content.ReadFromJsonAsync<SavingsGoalDto>();
        Assert.NotNull(archived);
        Assert.Equal("Emergency Reserve", archived.Name);
        Assert.Equal(2000m, archived.TargetAmount);
        Assert.Equal("2027-12-31", archived.TargetDate);
        Assert.Equal("Updated target", archived.Notes);
        Assert.True(archived.IsArchived);

        var preserveArchiveResponse = await client.PutAsJsonAsync(
            $"/api/savings-goals/{created.Id}",
            new
            {
                name = "Emergency Reserve 2",
                targetAmount = 2000m,
                targetDate = (string?)null,
                notes = (string?)null,
            }
        );
        Assert.Equal(HttpStatusCode.OK, preserveArchiveResponse.StatusCode);
        var preserved = await preserveArchiveResponse.Content.ReadFromJsonAsync<SavingsGoalDto>();
        Assert.NotNull(preserved);
        Assert.True(preserved.IsArchived);
        Assert.Null(preserved.TargetDate);
        Assert.Null(preserved.Notes);

        var list = await client.GetFromJsonAsync<List<SavingsGoalDto>>("/api/savings-goals");
        Assert.NotNull(list);
        Assert.Single(list);

        var delete = await client.DeleteAsync($"/api/savings-goals/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var missing = await client.GetAsync($"/api/savings-goals/{created.Id}");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task Contributions_ComputeCurrentSavedAndPercentComplete_AndClamp()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var goal = await CreateGoalAsync(client, "Vacation", 1000m, "2027-08-01");

        var badType = await client.PostAsJsonAsync(
            $"/api/savings-goals/{goal.Id}/contributions",
            new
            {
                amount = 100m,
                type = "transfer",
                contributedOn = "2026-12-01",
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, badType.StatusCode);

        var dep1Resp = await client.PostAsJsonAsync(
            $"/api/savings-goals/{goal.Id}/contributions",
            new
            {
                amount = 450m,
                type = "deposit",
                contributedOn = "2026-12-01",
                notes = "Initial transfer",
            }
        );
        Assert.Equal(HttpStatusCode.Created, dep1Resp.StatusCode);
        var dep1 = await dep1Resp.Content.ReadFromJsonAsync<SavingsContributionDto>();
        Assert.NotNull(dep1);

        var wdrResp = await client.PostAsJsonAsync(
            $"/api/savings-goals/{goal.Id}/contributions",
            new
            {
                amount = 125.50m,
                type = "withdrawal",
                contributedOn = "2026-12-05",
                notes = "Flight deposit refund adjustment",
            }
        );
        Assert.Equal(HttpStatusCode.Created, wdrResp.StatusCode);
        var wdr = await wdrResp.Content.ReadFromJsonAsync<SavingsContributionDto>();
        Assert.NotNull(wdr);

        var afterTwo = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(afterTwo);
        Assert.Equal(324.50m, afterTwo.CurrentSaved);
        Assert.Equal(32.45m, afterTwo.PercentComplete);
        Assert.Equal(2, afterTwo.Contributions.Count);
        Assert.Equal(wdr.Id, afterTwo.Contributions[0].Id);
        Assert.Equal(dep1.Id, afterTwo.Contributions[1].Id);

        // Over-funding clamps percentComplete to 100
        var bigDep = await client.PostAsJsonAsync(
            $"/api/savings-goals/{goal.Id}/contributions",
            new
            {
                amount = 900m,
                type = "deposit",
                contributedOn = "2026-12-10",
            }
        );
        Assert.Equal(HttpStatusCode.Created, bigDep.StatusCode);
        var over = await client.GetFromJsonAsync<SavingsGoalDto>($"/api/savings-goals/{goal.Id}");
        Assert.NotNull(over);
        Assert.Equal(1224.50m, over.CurrentSaved);
        Assert.Equal(100m, over.PercentComplete);

        // Deleting a contribution updates currentSaved and percentComplete
        var delResp = await client.DeleteAsync(
            $"/api/savings-goals/{goal.Id}/contributions/{wdr.Id}"
        );
        Assert.Equal(HttpStatusCode.NoContent, delResp.StatusCode);

        var afterDelete = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(afterDelete);
        Assert.Equal(1350m, afterDelete.CurrentSaved);
        Assert.Equal(100m, afterDelete.PercentComplete);
        Assert.Equal(2, afterDelete.Contributions.Count);
    }

    [Fact]
    public async Task NegativeBalance_ClampsPercentCompleteToZero()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");

        var goal = await CreateGoalAsync(client, "Car", 1000m, null);
        await client.PostAsJsonAsync(
            $"/api/savings-goals/{goal.Id}/contributions",
            new
            {
                amount = 150m,
                type = "withdrawal",
                contributedOn = "2026-12-01",
            }
        );

        var fetched = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(fetched);
        Assert.Equal(-150m, fetched.CurrentSaved);
        Assert.Equal(0m, fetched.PercentComplete);
    }

    [Fact]
    public async Task OccurrenceContributionHelpers_AreIdempotentAndBlockManualDelete()
    {
        using var client = fixture.CreateCookieClient();
        var user = await RegisterAsync(client, "Alice", "password123");
        var goalA = await CreateGoalAsync(client, "House Down Payment", 10000m, null);
        var goalB = await CreateGoalAsync(client, "Renovation", 5000m, null);

        var (_, occurrenceId) = await SeedRecurringSavingsAsync(user.Id, goalA.Id, "Auto Save");

        await using var dataSource = NpgsqlDataSource.Create(fixture.ConnectionString);
        var repo = new SavingsRepository(dataSource);

        // First upsert inserts
        await using (var conn = await dataSource.OpenConnectionAsync())
        await using (var tx = await conn.BeginTransactionAsync())
        {
            var inserted = await repo.UpsertOccurrenceContributionAsync(
                conn,
                tx,
                user.Id,
                goalA.Id,
                occurrenceId,
                250m,
                new DateOnly(2026, 12, 15),
                "Monthly auto transfer"
            );
            await tx.CommitAsync();

            Assert.NotNull(inserted);
            Assert.Equal(occurrenceId, inserted.RecurringOccurrenceId);
            Assert.Equal(250m, inserted.Amount);
        }

        // Second upsert with same occurrenceId updates instead of duplicating
        await using (var conn = await dataSource.OpenConnectionAsync())
        await using (var tx = await conn.BeginTransactionAsync())
        {
            var updated = await repo.UpsertOccurrenceContributionAsync(
                conn,
                tx,
                user.Id,
                goalB.Id,
                occurrenceId,
                300m,
                new DateOnly(2026, 12, 16),
                "Adjusted transfer"
            );
            await tx.CommitAsync();

            Assert.NotNull(updated);
            Assert.Equal(goalB.Id, updated.SavingsGoalId);
            Assert.Equal(300m, updated.Amount);
            Assert.Equal("2026-12-16", updated.ContributedOn);
        }

        var count = await fixture.QueryScalarAsync<long>(
            "SELECT COUNT(*) FROM savings_contributions WHERE recurring_occurrence_id = @OccurrenceId;",
            ("OccurrenceId", occurrenceId)
        );
        Assert.Equal(1L, count);

        var fetchedGoalB = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goalB.Id}"
        );
        Assert.NotNull(fetchedGoalB);
        Assert.Equal(300m, fetchedGoalB.CurrentSaved);
        var autoContribution = Assert.Single(fetchedGoalB.Contributions);

        // Manual API DELETE rejects auto-logged entries
        var manualDelete = await client.DeleteAsync(
            $"/api/savings-goals/{goalB.Id}/contributions/{autoContribution.Id}"
        );
        Assert.Equal(HttpStatusCode.Conflict, manualDelete.StatusCode);

        // DeleteOccurrenceContributionAsync removes it cleanly and is idempotent
        await using (var conn = await dataSource.OpenConnectionAsync())
        await using (var tx = await conn.BeginTransactionAsync())
        {
            Assert.True(
                await repo.DeleteOccurrenceContributionAsync(conn, tx, user.Id, occurrenceId)
            );
            Assert.False(
                await repo.DeleteOccurrenceContributionAsync(conn, tx, user.Id, occurrenceId)
            );
            await tx.CommitAsync();
        }

        var afterDelete = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goalB.Id}"
        );
        Assert.NotNull(afterDelete);
        Assert.Equal(0m, afterDelete.CurrentSaved);
        Assert.Empty(afterDelete.Contributions);
    }

    [Fact]
    public async Task RecurringOccurrence_PaidUnpaidSkipped_AutoSyncsSavingsContribution()
    {
        using var client = fixture.CreateCookieClient();
        await RegisterAsync(client, "Alice", "password123");
        var goal = await CreateGoalAsync(client, "House Fund", 1000m, "2027-12-31");

        var createRecurring = await client.PostAsJsonAsync(
            "/api/recurring",
            new
            {
                name = "Monthly House Save",
                amount = 250m,
                commitmentType = "savings",
                cadence = "monthly",
                startDate = "2026-12-15",
                savingsGoalId = goal.Id,
            }
        );
        Assert.Equal(HttpStatusCode.Created, createRecurring.StatusCode);

        var monthView = await client.GetFromJsonAsync<RecurringMonthResponse>(
            "/api/recurring?month=2026-12"
        );
        Assert.NotNull(monthView);
        var commitment = Assert.Single(monthView.Commitments);
        Assert.Equal(goal.Id, commitment.SavingsGoalId);
        Assert.Equal("House Fund", commitment.SavingsGoalName);
        var occurrence = Assert.Single(commitment.CurrentMonthOccurrences);

        // Marking paid auto-creates a savings_contributions deposit row
        var paidResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occurrence.Id}",
            new { status = "paid", postToBudget = false }
        );
        Assert.Equal(HttpStatusCode.OK, paidResp.StatusCode);

        var goalAfterPaid = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(goalAfterPaid);
        Assert.Equal(250m, goalAfterPaid.CurrentSaved);
        Assert.Equal(25m, goalAfterPaid.PercentComplete);
        var autoEntry = Assert.Single(goalAfterPaid.Contributions);
        Assert.Equal(occurrence.Id, autoEntry.RecurringOccurrenceId);
        Assert.Equal("deposit", autoEntry.Type);
        Assert.Equal(250m, autoEntry.Amount);
        Assert.Equal("2026-12-15", autoEntry.ContributedOn);

        // Repeating paid is idempotent (no duplicate contribution)
        var paidAgainResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occurrence.Id}",
            new { status = "paid", postToBudget = false }
        );
        Assert.Equal(HttpStatusCode.OK, paidAgainResp.StatusCode);

        var goalAfterRepeat = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(goalAfterRepeat);
        Assert.Equal(250m, goalAfterRepeat.CurrentSaved);
        Assert.Single(goalAfterRepeat.Contributions);

        // Switching back to unpaid deletes the auto-logged contribution
        var unpaidResp = await client.PatchAsJsonAsync(
            $"/api/recurring/occurrences/{occurrence.Id}",
            new { status = "unpaid", postToBudget = false }
        );
        Assert.Equal(HttpStatusCode.OK, unpaidResp.StatusCode);

        var goalAfterUnpaid = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(goalAfterUnpaid);
        Assert.Equal(0m, goalAfterUnpaid.CurrentSaved);
        Assert.Empty(goalAfterUnpaid.Contributions);

        // Switching paid -> skipped also removes the auto-logged contribution
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await client.PatchAsJsonAsync(
                    $"/api/recurring/occurrences/{occurrence.Id}",
                    new { status = "paid", postToBudget = false }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await client.PatchAsJsonAsync(
                    $"/api/recurring/occurrences/{occurrence.Id}",
                    new { status = "skipped", postToBudget = false }
                )
            ).StatusCode
        );

        var goalAfterSkipped = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(goalAfterSkipped);
        Assert.Equal(0m, goalAfterSkipped.CurrentSaved);
        Assert.Empty(goalAfterSkipped.Contributions);
    }

    [Fact]
    public async Task DeletingGoal_NullsRecurringGoalIdAndKeepsCommitmentRow()
    {
        using var client = fixture.CreateCookieClient();
        var user = await RegisterAsync(client, "Alice", "password123");
        var goal = await CreateGoalAsync(client, "Rainy Day", 3000m, null);

        var (commitmentId, _) = await SeedRecurringSavingsAsync(
            user.Id,
            goal.Id,
            "Weekly Auto Save"
        );

        var fetched = await client.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{goal.Id}"
        );
        Assert.NotNull(fetched);
        Assert.Equal(1, fetched.LinkedRecurringCount);
        Assert.Equal(["Weekly Auto Save"], fetched.LinkedRecurringNames);

        var del = await client.DeleteAsync($"/api/savings-goals/{goal.Id}");
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);

        var commitmentExists = await fixture.QueryScalarAsync<long>(
            "SELECT COUNT(*) FROM recurring_commitments WHERE id = @Id;",
            ("Id", commitmentId)
        );
        Assert.Equal(1L, commitmentExists);

        var linkedGoalId = await fixture.QueryScalarAsync<Guid?>(
            "SELECT savings_goal_id FROM recurring_commitments WHERE id = @Id;",
            ("Id", commitmentId)
        );
        Assert.Null(linkedGoalId);
    }

    [Fact]
    public async Task SavingsGoals_AndContributions_AreStrictlyIsolatedPerUser()
    {
        using var alice = fixture.CreateCookieClient();
        var aliceUser = await RegisterAsync(alice, "Alice", "password123");

        using var bob = fixture.CreateCookieClient();
        var bobUser = await RegisterAsync(bob, "Bob", "password123");

        var aliceGoal = await CreateGoalAsync(alice, "Alice Secret Goal", 5000m, null);
        var contribResp = await alice.PostAsJsonAsync(
            $"/api/savings-goals/{aliceGoal.Id}/contributions",
            new
            {
                amount = 200m,
                type = "deposit",
                contributedOn = "2026-12-01",
            }
        );
        var aliceContrib = await contribResp.Content.ReadFromJsonAsync<SavingsContributionDto>();
        Assert.NotNull(aliceContrib);

        var bobList = await bob.GetFromJsonAsync<List<SavingsGoalDto>>("/api/savings-goals");
        Assert.NotNull(bobList);
        Assert.Empty(bobList);

        Assert.Equal(
            HttpStatusCode.NotFound,
            (await bob.GetAsync($"/api/savings-goals/{aliceGoal.Id}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bob.PutAsJsonAsync(
                    $"/api/savings-goals/{aliceGoal.Id}",
                    new { name = "Hijacked", targetAmount = 1m }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await bob.DeleteAsync($"/api/savings-goals/{aliceGoal.Id}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bob.PostAsJsonAsync(
                    $"/api/savings-goals/{aliceGoal.Id}/contributions",
                    new
                    {
                        amount = 50m,
                        type = "deposit",
                        contributedOn = "2026-12-02",
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await bob.DeleteAsync(
                    $"/api/savings-goals/{aliceGoal.Id}/contributions/{aliceContrib.Id}"
                )
            ).StatusCode
        );

        // Upsert helper also refuses cross-user goal/occurrence linking
        var (_, aliceOccurrenceId) = await SeedRecurringSavingsAsync(
            aliceUser.Id,
            aliceGoal.Id,
            "Alice Auto"
        );
        await using var dataSource = NpgsqlDataSource.Create(fixture.ConnectionString);
        var repo = new SavingsRepository(dataSource);
        await using (var conn = await dataSource.OpenConnectionAsync())
        await using (var tx = await conn.BeginTransactionAsync())
        {
            var crossUser = await repo.UpsertOccurrenceContributionAsync(
                conn,
                tx,
                bobUser.Id,
                aliceGoal.Id,
                aliceOccurrenceId,
                100m,
                new DateOnly(2026, 12, 10),
                "Sneaky"
            );
            Assert.Null(crossUser);
            await tx.CommitAsync();
        }

        // Alice's goal remains untouched
        var aliceFetched = await alice.GetFromJsonAsync<SavingsGoalDto>(
            $"/api/savings-goals/{aliceGoal.Id}"
        );
        Assert.NotNull(aliceFetched);
        Assert.Equal("Alice Secret Goal", aliceFetched.Name);
        Assert.Equal(200m, aliceFetched.CurrentSaved);
        Assert.Single(aliceFetched.Contributions);
    }

    private async Task<(Guid CommitmentId, Guid OccurrenceId)> SeedRecurringSavingsAsync(
        Guid userId,
        Guid goalId,
        string name
    )
    {
        await using var conn = new NpgsqlConnection(fixture.ConnectionString);
        await conn.OpenAsync();

        await using var commitmentCmd = new NpgsqlCommand(
            """
            INSERT INTO recurring_commitments (
                user_id,
                savings_goal_id,
                name,
                amount,
                commitment_type,
                cadence,
                start_date
            )
            VALUES (
                @UserId,
                @GoalId,
                @Name,
                250.00,
                'savings',
                'monthly',
                DATE '2026-12-01'
            )
            RETURNING id;
            """,
            conn
        );
        commitmentCmd.Parameters.AddWithValue("UserId", userId);
        commitmentCmd.Parameters.AddWithValue("GoalId", goalId);
        commitmentCmd.Parameters.AddWithValue("Name", name);
        var commitmentId = (Guid)(await commitmentCmd.ExecuteScalarAsync())!;

        await using var occCmd = new NpgsqlCommand(
            """
            INSERT INTO recurring_occurrences (
                recurring_commitment_id,
                user_id,
                due_date,
                amount_due,
                status
            )
            VALUES (
                @CommitmentId,
                @UserId,
                DATE '2026-12-15',
                250.00,
                'paid'
            )
            RETURNING id;
            """,
            conn
        );
        occCmd.Parameters.AddWithValue("CommitmentId", commitmentId);
        occCmd.Parameters.AddWithValue("UserId", userId);
        var occurrenceId = (Guid)(await occCmd.ExecuteScalarAsync())!;

        return (commitmentId, occurrenceId);
    }

    private static async Task<UserDto> RegisterAsync(
        HttpClient client,
        string username,
        string password
    )
    {
        var response = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                username,
                password,
                inviteCode = PostgresTestFixture.TestInviteCode,
            }
        );
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var user = await response.Content.ReadFromJsonAsync<UserDto>();
        Assert.NotNull(user);
        return user;
    }

    private static async Task<SavingsGoalDto> CreateGoalAsync(
        HttpClient client,
        string name,
        decimal targetAmount,
        string? targetDate
    )
    {
        var response = await client.PostAsJsonAsync(
            "/api/savings-goals",
            new
            {
                name,
                targetAmount,
                targetDate,
            }
        );
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var goal = await response.Content.ReadFromJsonAsync<SavingsGoalDto>();
        Assert.NotNull(goal);
        return goal;
    }
}
