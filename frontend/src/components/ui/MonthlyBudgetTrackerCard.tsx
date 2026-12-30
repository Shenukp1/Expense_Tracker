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
      onClick={() => onAddTransactions(tracker)}
      onKeyDown={handleCardKeyDown}
      className="bg-ivory border border-sand hover:border-sand-strong rounded-2xl p-5 flex flex-col gap-4 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 uppercase tracking-widest text-[11px] font-medium text-stone-muted">
          <span>{rangeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{monthCountLabel}</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(tracker);
          }}
          className="min-h-10 px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-cream-subtle rounded-full border border-sand transition-colors cursor-pointer shrink-0"
        >
          Edit
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            {formatCurrency(
              hasRollover ? effectiveBudget : totalBaseBudget,
              currencyCode,
            )}
          </span>
          <span className="text-xs text-stone-muted">
            {hasRollover ? "effective budget" : "total budget"}
          </span>
        </div>
        {hasRollover && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                startingRollover > 0
                  ? "bg-olive-soft border-olive-border text-olive"
                  : "bg-terracotta-soft border-terracotta-border text-terracotta"
              }`}
            >
              {rolloverLabel}
            </span>
            <span className="text-stone-muted">
              {formatCurrency(totalBaseBudget, currencyCode)} base
            </span>
          </div>
        )}
      </div>

      <div
        className={`w-full rounded-full h-1.5 overflow-hidden ${
          isOverBudget
            ? "bg-terracotta-soft ring-1 ring-inset ring-terracotta-border"
            : "bg-cream-subtle"
        }`}
      >
        <div
          role="progressbar"
          aria-label="Overall budget remaining"
          aria-valuenow={percentRemaining}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`h-1.5 rounded-full transition-all ${
            isOverBudget ? "bg-terracotta" : "bg-olive"
          }`}
          style={{ width: `${percentRemaining}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-stone-muted">
          <span className="font-medium text-ink-soft">
            {formatCurrency(netUsed, currencyCode)}
          </span>{" "}
          used
        </span>
        <span
          className={
            isOverBudget
              ? "font-medium text-terracotta"
              : "font-medium text-olive"
          }
        >
          <span>{formatCurrency(remaining, currencyCode)} left</span> ·{" "}
          <span>{percentRemaining}%</span>
        </span>
      </div>
    </article>
  );
};
