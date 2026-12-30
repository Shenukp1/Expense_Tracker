import {
  MonthlyBudgetTracker,
  formatMonthKey,
} from "../../types/monthlyBudgets";

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);

export interface MonthlyBudgetTrackerCardProps {
  tracker: MonthlyBudgetTracker;
  onEdit: (tracker: MonthlyBudgetTracker) => void;
  onAddTransactions: (tracker: MonthlyBudgetTracker) => void;
}

export const MonthlyBudgetTrackerCard = ({
  tracker,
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

  const totalBudget = tracker.months.reduce((sum, m) => sum + m.budget, 0);

  let totalExpenses = 0;
  let totalDeposits = 0;
  for (const month of tracker.months) {
    for (const tx of month.transactions) {
      if (tx.type === "expense") {
        totalExpenses += tx.amount;
      } else if (tx.type === "deposit") {
        totalDeposits += tx.amount;
      }
    }
  }

  const netUsed = Math.max(0, totalExpenses - totalDeposits);
  const remaining = totalBudget - totalExpenses + totalDeposits;
  const percentUsed =
    totalBudget > 0
      ? Math.min(100, Math.round((netUsed / totalBudget) * 100))
      : 0;
  const isOverBudget = totalExpenses - totalDeposits > totalBudget;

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

      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          {formatCurrency(totalBudget)}
        </span>
        <span className="text-xs text-stone-muted">total budget</span>
      </div>

      <div className="w-full bg-cream-subtle rounded-full h-1.5 overflow-hidden">
        <div
          role="progressbar"
          aria-label="Overall budget used"
          aria-valuenow={percentUsed}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`h-1.5 rounded-full transition-all ${
            isOverBudget ? "bg-terracotta" : "bg-olive"
          }`}
          style={{ width: `${percentUsed}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-stone-muted">
          <span className="font-medium text-ink-soft">
            {formatCurrency(netUsed)}
          </span>{" "}
          used · <span>{percentUsed}%</span>
        </span>
        <span
          className={
            isOverBudget
              ? "font-medium text-terracotta"
              : "font-medium text-olive"
          }
        >
          {formatCurrency(remaining)} left
        </span>
      </div>
    </article>
  );
};
