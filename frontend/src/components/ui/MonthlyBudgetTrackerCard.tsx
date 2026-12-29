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

  return (
    <article className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-all bg-slate-50/50 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-800">{rangeLabel}</span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200 shrink-0">
          {monthCountLabel}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="text-slate-400 block">Total Budget</span>
          <span className="font-semibold text-slate-700">
            {formatCurrency(totalBudget)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Net Used</span>
          <span className="font-semibold text-slate-700">
            {formatCurrency(netUsed)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Remaining</span>
          <span
            className={`font-semibold ${
              isOverBudget ? "text-rose-600" : "text-emerald-600"
            }`}
          >
            {formatCurrency(remaining)}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>Overall Used</span>
          <span>{percentUsed}%</span>
        </div>
        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
          <div
            role="progressbar"
            aria-label="Overall budget used"
            aria-valuenow={percentUsed}
            aria-valuemin={0}
            aria-valuemax={100}
            className={`h-1.5 rounded-full transition-all ${
              isOverBudget ? "bg-rose-500" : "bg-indigo-600"
            }`}
            style={{ width: `${percentUsed}%` }}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => onEdit(tracker)}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => onAddTransactions(tracker)}
          className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
        >
          Add transactions
        </button>
      </div>
    </article>
  );
};
