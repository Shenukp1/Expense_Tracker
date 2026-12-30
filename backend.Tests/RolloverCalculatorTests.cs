// The purpose of this file is to unit test dynamic signed rollover calculations,
// gap-month carry-over behavior, and zero-indexed month DTO output.

using backend.Models;
using backend.Services;
using Xunit;

namespace backend.Tests;

public sealed class RolloverCalculatorTests
{
    [Fact]
    public void ComputesSurplusRolloverWithinSameTrackerAndExposesZeroIndexedMonth()
    {
        var trackerId = Guid.NewGuid();
        var janId = Guid.NewGuid();
        var febId = Guid.NewGuid();
        var marId = Guid.NewGuid();

        var trackers = new List<TrackerRow>
        {
            new()
            {
                Id = trackerId,
                StartYear = 2026,
                StartMonth = 1,
                EndYear = 2026,
                EndMonth = 3,
                CarryOverFromPrevious = true,
            },
        };
        var allocations = new List<MonthAllocationRow>
        {
            new()
            {
                Id = marId,
                TrackerId = trackerId,
                Year = 2026,
                Month = 3,
                BudgetAmount = 1000m,
            },
            new()
            {
                Id = janId,
                TrackerId = trackerId,
                Year = 2026,
                Month = 1,
                BudgetAmount = 1000m,
            },
            new()
            {
                Id = febId,
                TrackerId = trackerId,
                Year = 2026,
                Month = 2,
                BudgetAmount = 1000m,
            },
        };
        var transactions = new List<TransactionRow>
        {
            Tx(janId, 2026, 1, "Groceries", 750m, "expense"),
            Tx(janId, 2026, 1, "Cashback", 50m, "deposit"),
            Tx(febId, 2026, 2, "Rent", 900m, "expense"),
        };

        var result = RolloverCalculator.ComputeTrackers(trackers, allocations, transactions);
        var tracker = Assert.Single(result);

        Assert.Equal("2026-01", tracker.StartMonthKey);
        Assert.Equal("2026-03", tracker.EndMonthKey);
        Assert.Equal(3, tracker.Months.Count);

        var jan = tracker.Months[0];
        Assert.Equal("2026-01", jan.MonthKey);
        Assert.Equal(0, jan.Month);
        Assert.Equal(0m, jan.RolloverIn);
        Assert.Equal(1000m, jan.EffectiveBudget);
        Assert.Equal(750m, jan.TotalExpenses);
        Assert.Equal(50m, jan.TotalDeposits);
        Assert.Equal(300m, jan.EndingBalance);

        var feb = tracker.Months[1];
        Assert.Equal("2026-02", feb.MonthKey);
        Assert.Equal(1, feb.Month);
        Assert.Equal(300m, feb.RolloverIn);
        Assert.Equal(1300m, feb.EffectiveBudget);
        Assert.Equal(400m, feb.EndingBalance);

        var mar = tracker.Months[2];
        Assert.Equal("2026-03", mar.MonthKey);
        Assert.Equal(2, mar.Month);
        Assert.Equal(400m, mar.RolloverIn);
        Assert.Equal(1400m, mar.EffectiveBudget);
        Assert.Equal(1400m, mar.EndingBalance);
    }

    [Fact]
    public void ComputesDeficitRolloverCarryingNegativeBalanceForward()
    {
        var trackerId = Guid.NewGuid();
        var janId = Guid.NewGuid();
        var febId = Guid.NewGuid();

        var trackers = new List<TrackerRow>
        {
            new()
            {
                Id = trackerId,
                StartYear = 2026,
                StartMonth = 1,
                EndYear = 2026,
                EndMonth = 2,
                CarryOverFromPrevious = true,
            },
        };
        var allocations = new List<MonthAllocationRow>
        {
            new()
            {
                Id = janId,
                TrackerId = trackerId,
                Year = 2026,
                Month = 1,
                BudgetAmount = 500m,
            },
            new()
            {
                Id = febId,
                TrackerId = trackerId,
                Year = 2026,
                Month = 2,
                BudgetAmount = 600m,
            },
        };
        var transactions = new List<TransactionRow>
        {
            Tx(janId, 2026, 1, "Car Repair", 725.50m, "expense"),
        };

        var tracker = Assert.Single(
            RolloverCalculator.ComputeTrackers(trackers, allocations, transactions)
        );

        Assert.Equal(-225.50m, tracker.Months[0].EndingBalance);
        Assert.Equal(-225.50m, tracker.Months[1].RolloverIn);
        Assert.Equal(374.50m, tracker.Months[1].EffectiveBudget);
        Assert.Equal(374.50m, tracker.Months[1].EndingBalance);
    }

    [Fact]
    public void CarryOverTrueInheritsAcrossGapMonthsAndCarryOverFalseResetsToZero()
    {
        var t1 = Guid.NewGuid();
        var t2 = Guid.NewGuid();
        var t3 = Guid.NewGuid();
        var jan = Guid.NewGuid();
        var apr = Guid.NewGuid();
        var may = Guid.NewGuid();
        var jul = Guid.NewGuid();
        var aug = Guid.NewGuid();

        var trackers = new List<TrackerRow>
        {
            new()
            {
                Id = t1,
                StartYear = 2026,
                StartMonth = 1,
                EndYear = 2026,
                EndMonth = 1,
                CarryOverFromPrevious = true,
            },
            // Gap months: Feb & Mar have no tracker
            new()
            {
                Id = t2,
                StartYear = 2026,
                StartMonth = 4,
                EndYear = 2026,
                EndMonth = 5,
                CarryOverFromPrevious = true,
            },
            // Gap month: Jun has no tracker; carry over disabled
            new()
            {
                Id = t3,
                StartYear = 2026,
                StartMonth = 7,
                EndYear = 2026,
                EndMonth = 8,
                CarryOverFromPrevious = false,
            },
        };
        var allocations = new List<MonthAllocationRow>
        {
            new()
            {
                Id = jan,
                TrackerId = t1,
                Year = 2026,
                Month = 1,
                BudgetAmount = 1000m,
            },
            new()
            {
                Id = apr,
                TrackerId = t2,
                Year = 2026,
                Month = 4,
                BudgetAmount = 800m,
            },
            new()
            {
                Id = may,
                TrackerId = t2,
                Year = 2026,
                Month = 5,
                BudgetAmount = 800m,
            },
            new()
            {
                Id = jul,
                TrackerId = t3,
                Year = 2026,
                Month = 7,
                BudgetAmount = 900m,
            },
            new()
            {
                Id = aug,
                TrackerId = t3,
                Year = 2026,
                Month = 8,
                BudgetAmount = 900m,
            },
        };
        var transactions = new List<TransactionRow>
        {
            Tx(jan, 2026, 1, "Rent", 850m, "expense"), // ending +150
            Tx(apr, 2026, 4, "Groceries", 1000m, "expense"), // effective 950 -> ending -50
            Tx(jul, 2026, 7, "Bills", 700m, "expense"), // carry over disabled -> rollover 0 -> ending +200
        };

        var result = RolloverCalculator.ComputeTrackers(trackers, allocations, transactions);
        Assert.Equal(3, result.Count);

        Assert.Equal(150m, result[0].Months[0].EndingBalance);

        // Tracker 2 inherits across Feb/Mar gap
        Assert.Equal(150m, result[1].Months[0].RolloverIn);
        Assert.Equal(950m, result[1].Months[0].EffectiveBudget);
        Assert.Equal(-50m, result[1].Months[0].EndingBalance);
        // Second month inside tracker 2 still inherits from first month
        Assert.Equal(-50m, result[1].Months[1].RolloverIn);
        Assert.Equal(750m, result[1].Months[1].EffectiveBudget);

        // Tracker 3 resets at first month, then carries normally within itself
        Assert.Equal(0m, result[2].Months[0].RolloverIn);
        Assert.Equal(900m, result[2].Months[0].EffectiveBudget);
        Assert.Equal(200m, result[2].Months[0].EndingBalance);
        Assert.Equal(200m, result[2].Months[1].RolloverIn);
        Assert.Equal(1100m, result[2].Months[1].EffectiveBudget);
    }

    [Fact]
    public void EditingEarlierMonthRecalculatesAllSubsequentMonths()
    {
        var t1 = Guid.NewGuid();
        var t2 = Guid.NewGuid();
        var jan = Guid.NewGuid();
        var feb = Guid.NewGuid();

        var trackers = new List<TrackerRow>
        {
            new()
            {
                Id = t1,
                StartYear = 2026,
                StartMonth = 1,
                EndYear = 2026,
                EndMonth = 1,
                CarryOverFromPrevious = true,
            },
            new()
            {
                Id = t2,
                StartYear = 2026,
                StartMonth = 2,
                EndYear = 2026,
                EndMonth = 2,
                CarryOverFromPrevious = true,
            },
        };
        var initialAllocations = new List<MonthAllocationRow>
        {
            new()
            {
                Id = jan,
                TrackerId = t1,
                Year = 2026,
                Month = 1,
                BudgetAmount = 1000m,
            },
            new()
            {
                Id = feb,
                TrackerId = t2,
                Year = 2026,
                Month = 2,
                BudgetAmount = 1000m,
            },
        };
        var transactions = new List<TransactionRow> { Tx(jan, 2026, 1, "Rent", 900m, "expense") };

        var before = RolloverCalculator.ComputeTrackers(trackers, initialAllocations, transactions);
        Assert.Equal(100m, before[1].Months[0].RolloverIn);
        Assert.Equal(1100m, before[1].Months[0].EffectiveBudget);

        // Lower Jan budget from 1000 to 600 (now a -300 deficit)
        var editedAllocations = new List<MonthAllocationRow>
        {
            new()
            {
                Id = jan,
                TrackerId = t1,
                Year = 2026,
                Month = 1,
                BudgetAmount = 600m,
            },
            new()
            {
                Id = feb,
                TrackerId = t2,
                Year = 2026,
                Month = 2,
                BudgetAmount = 1000m,
            },
        };

        var after = RolloverCalculator.ComputeTrackers(trackers, editedAllocations, transactions);
        Assert.Equal(-300m, after[0].Months[0].EndingBalance);
        Assert.Equal(-300m, after[1].Months[0].RolloverIn);
        Assert.Equal(700m, after[1].Months[0].EffectiveBudget);
        Assert.Equal(700m, after[1].Months[0].EndingBalance);
    }

    private static TransactionRow Tx(
        Guid allocationId,
        short year,
        short month,
        string name,
        decimal amount,
        string type
    ) =>
        new()
        {
            Id = Guid.NewGuid(),
            MonthAllocationId = allocationId,
            Year = year,
            Month = month,
            Name = name,
            Amount = amount,
            Type = type,
            OccurredOn = $"{year:D4}-{month:D2}-10",
        };
}
