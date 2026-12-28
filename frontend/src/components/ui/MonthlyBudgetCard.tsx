export interface MonthBudget {
  id: string;
  date: number; // Unix timestamp in seconds
  income: number;
  plannedExpenses: number;
  // TODO(shenukp1) Oct 20, 2026: have some function determine this automatically.
  status: "Draft" | "Active" | "Completed";
}

interface MonthlyBudgetCardProps {
  budget: MonthBudget;
}

export const formatMonthYear = (unixTimestampSeconds: number): string => {
  const date = new Date(unixTimestampSeconds * 1000);
  return date.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

export const MonthlyBudgetCard = ({ budget }: MonthlyBudgetCardProps) => {
  const spendable = budget.income - budget.plannedExpenses;
  const percentageUsed = Math.min(
    100,
    Math.round((budget.plannedExpenses / budget.income) * 100),
  );

  return (
    <div className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-all bg-slate-50/50 flex flex-col justify-between space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-slate-800">
          {formatMonthYear(budget.date)}
        </span>
        <span
          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
            budget.status === "Active"
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-amber-50 text-amber-700 border-amber-200"
          }`}
        >
          {budget.status}
        </span>
      </div>

      {/* Quick metrics */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="text-slate-400 block">Total Income</span>
          <span className="font-semibold text-slate-700">
            ${budget.income.toLocaleString()}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Spendable Left</span>
          <span className="font-semibold text-emerald-600">
            ${spendable.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Allocation bar */}
      <div>
        <div className="flex justify-between text-[11px] text-slate-400 pb-1">
          <span>Allocated</span>
          <span>{percentageUsed}%</span>
        </div>
        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-indigo-600 h-1.5 rounded-full"
            style={{ width: `${percentageUsed}%` }}
          />
        </div>
      </div>
    </div>
  );
};
