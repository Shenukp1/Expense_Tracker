// The purpose of this file is to compute dynamic unpaid multipliers,
// carried arrears, and monthly totals from recurring occurrence rows.

using backend.Models;

namespace backend.Services;

public sealed record ArrearsSnapshot(
    IReadOnlyList<RecurringOccurrenceDto> UnpaidOccurrences,
    IReadOnlyList<RecurringOccurrenceDto> PriorUnpaidOccurrences,
    IReadOnlyList<RecurringOccurrenceDto> CurrentMonthOccurrences,
    int UnpaidCount,
    int UnpaidMultiplier,
    decimal CumulativeAmountDue,
    decimal CarriedArrearsAmount,
    decimal DueThisMonthAmount,
    decimal PaidThisMonthAmount
);

// IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
// Unpaid multiplier (2x, 3x) and cumulative due are computed dynamically from
// snapshotted amount_due rows instead of stored on the commitment. Retroactively
// marking a past month paid or skipped fixes future months with no cascading updates.
public static class ArrearsCalculator
{
    public static ArrearsSnapshot Calculate(
        IEnumerable<RecurringOccurrenceDto> occurrences,
        int viewedYear,
        int viewedMonth
    )
    {
        var (monthStart, monthEnd) = CadenceCalculator.GetMonthBounds(viewedYear, viewedMonth);

        var ordered = occurrences
            // Exclude future months so viewing an earlier month only counts arrears up to it.
            .Where(o => o.DueDate <= monthEnd)
            .OrderBy(o => o.DueDate)
            .ThenBy(o => o.Id)
            .ToList();

        var unpaidOccurrences = ordered
            .Where(o => string.Equals(o.Status, "unpaid", StringComparison.Ordinal))
            .ToList();

        var priorUnpaidOccurrences = unpaidOccurrences.Where(o => o.DueDate < monthStart).ToList();
        var currentMonthOccurrences = ordered.Where(o => o.DueDate >= monthStart).ToList();

        var unpaidCount = unpaidOccurrences.Count;
        var cumulativeAmountDue = unpaidOccurrences.Sum(o => o.AmountDue);
        var carriedArrearsAmount = priorUnpaidOccurrences.Sum(o => o.AmountDue);
        var dueThisMonthAmount = currentMonthOccurrences
            // Skipped occurrences do not count toward what is due this month.
            .Where(o => !string.Equals(o.Status, "skipped", StringComparison.Ordinal))
            .Sum(o => o.AmountDue);
        var paidThisMonthAmount = currentMonthOccurrences
            .Where(o => string.Equals(o.Status, "paid", StringComparison.Ordinal))
            .Sum(o => o.AmountDue);

        return new ArrearsSnapshot(
            unpaidOccurrences,
            priorUnpaidOccurrences,
            currentMonthOccurrences,
            unpaidCount,
            unpaidCount,
            cumulativeAmountDue,
            carriedArrearsAmount,
            dueThisMonthAmount,
            paidThisMonthAmount
        );
    }
}
