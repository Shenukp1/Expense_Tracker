// The purpose of this file is to integration test dashboard cash flow, spending analytics, CSV endpoints, and user isolation against PostgreSQL.
using System.Net;
using System.Net.Http.Json;
using backend.Models;
using backend.Services;
using Npgsql;
using Xunit;

namespace backend.Tests;

[Collection("Postgres")]
public sealed class DashboardAndCsvIntegrationTests(PostgresTestFixture fixture) : IAsyncLifetime
{
    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task UnauthenticatedRequests_Return401()
    {
        using var client = fixture.CreateCookieClient();

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/dashboard/cashflow?month=2026-12")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/analytics/spending?from=2026-07&to=2026-12")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/csv/export")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(
                    "/api/csv/preview",
                    new CsvPreviewRequest("Date,Name,Amount,Type,Category,Notes\n")
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/csv/import", new CsvImportRequest([]))).StatusCode
        );
    }

    [Fact]
    public async Task CashflowOverview_ComputesIncomeRecurringArrearsRolloverAndSavings()
    {
        using var client = fixture.CreateCookieClient();
        var user = await RegisterAsync(client, "Alice", "password123");

        await using (var conn = new NpgsqlConnection(fixture.ConnectionString))
        {
            await conn.OpenAsync();

            // Income: biweekly starting 2026-12-04 => Dec 4 & Dec 18 = 2 * 2000 = 4000
            // Plus monthly bonus 500 on 2026-12-01 => total projected income = 4500
            await ExecuteAsync(
                conn,
                """
                INSERT INTO income_streams (user_id, name, amount, cadence, start_date, is_active)
                VALUES
                    (@UserId, 'Paycheck', 2000.00, 'biweekly', '2026-12-04', TRUE),
                    (@UserId, 'Bonus', 500.00, 'monthly', '2026-12-01', TRUE),
                    (@UserId, 'Inactive Side Gig', 999.00, 'monthly', '2026-12-01', FALSE);
                """,
                ("UserId", user.Id)
            );

            // Recurring bill: Rent 1200/month starting 2026-10-01
            // Oct paid (snapshot 1150), Nov unpaid (snapshot 1200 -> arrears), Dec unpaid (1200 bill)
            var rentId = await InsertGuidAsync(
                conn,
                """
                INSERT INTO recurring_commitments (user_id, name, amount, commitment_type, cadence, start_date, is_active)
                VALUES (@UserId, 'Rent', 1200.00, 'bill', 'monthly', '2026-10-01', TRUE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );

            await ExecuteAsync(
                conn,
                """
                INSERT INTO recurring_occurrences (recurring_commitment_id, user_id, due_date, amount_due, status)
                VALUES
                    (@RentId, @UserId, '2026-10-01', 1150.00, 'paid'),
                    (@RentId, @UserId, '2026-11-01', 1200.00, 'unpaid');
                """,
                ("RentId", rentId),
                ("UserId", user.Id)
            );

            // Recurring bill skipped in Dec should not count
            var gymId = await InsertGuidAsync(
                conn,
                """
                INSERT INTO recurring_commitments (user_id, name, amount, commitment_type, cadence, start_date, is_active)
                VALUES (@UserId, 'Gym', 60.00, 'bill', 'monthly', '2026-12-01', TRUE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );
            await ExecuteAsync(
                conn,
                """
                INSERT INTO recurring_occurrences (recurring_commitment_id, user_id, due_date, amount_due, status)
                VALUES (@GymId, @UserId, '2026-12-01', 60.00, 'skipped');
                """,
                ("GymId", gymId),
                ("UserId", user.Id)
            );

            // Savings goal + recurring savings 300/month + contributions (1000 deposit - 200 withdrawal = 800)
            var goalId = await InsertGuidAsync(
                conn,
                """
                INSERT INTO savings_goals (user_id, name, target_amount, is_archived)
                VALUES (@UserId, 'Emergency Fund', 5000.00, FALSE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );
            await ExecuteAsync(
                conn,
                """
                INSERT INTO recurring_commitments (user_id, savings_goal_id, name, amount, commitment_type, cadence, start_date, is_active)
                VALUES (@UserId, @GoalId, 'Emergency Transfer', 300.00, 'savings', 'monthly', '2026-12-01', TRUE);
                """,
                ("UserId", user.Id),
                ("GoalId", goalId)
            );
            await ExecuteAsync(
                conn,
                """
                INSERT INTO savings_contributions (savings_goal_id, user_id, amount, type, contributed_on)
                VALUES
                    (@GoalId, @UserId, 1000.00, 'deposit', '2026-11-15'),
                    (@GoalId, @UserId, 200.00, 'withdrawal', '2026-12-02');
                """,
                ("GoalId", goalId),
                ("UserId", user.Id)
            );

            // Archived goal should not count toward active count/total
            var archivedGoalId = await InsertGuidAsync(
                conn,
                """
                INSERT INTO savings_goals (user_id, name, target_amount, is_archived)
                VALUES (@UserId, 'Old Trip', 1000.00, TRUE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );
            await ExecuteAsync(
                conn,
                """
                INSERT INTO savings_contributions (savings_goal_id, user_id, amount, type, contributed_on)
                VALUES (@GoalId, @UserId, 500.00, 'deposit', '2026-08-01');
                """,
                ("GoalId", archivedGoalId),
                ("UserId", user.Id)
            );

            // Budget trackers with gap month & carry-over:
            // Oct tracker (budget 1000, spent 800 => +200 surplus)
            // Dec tracker carry_over_from_previous = TRUE (budget 1500, rollover +200 => effective 1700;
            // Dec spent 600, deposit 100 => netSpent 500, remaining 1200)
            var trackerOct = await InsertGuidAsync(
                conn,
                """
                INSERT INTO monthly_budget_trackers (user_id, start_year, start_month, end_year, end_month, carry_over_from_previous)
                VALUES (@UserId, 2026, 10, 2026, 10, TRUE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );
            var allocOct = await InsertGuidAsync(
                conn,
                """
                INSERT INTO month_allocations (tracker_id, user_id, year, month, budget_amount)
                VALUES (@TrackerId, @UserId, 2026, 10, 1000.00)
                RETURNING id;
                """,
                ("TrackerId", trackerOct),
                ("UserId", user.Id)
            );
            await ExecuteAsync(
                conn,
                """
                INSERT INTO transactions (user_id, month_allocation_id, name, amount, type, occurred_on)
                VALUES (@UserId, @AllocId, 'Oct Groceries', 800.00, 'expense', '2026-10-12');
                """,
                ("UserId", user.Id),
                ("AllocId", allocOct)
            );

            var trackerDec = await InsertGuidAsync(
                conn,
                """
                INSERT INTO monthly_budget_trackers (user_id, start_year, start_month, end_year, end_month, carry_over_from_previous)
                VALUES (@UserId, 2026, 12, 2026, 12, TRUE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );
            var allocDec = await InsertGuidAsync(
                conn,
                """
                INSERT INTO month_allocations (tracker_id, user_id, year, month, budget_amount)
                VALUES (@TrackerId, @UserId, 2026, 12, 1500.00)
                RETURNING id;
                """,
                ("TrackerId", trackerDec),
                ("UserId", user.Id)
            );
            await ExecuteAsync(
                conn,
                """
                INSERT INTO transactions (user_id, month_allocation_id, name, amount, type, occurred_on)
                VALUES
                    (@UserId, @AllocId, 'Dec Market', 600.00, 'expense', '2026-12-03'),
                    (@UserId, @AllocId, 'Cashback', 100.00, 'deposit', '2026-12-10');
                """,
                ("UserId", user.Id),
                ("AllocId", allocDec)
            );
        }

        var response = await client.GetAsync("/api/dashboard/cashflow?month=2026-12");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var data = await response.Content.ReadFromJsonAsync<CashflowOverviewResponse>();
        Assert.NotNull(data);
        Assert.Equal("2026-12", data.Month);
        Assert.Equal(4500.00m, data.ProjectedIncome);
        Assert.Equal(1200.00m, data.RecurringBillsTotal);
        Assert.Equal(1200.00m, data.RecurringArrearsTotal);
        Assert.Equal(300.00m, data.RecurringSavingsTotal);
        Assert.Equal(3000.00m, data.FreelySpendable);
        Assert.True(data.HasBudgetTracker);
        Assert.Equal(1500.00m, data.BudgetBase);
        Assert.Equal(200.00m, data.RolloverIn);
        Assert.Equal(1700.00m, data.EffectiveBudget);
        Assert.Equal(600.00m, data.ActualExpenses);
        Assert.Equal(100.00m, data.ActualDeposits);
        Assert.Equal(1200.00m, data.RemainingBudget);
        Assert.Equal(800.00m, data.TotalSaved);
        Assert.Equal(1, data.SavingsGoalsCount);

        // Missing tracker month returns HasBudgetTracker = false
        var emptyMonth = await client.GetFromJsonAsync<CashflowOverviewResponse>(
            "/api/dashboard/cashflow?month=2027-02"
        );
        Assert.NotNull(emptyMonth);
        Assert.False(emptyMonth.HasBudgetTracker);
        Assert.Equal(0m, emptyMonth.EffectiveBudget);
    }

    [Fact]
    public async Task AnalyticsSpending_ReturnsMonthlyTrendAndCategoryBreakdown()
    {
        using var client = fixture.CreateCookieClient();
        var user = await RegisterAsync(client, "Alice", "password123");

        await using (var conn = new NpgsqlConnection(fixture.ConnectionString))
        {
            await conn.OpenAsync();
            var trackerId = await InsertGuidAsync(
                conn,
                """
                INSERT INTO monthly_budget_trackers (user_id, start_year, start_month, end_year, end_month, carry_over_from_previous)
                VALUES (@UserId, 2026, 10, 2026, 12, TRUE)
                RETURNING id;
                """,
                ("UserId", user.Id)
            );
            var octId = await InsertGuidAsync(
                conn,
                "INSERT INTO month_allocations (tracker_id, user_id, year, month, budget_amount) VALUES (@T, @U, 2026, 10, 1000) RETURNING id;",
                ("T", trackerId),
                ("U", user.Id)
            );
            var decId = await InsertGuidAsync(
                conn,
                "INSERT INTO month_allocations (tracker_id, user_id, year, month, budget_amount) VALUES (@T, @U, 2026, 12, 1000) RETURNING id;",
                ("T", trackerId),
                ("U", user.Id)
            );
            var groceriesId = await fixture.QueryScalarAsync<Guid>(
                "SELECT id FROM categories WHERE user_id = @UserId AND name = 'Groceries';",
                ("UserId", user.Id)
            );

            await ExecuteAsync(
                conn,
                """
                INSERT INTO transactions (user_id, month_allocation_id, category_id, name, amount, type, occurred_on)
                VALUES
                    (@U, @Oct, @G, 'Supermarket', 400.00, 'expense', '2026-10-10'),
                    (@U, @Dec, @G, 'Market', 250.00, 'expense', '2026-12-05'),
                    (@U, @Dec, NULL, 'Misc', 50.00, 'expense', '2026-12-06'),
                    (@U, @Dec, NULL, 'Refund', 100.00, 'deposit', '2026-12-08');
                """,
                ("U", user.Id),
                ("Oct", octId),
                ("Dec", decId),
                ("G", groceriesId)
            );
        }

        var analytics = await client.GetFromJsonAsync<SpendingAnalyticsResponse>(
            "/api/analytics/spending?from=2026-10&to=2026-12"
        );
        Assert.NotNull(analytics);
        Assert.Equal(3, analytics.MonthlyTrend.Count);
        Assert.Equal(1000m, analytics.MonthlyTrend[0].EffectiveBudget);
        Assert.Equal(400m, analytics.MonthlyTrend[0].NetSpent);
        Assert.Equal(0m, analytics.MonthlyTrend[1].EffectiveBudget);
        Assert.Equal(1600m, analytics.MonthlyTrend[2].EffectiveBudget);
        Assert.Equal(200m, analytics.MonthlyTrend[2].NetSpent);

        Assert.Equal(2, analytics.CategoryBreakdown.Count);
        Assert.Equal("Groceries", analytics.CategoryBreakdown[0].CategoryName);
        Assert.Equal(650.00m, analytics.CategoryBreakdown[0].TotalSpent);
        Assert.Equal(2, analytics.CategoryBreakdown[0].Count);
        Assert.Equal("Uncategorized", analytics.CategoryBreakdown[1].CategoryName);
        Assert.Equal(50.00m, analytics.CategoryBreakdown[1].TotalSpent);
        Assert.Equal(1, analytics.CategoryBreakdown[1].Count);
    }

    [Fact]
    public async Task CsvPreviewImportAndExport_WorkTransactionallyAndIsolateUsers()
    {
        using var aliceClient = fixture.CreateCookieClient();
        var alice = await RegisterAsync(aliceClient, "Alice", "password123");

        using var bobClient = fixture.CreateCookieClient();
        await RegisterAsync(bobClient, "Bob", "password123");

        await using (var conn = new NpgsqlConnection(fixture.ConnectionString))
        {
            await conn.OpenAsync();
            var trackerId = await InsertGuidAsync(
                conn,
                """
                INSERT INTO monthly_budget_trackers (user_id, start_year, start_month, end_year, end_month, carry_over_from_previous)
                VALUES (@UserId, 2026, 12, 2026, 12, TRUE)
                RETURNING id;
                """,
                ("UserId", alice.Id)
            );
            await ExecuteAsync(
                conn,
                "INSERT INTO month_allocations (tracker_id, user_id, year, month, budget_amount) VALUES (@T, @U, 2026, 12, 2000);",
                ("T", trackerId),
                ("U", alice.Id)
            );
        }

        var csv =
            "Date,Name,Amount,Type,Category,Notes\n"
            + "2026-12-03,Corner Store,45.50,expense,groceries,Weekly run\n"
            + "2026-12-04,Pet Vet,120.00,expense,Pets,Annual checkup\n"
            + "2026-09-01,Old Lunch,18.00,expense,Dining,No tracker\n"
            + "bad-date,Broken,10.00,expense,,\n";

        var previewResponse = await aliceClient.PostAsJsonAsync(
            "/api/csv/preview",
            new CsvPreviewRequest(csv)
        );
        Assert.Equal(HttpStatusCode.OK, previewResponse.StatusCode);

        var preview = await previewResponse.Content.ReadFromJsonAsync<CsvPreviewResponse>();
        Assert.NotNull(preview);
        Assert.True(preview.IsAppFormat);
        Assert.Equal(2, preview.ReadyRows.Count);
        Assert.Single(preview.SkippedRows);
        Assert.Equal("No budget tracker covers 2026-09", preview.SkippedRows[0].Reason);
        Assert.Single(preview.ErrorRows);

        var importResponse = await aliceClient.PostAsJsonAsync(
            "/api/csv/import",
            new CsvImportRequest(Rows: preview.ReadyRows)
        );
        Assert.Equal(HttpStatusCode.OK, importResponse.StatusCode);
        var imported = await importResponse.Content.ReadFromJsonAsync<CsvImportResponse>();
        Assert.NotNull(imported);
        Assert.Equal(2, imported.ImportedCount);
        Assert.Equal(0, imported.SkippedCount);

        // 'groceries' matched existing 'Groceries' case-insensitively; 'Pets' was created
        var aliceCategories = await aliceClient.GetFromJsonAsync<List<CategoryDto>>(
            "/api/categories"
        );
        Assert.NotNull(aliceCategories);
        Assert.Single(
            aliceCategories,
            c => string.Equals(c.Name, "Groceries", StringComparison.OrdinalIgnoreCase)
        );
        Assert.Contains(aliceCategories, c => c.Name == "Pets");

        // Export returns Alice's transactions
        var exportResponse = await aliceClient.GetAsync("/api/csv/export?from=2026-12&to=2026-12");
        Assert.Equal(HttpStatusCode.OK, exportResponse.StatusCode);
        Assert.Equal("text/csv", exportResponse.Content.Headers.ContentType?.MediaType);
        var exportedCsv = await exportResponse.Content.ReadAsStringAsync();
        var exportedRecords = CsvService.ParseRecords(exportedCsv);
        Assert.Equal(3, exportedRecords.Count);
        Assert.Equal("Corner Store", exportedRecords[1].Fields[1]);
        Assert.Equal("Groceries", exportedRecords[1].Fields[4]);
        Assert.Equal("Pet Vet", exportedRecords[2].Fields[1]);
        Assert.Equal("Pets", exportedRecords[2].Fields[4]);

        // Bob is strictly isolated: sees zero dashboard data, zero exported rows, and skips Alice's month
        var bobCashflow = await bobClient.GetFromJsonAsync<CashflowOverviewResponse>(
            "/api/dashboard/cashflow?month=2026-12"
        );
        Assert.NotNull(bobCashflow);
        Assert.False(bobCashflow.HasBudgetTracker);
        Assert.Equal(0m, bobCashflow.ProjectedIncome);

        var bobExport = await bobClient.GetStringAsync("/api/csv/export");
        Assert.Single(CsvService.ParseRecords(bobExport));

        var bobPreview = await (
            await bobClient.PostAsJsonAsync("/api/csv/preview", new CsvPreviewRequest(csv))
        ).Content.ReadFromJsonAsync<CsvPreviewResponse>();
        Assert.NotNull(bobPreview);
        Assert.Empty(bobPreview.ReadyRows);
        Assert.Equal(3, bobPreview.SkippedRows.Count);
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
        return (await response.Content.ReadFromJsonAsync<UserDto>())!;
    }

    private static async Task ExecuteAsync(
        NpgsqlConnection conn,
        string sql,
        params (string Name, object Value)[] args
    )
    {
        await using var cmd = new NpgsqlCommand(sql, conn);
        foreach (var (name, value) in args)
        {
            cmd.Parameters.AddWithValue(name, value);
        }
        await cmd.ExecuteNonQueryAsync();
    }

    private static async Task<Guid> InsertGuidAsync(
        NpgsqlConnection conn,
        string sql,
        params (string Name, object Value)[] args
    )
    {
        await using var cmd = new NpgsqlCommand(sql, conn);
        foreach (var (name, value) in args)
        {
            cmd.Parameters.AddWithValue(name, value);
        }
        return (Guid)(await cmd.ExecuteScalarAsync())!;
    }
}
