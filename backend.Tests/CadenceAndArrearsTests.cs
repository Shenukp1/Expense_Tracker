// The purpose of this file is to unit test cadence date clamping, monthly income
// projections, month-key parsing, and dynamic arrears calculation.

using backend.Models;
using backend.Services;
using Xunit;

namespace backend.Tests;

public sealed class CadenceAndArrearsTests
{
    [Fact]
    public void Weekly_GeneratesExpectedDatesAndRespectsEndDate()
    {
        var dates = CadenceCalculator.GetDueDates(
            "weekly",
            new DateOnly(2026, 1, 2),
            new DateOnly(2026, 1, 23),
            new DateOnly(2026, 1, 1),
            new DateOnly(2026, 1, 31)
        );

        Assert.Equal(
            [
                new DateOnly(2026, 1, 2),
                new DateOnly(2026, 1, 9),
                new DateOnly(2026, 1, 16),
                new DateOnly(2026, 1, 23),
            ],
            dates
        );
    }

    [Fact]
    public void Biweekly_JumpsCorrectlyIntoLaterRange()
    {
        var dates = CadenceCalculator.GetDueDates(
            "biweekly",
            new DateOnly(2026, 1, 2),
            null,
            new DateOnly(2026, 3, 1),
            new DateOnly(2026, 3, 31)
        );

        Assert.Equal([new DateOnly(2026, 3, 13), new DateOnly(2026, 3, 27)], dates);
    }

    [Fact]
    public void Monthly_ClampsJan31WithoutDrifting()
    {
        var nonLeapDates = CadenceCalculator.GetDueDates(
            "monthly",
            new DateOnly(2026, 1, 31),
            null,
            new DateOnly(2026, 1, 1),
            new DateOnly(2026, 4, 30)
        );

        Assert.Equal(
            [
                new DateOnly(2026, 1, 31),
                new DateOnly(2026, 2, 28),
                new DateOnly(2026, 3, 31),
                new DateOnly(2026, 4, 30),
            ],
            nonLeapDates
        );

        var leapDates = CadenceCalculator.GetDueDates(
            "monthly",
            new DateOnly(2024, 1, 31),
            null,
            new DateOnly(2024, 1, 1),
            new DateOnly(2024, 3, 31)
        );

        Assert.Equal(
            [new DateOnly(2024, 1, 31), new DateOnly(2024, 2, 29), new DateOnly(2024, 3, 31)],
            leapDates
        );
    }

    [Fact]
    public void Annual_ClampsFeb29OnNonLeapYears()
    {
        var dates = CadenceCalculator.GetDueDates(
            "annual",
            new DateOnly(2024, 2, 29),
            null,
            new DateOnly(2024, 1, 1),
            new DateOnly(2028, 12, 31)
        );

        Assert.Equal(
            [
                new DateOnly(2024, 2, 29),
                new DateOnly(2025, 2, 28),
                new DateOnly(2026, 2, 28),
                new DateOnly(2027, 2, 28),
                new DateOnly(2028, 2, 29),
            ],
            dates
        );
    }

    [Fact]
    public void OneTime_OnlyReturnsStartDateWhenInsideBounds()
    {
        var inside = CadenceCalculator.GetDueDates(
            "one_time",
            new DateOnly(2026, 5, 15),
            null,
            new DateOnly(2026, 5, 1),
            new DateOnly(2026, 5, 31)
        );
        Assert.Equal([new DateOnly(2026, 5, 15)], inside);

        var outside = CadenceCalculator.GetDueDates(
            "one_time",
            new DateOnly(2026, 5, 15),
            null,
            new DateOnly(2026, 6, 1),
            new DateOnly(2026, 6, 30)
        );
        Assert.Empty(outside);

        var excludedByEndDate = CadenceCalculator.GetDueDates(
            "one_time",
            new DateOnly(2026, 5, 15),
            new DateOnly(2026, 5, 10),
            new DateOnly(2026, 5, 1),
            new DateOnly(2026, 5, 31)
        );
        Assert.Empty(excludedByEndDate);
    }

    [Fact]
    public void ProjectMonthlyAmount_CalculatesCountsAndInactiveZero()
    {
        // May 2026 has 5 Fridays (1, 8, 15, 22, 29).
        var fiveWeeks = CadenceCalculator.ProjectMonthlyAmount(
            "weekly",
            500m,
            new DateOnly(2026, 1, 2),
            null,
            2026,
            5
        );
        Assert.Equal(2500m, fiveWeeks);

        // April 2026 has 4 Fridays (3, 10, 17, 24).
        var fourWeeks = CadenceCalculator.ProjectMonthlyAmount(
            "weekly",
            500m,
            new DateOnly(2026, 1, 2),
            null,
            2026,
            4
        );
        Assert.Equal(2000m, fourWeeks);

        var inactive = CadenceCalculator.ProjectMonthlyAmount(
            "monthly",
            3000m,
            new DateOnly(2026, 1, 1),
            null,
            2026,
            5,
            isActive: false
        );
        Assert.Equal(0m, inactive);

        var annualOffMonth = CadenceCalculator.ProjectMonthlyAmount(
            "annual",
            1200m,
            new DateOnly(2026, 3, 10),
            null,
            2026,
            5
        );
        Assert.Equal(0m, annualOffMonth);

        var annualOnMonth = CadenceCalculator.ProjectMonthlyAmount(
            "annual",
            1200m,
            new DateOnly(2026, 3, 10),
            null,
            2027,
            3
        );
        Assert.Equal(1200m, annualOnMonth);
    }

    [Theory]
    [InlineData("2026-01", true, 2026, 1)]
    [InlineData("2026-12", true, 2026, 12)]
    [InlineData("2026-00", false, 0, 0)]
    [InlineData("2026-13", false, 0, 0)]
    [InlineData("26-01", false, 0, 0)]
    [InlineData("", false, 0, 0)]
    [InlineData(null, false, 0, 0)]
    public void TryParseMonthKey_ValidatesStrictYearMonthFormat(
        string? input,
        bool expectedValid,
        int expectedYear,
        int expectedMonth
    )
    {
        var valid = CadenceCalculator.TryParseMonthKey(input, out var year, out var month);
        Assert.Equal(expectedValid, valid);
        if (expectedValid)
        {
            Assert.Equal(expectedYear, year);
            Assert.Equal(expectedMonth, month);
        }
    }

    [Fact]
    public void ArrearsCalculator_ComputesMultiplierSnapshotSumAndRetroactiveRecalculation()
    {
        var commitmentId = Guid.NewGuid();
        var oct = new RecurringOccurrenceDto(
            Guid.NewGuid(),
            commitmentId,
            new DateOnly(2026, 10, 15),
            100m,
            "unpaid",
            null,
            null
        );
        var nov = new RecurringOccurrenceDto(
            Guid.NewGuid(),
            commitmentId,
            new DateOnly(2026, 11, 15),
            100m,
            "unpaid",
            null,
            null
        );
        var dec = new RecurringOccurrenceDto(
            Guid.NewGuid(),
            commitmentId,
            new DateOnly(2026, 12, 15),
            125m,
            "unpaid",
            null,
            null
        );
        var janFuture = new RecurringOccurrenceDto(
            Guid.NewGuid(),
            commitmentId,
            new DateOnly(2027, 1, 15),
            125m,
            "unpaid",
            null,
            null
        );

        var octView = ArrearsCalculator.Calculate([oct, nov, dec, janFuture], 2026, 10);
        Assert.Equal(1, octView.UnpaidCount);
        Assert.Equal(1, octView.UnpaidMultiplier);
        Assert.Equal(100m, octView.CumulativeAmountDue);
        Assert.Equal(0m, octView.CarriedArrearsAmount);

        var novView = ArrearsCalculator.Calculate([oct, nov, dec, janFuture], 2026, 11);
        Assert.Equal(2, novView.UnpaidCount);
        Assert.Equal(2, novView.UnpaidMultiplier);
        Assert.Equal(200m, novView.CumulativeAmountDue);
        Assert.Equal(100m, novView.CarriedArrearsAmount);

        var decView = ArrearsCalculator.Calculate([oct, nov, dec, janFuture], 2026, 12);
        Assert.Equal(3, decView.UnpaidCount);
        Assert.Equal(3, decView.UnpaidMultiplier);
        Assert.Equal(325m, decView.CumulativeAmountDue);
        Assert.Equal(200m, decView.CarriedArrearsAmount);
        Assert.Equal(125m, decView.DueThisMonthAmount);
        Assert.Equal(0m, decView.PaidThisMonthAmount);
        Assert.Equal(2, decView.PriorUnpaidOccurrences.Count);

        // Retroactively mark October paid and November skipped -> December becomes 1x ($125).
        var afterPaidOct = ArrearsCalculator.Calculate(
            [oct with { Status = "paid" }, nov, dec, janFuture],
            2026,
            12
        );
        Assert.Equal(2, afterPaidOct.UnpaidCount);
        Assert.Equal(225m, afterPaidOct.CumulativeAmountDue);
        Assert.Equal(100m, afterPaidOct.CarriedArrearsAmount);

        var afterSkipNov = ArrearsCalculator.Calculate(
            [oct with { Status = "paid" }, nov with { Status = "skipped" }, dec, janFuture],
            2026,
            12
        );
        Assert.Equal(1, afterSkipNov.UnpaidCount);
        Assert.Equal(125m, afterSkipNov.CumulativeAmountDue);
        Assert.Equal(0m, afterSkipNov.CarriedArrearsAmount);
        Assert.Empty(afterSkipNov.PriorUnpaidOccurrences);

        // Mark December paid -> multiplier drops to 0.
        var allSettled = ArrearsCalculator.Calculate(
            [
                oct with
                {
                    Status = "paid",
                },
                nov with
                {
                    Status = "skipped",
                },
                dec with
                {
                    Status = "paid",
                },
            ],
            2026,
            12
        );
        Assert.Equal(0, allSettled.UnpaidCount);
        Assert.Equal(0, allSettled.UnpaidMultiplier);
        Assert.Equal(0m, allSettled.CumulativeAmountDue);
        Assert.Equal(125m, allSettled.PaidThisMonthAmount);
    }
}
