// The purpose of this file is to provide date-range, recurrence, and signed rollover helpers for the dashboard and analytics endpoints.
using System.Globalization;

namespace backend.Services;

// IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
// Named DashboardYearMonth to avoid clashing with backend.Models.YearMonth from the budgets feature.
public readonly record struct DashboardYearMonth(int Year, int Month)
    : IComparable<DashboardYearMonth>
{
    public int TotalMonths => Year * 12 + (Month - 1);

    public DateOnly FirstDay => new(Year, Month, 1);

    public DateOnly LastDay => new(Year, Month, DateTime.DaysInMonth(Year, Month));

    public DashboardYearMonth AddMonths(int months)
    {
        var total = TotalMonths + months;
        var year = total / 12;
        var month = (total % 12) + 1;
        return new DashboardYearMonth(year, month);
    }

    public int CompareTo(DashboardYearMonth other) => TotalMonths.CompareTo(other.TotalMonths);

    public override string ToString() => $"{Year:D4}-{Month:D2}";
}

public sealed record AllocationRolloverInput(
    Guid TrackerId,
    int Year,
    int Month,
    bool CarryOverFromPrevious,
    decimal BudgetAmount,
    decimal Expenses,
    decimal Deposits
);

public sealed record AllocationRolloverResult(
    int Year,
    int Month,
    decimal BudgetAmount,
    decimal RolloverIn,
    decimal EffectiveBudget,
    decimal Expenses,
    decimal Deposits,
    decimal RemainingBudget
);

public static class DashboardMath
{
    public static DashboardYearMonth CurrentUtcYearMonth()
    {
        var now = DateTimeOffset.UtcNow;
        return new DashboardYearMonth(now.Year, now.Month);
    }

    public static bool TryParseYearMonth(string? value, out DashboardYearMonth result)
    {
        result = default;
        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        var trimmed = value.Trim();
        if (
            trimmed.Length != 7
            || trimmed[4] != '-'
            || !int.TryParse(
                trimmed.AsSpan(0, 4),
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out var year
            )
            || !int.TryParse(
                trimmed.AsSpan(5, 2),
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out var month
            )
        )
        {
            return false;
        }

        if (year is < 1900 or > 2200 || month is < 1 or > 12)
        {
            return false;
        }

        result = new DashboardYearMonth(year, month);
        return true;
    }

    public static List<DashboardYearMonth> EnumerateMonths(
        DashboardYearMonth from,
        DashboardYearMonth to
    )
    {
        var months = new List<DashboardYearMonth>();
        for (var cursor = from; cursor.CompareTo(to) <= 0; cursor = cursor.AddMonths(1))
        {
            months.Add(cursor);
        }

        return months;
    }

    public static IReadOnlyList<DateOnly> EnumerateDueDates(
        string cadence,
        DateOnly startDate,
        DateOnly? endDate,
        DateOnly rangeStart,
        DateOnly rangeEnd
    )
    {
        var effectiveEnd = endDate.HasValue && endDate.Value < rangeEnd ? endDate.Value : rangeEnd;
        if (effectiveEnd < startDate || effectiveEnd < rangeStart)
        {
            return [];
        }

        var dates = new List<DateOnly>();
        switch (cadence)
        {
            case "one_time":
                if (startDate >= rangeStart && startDate <= effectiveEnd)
                {
                    dates.Add(startDate);
                }
                break;

            case "weekly":
            case "biweekly":
            {
                var stepDays = cadence == "weekly" ? 7 : 14;
                var current = startDate;
                if (current < rangeStart)
                {
                    var diff = rangeStart.DayNumber - current.DayNumber;
                    var jumps = diff / stepDays;
                    current = current.AddDays(jumps * stepDays);
                    if (current < rangeStart)
                    {
                        current = current.AddDays(stepDays);
                    }
                }

                while (current <= effectiveEnd)
                {
                    dates.Add(current);
                    current = current.AddDays(stepDays);
                }
                break;
            }

            case "monthly":
            {
                var index = 0;
                while (true)
                {
                    var current = startDate.AddMonths(index);
                    if (current > effectiveEnd)
                    {
                        break;
                    }

                    if (current >= rangeStart)
                    {
                        dates.Add(current);
                    }

                    index++;
                }
                break;
            }

            case "annual":
            {
                var index = 0;
                while (true)
                {
                    var current = startDate.AddYears(index);
                    if (current > effectiveEnd)
                    {
                        break;
                    }

                    if (current >= rangeStart)
                    {
                        dates.Add(current);
                    }

                    index++;
                }
                break;
            }
        }

        return dates;
    }

    public static Dictionary<DashboardYearMonth, AllocationRolloverResult> ComputeRolloverMap(
        IEnumerable<AllocationRolloverInput> allocations
    )
    {
        var ordered = allocations.OrderBy(a => a.Year).ThenBy(a => a.Month).ToList();

        var results = new Dictionary<DashboardYearMonth, AllocationRolloverResult>(ordered.Count);
        Guid? previousTrackerId = null;
        var runningRollover = 0m;

        foreach (var allocation in ordered)
        {
            // Only the first month of a new tracker checks carry_over_from_previous; months inside the same tracker always roll forward.
            var isNewTracker = previousTrackerId != allocation.TrackerId;
            var rolloverIn =
                isNewTracker && !allocation.CarryOverFromPrevious ? 0m : runningRollover;

            var effectiveBudget = allocation.BudgetAmount + rolloverIn;
            var netSpent = allocation.Expenses - allocation.Deposits;
            var remaining = effectiveBudget - netSpent;

            var ym = new DashboardYearMonth(allocation.Year, allocation.Month);
            results[ym] = new AllocationRolloverResult(
                allocation.Year,
                allocation.Month,
                allocation.BudgetAmount,
                rolloverIn,
                effectiveBudget,
                allocation.Expenses,
                allocation.Deposits,
                remaining
            );

            runningRollover = remaining;
            previousTrackerId = allocation.TrackerId;
        }

        return results;
    }
}
