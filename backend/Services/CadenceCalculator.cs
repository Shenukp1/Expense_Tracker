// The purpose of this file is to generate due dates, project monthly amounts,
// and parse YYYY-MM keys for income streams and recurring commitments.

using System.Globalization;

namespace backend.Services;

public static class CadenceCalculator
{
    public static IReadOnlyList<DateOnly> GetDueDates(
        string cadence,
        DateOnly startDate,
        DateOnly? endDate,
        DateOnly rangeStart,
        DateOnly rangeEnd
    )
    {
        var effectiveStart = startDate > rangeStart ? startDate : rangeStart;
        var effectiveEnd = endDate.HasValue && endDate.Value < rangeEnd ? endDate.Value : rangeEnd;

        if (effectiveStart > effectiveEnd)
        {
            return [];
        }

        return cadence switch
        {
            "one_time" => startDate >= effectiveStart && startDate <= effectiveEnd
                ? [startDate]
                : [],
            "weekly" => GenerateFixedDayStep(startDate, effectiveStart, effectiveEnd, 7),
            "biweekly" => GenerateFixedDayStep(startDate, effectiveStart, effectiveEnd, 14),
            "monthly" => GenerateMonthly(startDate, effectiveStart, effectiveEnd),
            "annual" => GenerateAnnual(startDate, effectiveStart, effectiveEnd),
            _ => throw new ArgumentOutOfRangeException(
                nameof(cadence),
                cadence,
                "Unsupported cadence."
            ),
        };
    }

    public static decimal ProjectMonthlyAmount(
        string cadence,
        decimal amount,
        DateOnly startDate,
        DateOnly? endDate,
        int year,
        int month,
        bool isActive = true
    )
    {
        if (!isActive)
        {
            return 0m;
        }

        var (monthStart, monthEnd) = GetMonthBounds(year, month);
        var count = GetDueDates(cadence, startDate, endDate, monthStart, monthEnd).Count;
        // Round away from zero to match standard currency cents.
        return Math.Round(amount * count, 2, MidpointRounding.AwayFromZero);
    }

    public static (DateOnly MonthStart, DateOnly MonthEnd) GetMonthBounds(int year, int month)
    {
        var monthStart = new DateOnly(year, month, 1);
        var monthEnd = new DateOnly(year, month, DateTime.DaysInMonth(year, month));
        return (monthStart, monthEnd);
    }

    public static string FormatMonthKey(int year, int month) => $"{year:D4}-{month:D2}";

    public static bool TryParseMonthKey(string? monthKey, out int year, out int month)
    {
        year = 0;
        month = 0;

        if (string.IsNullOrWhiteSpace(monthKey))
        {
            return false;
        }

        var trimmed = monthKey.Trim();
        if (
            trimmed.Length != 7
            || trimmed[4] != '-'
            || !int.TryParse(
                trimmed.AsSpan(0, 4),
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out year
            )
            || !int.TryParse(
                trimmed.AsSpan(5, 2),
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out month
            )
        )
        {
            return false;
        }

        return year is >= 1900 and <= 9999 && month is >= 1 and <= 12;
    }

    private static List<DateOnly> GenerateFixedDayStep(
        DateOnly anchor,
        DateOnly rangeStart,
        DateOnly rangeEnd,
        int stepDays
    )
    {
        var dates = new List<DateOnly>();
        var diff = rangeStart.DayNumber - anchor.DayNumber;
        // Jump straight to the first due date >= rangeStart using ceiling division.
        var steps = diff <= 0 ? 0 : (diff + stepDays - 1) / stepDays;
        var current = anchor.AddDays(steps * stepDays);

        while (current <= rangeEnd)
        {
            dates.Add(current);
            current = current.AddDays(stepDays);
        }

        return dates;
    }

    private static List<DateOnly> GenerateMonthly(
        DateOnly anchor,
        DateOnly rangeStart,
        DateOnly rangeEnd
    )
    {
        var dates = new List<DateOnly>();
        var monthOffset = (rangeStart.Year - anchor.Year) * 12 + (rangeStart.Month - anchor.Month);
        if (monthOffset < 0)
        {
            monthOffset = 0;
        }

        var current = AddMonthsClamped(anchor, monthOffset);
        if (current < rangeStart)
        {
            monthOffset++;
            current = AddMonthsClamped(anchor, monthOffset);
        }

        while (current <= rangeEnd)
        {
            dates.Add(current);
            monthOffset++;
            current = AddMonthsClamped(anchor, monthOffset);
        }

        return dates;
    }

    private static List<DateOnly> GenerateAnnual(
        DateOnly anchor,
        DateOnly rangeStart,
        DateOnly rangeEnd
    )
    {
        var dates = new List<DateOnly>();
        var yearOffset = rangeStart.Year - anchor.Year;
        if (yearOffset < 0)
        {
            yearOffset = 0;
        }

        var current = AddYearsClamped(anchor, yearOffset);
        if (current < rangeStart)
        {
            yearOffset++;
            current = AddYearsClamped(anchor, yearOffset);
        }

        while (current <= rangeEnd)
        {
            dates.Add(current);
            yearOffset++;
            current = AddYearsClamped(anchor, yearOffset);
        }

        return dates;
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Always compute from the original anchor date and clamp to DaysInMonth
    // (Jan 31 -> Feb 28/29 -> Mar 31, Feb 29 -> Feb 28 on non-leap years)
    // so recurring due dates never skip a month or drift backward.
    private static DateOnly AddMonthsClamped(DateOnly anchor, int months)
    {
        var totalMonths = (anchor.Year * 12) + (anchor.Month - 1) + months;
        var year = totalMonths / 12;
        var month = (totalMonths % 12) + 1;
        var day = Math.Min(anchor.Day, DateTime.DaysInMonth(year, month));
        return new DateOnly(year, month, day);
    }

    private static DateOnly AddYearsClamped(DateOnly anchor, int years)
    {
        var year = anchor.Year + years;
        var day = Math.Min(anchor.Day, DateTime.DaysInMonth(year, anchor.Month));
        return new DateOnly(year, anchor.Month, day);
    }
}
