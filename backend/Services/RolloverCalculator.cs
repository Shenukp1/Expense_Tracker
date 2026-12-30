// The purpose of this file is to compute monthly budget trackers and signed
// rollover balances dynamically across all months for a user.

using backend.Models;

namespace backend.Services;

public static class RolloverCalculator
{
    public static string FormatMonthKey(int year, int dbMonth) => $"{year:D4}-{dbMonth:D2}";

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Signed rollover is computed dynamically here instead of stored on month rows.
    // That way editing any past budget or transaction automatically recalculates
    // every downstream month without risking stale cached balances.
    public static IReadOnlyList<MonthlyBudgetTrackerDto> ComputeTrackers(
        IReadOnlyList<TrackerRow> trackers,
        IReadOnlyList<MonthAllocationRow> allocations,
        IReadOnlyList<TransactionRow> transactions
    )
    {
        if (trackers.Count == 0)
        {
            return [];
        }

        var trackerById = trackers.ToDictionary(t => t.Id);
        var transactionsByAllocation = transactions
            .GroupBy(t => t.MonthAllocationId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<TransactionRow>)g.ToList());

        var computedByTracker = new Dictionary<Guid, List<MonthAllocationDto>>();
        decimal? previousEndingBalance = null;
        Guid? previousTrackerId = null;

        foreach (
            var allocation in allocations
                .OrderBy(a => a.Year)
                .ThenBy(a => a.Month)
                .ThenBy(a => a.Id)
        )
        {
            if (!trackerById.TryGetValue(allocation.TrackerId, out var tracker))
            {
                continue;
            }

            // Inside one tracker, balance always flows month to month. Across trackers
            // (including empty gap months between them), carryOverFromPrevious chooses
            // whether to bridge the previous ending balance forward or reset to zero.
            decimal rolloverIn;
            if (previousEndingBalance is null)
            {
                rolloverIn = 0m;
            }
            else if (previousTrackerId == allocation.TrackerId)
            {
                rolloverIn = previousEndingBalance.Value;
            }
            else
            {
                rolloverIn = tracker.CarryOverFromPrevious ? previousEndingBalance.Value : 0m;
            }

            var monthTransactions = transactionsByAllocation.TryGetValue(
                allocation.Id,
                out var rows
            )
                ? rows
                : [];

            var totalExpenses = 0m;
            var totalDeposits = 0m;
            var transactionDtos = new List<TransactionDto>(monthTransactions.Count);

            foreach (var tx in monthTransactions)
            {
                if (string.Equals(tx.Type, "expense", StringComparison.Ordinal))
                {
                    totalExpenses += tx.Amount;
                }
                else if (string.Equals(tx.Type, "deposit", StringComparison.Ordinal))
                {
                    totalDeposits += tx.Amount;
                }

                transactionDtos.Add(tx.ToDto());
            }

            var effectiveBudget = allocation.BudgetAmount + rolloverIn;
            var endingBalance = effectiveBudget - totalExpenses + totalDeposits;

            var dto = new MonthAllocationDto(
                allocation.Id,
                allocation.TrackerId,
                FormatMonthKey(allocation.Year, allocation.Month),
                allocation.Year,
                // Convert DB month (1..12) to zero-indexed (0..11) for frontend helpers.
                allocation.Month - 1,
                allocation.BudgetAmount,
                rolloverIn,
                effectiveBudget,
                totalExpenses,
                totalDeposits,
                endingBalance,
                transactionDtos
            );

            if (!computedByTracker.TryGetValue(allocation.TrackerId, out var list))
            {
                list = [];
                computedByTracker[allocation.TrackerId] = list;
            }

            list.Add(dto);
            previousEndingBalance = endingBalance;
            previousTrackerId = allocation.TrackerId;
        }

        return trackers
            .OrderBy(t => t.StartYear)
            .ThenBy(t => t.StartMonth)
            .ThenBy(t => t.Id)
            .Select(t => new MonthlyBudgetTrackerDto(
                t.Id,
                FormatMonthKey(t.StartYear, t.StartMonth),
                FormatMonthKey(t.EndYear, t.EndMonth),
                t.CarryOverFromPrevious,
                computedByTracker.TryGetValue(t.Id, out var months) ? months : []
            ))
            .ToList();
    }
}
