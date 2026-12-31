// The purpose of this file is to render a summary card for one monthly budget
// tracker showing its rollover badge, budget progress bar, and remaining balance.

import type { CurrencyCode } from "../../api/auth";
import {
  MonthlyBudgetTracker,
  formatMonthKey,
} from "../../types/monthlyBudgets";
import { formatCurrency } from "../../utils/currency";

export interface MonthlyBudgetTrackerCardProps {
  tracker: MonthlyBudgetTracker;
  currencyCode?: CurrencyCode;
  onEdit: (tracker: MonthlyBudgetTracker) => void;
  onAddTransactions: (tracker: MonthlyBudgetTracker) => void;
}

export const MonthlyBudgetTrackerCard = ({
  tracker,
  currencyCode = "USD",
  onEdit,
  onAddTransactions,
}: MonthlyBudgetTrackerCardProps) => {
  const startLabel = formatMonthKey(tracker.startMonthKey);
  const endLabel = formatMonthKey(tracker.endMonthKey);
  const rangeLabel =
    tracker.startMonthKey === tracker.endMonthKey
      ? startLabel
      : `${startLabel} – ${endLabel}`;

  const monthCount = tracker.months.length;
  const monthCountLabel = monthCount === 1 ? "1 month" : `${monthCount} months`;

  const totalBaseBudget = tracker.months.reduce((sum, m) => sum + m.budget, 0);
  const startingRollover = tracker.months[0]?.rolloverIn ?? 0;
  const hasRollover = startingRollover !== 0;
  const effectiveBudget = totalBaseBudget + startingRollover;

  // Prefer backend-computed totals when present; fall back to summing transactions locally.
  let totalExpenses = 0;
  let totalDeposits = 0;
  for (const month of tracker.months) {
    if (
      typeof month.totalExpenses === "number" &&
      typeof month.totalDeposits === "number"
    ) {
      totalExpenses += month.totalExpenses;
      totalDeposits += month.totalDeposits;
    } else {
      for (const tx of month.transactions) {
        if (tx.type === "expense") {
          totalExpenses += tx.amount;
        } else if (tx.type === "deposit") {
          totalDeposits += tx.amount;
        }
      }
    }
  }

  const lastMonthEnding =
    tracker.months[tracker.months.length - 1]?.endingBalance;
  const netUsed = Math.max(0, totalExpenses - totalDeposits);
  const remaining =
    typeof lastMonthEnding === "number"
      ? lastMonthEnding
      : effectiveBudget - totalExpenses + totalDeposits;
  const isOverBudget = remaining < 0;
  const percentRemaining =
    effectiveBudget > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((remaining / effectiveBudget) * 100)),
        )
      : 0;

  const rolloverLabel =
    startingRollover > 0
      ? `+${formatCurrency(startingRollover, currencyCode)} rollover`
      : `${formatCurrency(startingRollover, currencyCode)} rollover`;

  // Ignore Enter/Space bubbling from nested controls like the Edit button.
  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onAddTransactions(tracker);
    }
  };

  return (
    <article
      tabIndex={0}
      aria-label={`View transactions for ${rangeLabel}`}
      onClick={() => onAddTransactions(tracker)}
      onKeyDown={handleCardKeyDown}
      className="group bg-surface border border-border hover:border-border-strong rounded-xl p-5 flex flex-col gap-4 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 font-mono uppercase tracking-wider text-xs text-text-muted">
          <span>{rangeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{monthCountLabel}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddTransactions(tracker);
            }}
            className="min-h-10 px-3 py-1.5 text-xs font-semibold text-accent-text bg-accent-soft hover:bg-accent hover:text-accent-fg rounded-lg border border-accent-border transition-all duration-150 cursor-pointer shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          >
            View
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(tracker);
            }}
            className="min-h-10 px-3 py-1.5 text-xs font-medium text-text-soft bg-surface-subtle hover:bg-border/60 rounded-lg border border-border-strong transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          >
            Edit
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="font-mono text-3xl sm:text-4xl font-semibold text-text tracking-tight tabular-nums">
            {formatCurrency(
              hasRollover ? effectiveBudget : totalBaseBudget,
              currencyCode,
            )}
          </span>
          <span className="text-xs text-text-muted">
            {hasRollover ? "effective budget" : "total budget"}
          </span>
        </div>
        {(hasRollover || isOverBudget) && (
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
            {hasRollover && (
              <>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${
                    startingRollover > 0
                      ? "bg-positive-soft border-positive-border text-positive"
                      : "bg-danger-soft border-danger-border text-danger"
                  }`}
                >
                  {rolloverLabel}
                </span>
                <span className="text-text-muted">
                  {formatCurrency(totalBaseBudget, currencyCode)} base
                </span>
              </>
            )}
            {isOverBudget && (
              <span className="inline-flex items-center rounded-md border px-2 py-0.5 font-medium bg-danger-soft border-danger-border text-danger">
                Over budget
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className={`w-full rounded-full h-2 overflow-hidden ${
          isOverBudget
            ? "bg-danger-soft ring-1 ring-inset ring-danger-border"
            : "bg-surface-subtle border border-border"
        }`}
      >
        <div
          role="progressbar"
          aria-label="Overall budget remaining"
          aria-valuenow={percentRemaining}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`h-full rounded-full transition-all ${
            isOverBudget ? "bg-danger" : "bg-positive"
          }`}
          style={{ width: `${percentRemaining}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
        <span className="text-text-muted">
          <span className="font-medium text-text-soft">
            {formatCurrency(netUsed, currencyCode)}
          </span>{" "}
          used
        </span>
        <span
          className={
            isOverBudget
              ? "font-medium text-danger"
              : "font-medium text-positive"
          }
        >
          <span>{formatCurrency(remaining, currencyCode)} left</span> ·{" "}
          <span>{percentRemaining}%</span>
        </span>
      </div>
    </article>
  );
};
