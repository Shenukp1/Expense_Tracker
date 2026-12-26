import { useState, useId } from "react";
import { MonthBudget } from "./ui/MonthlyBudgetCard";

interface CreateBudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: Omit<MonthBudget, "id">) => void;
  existingBudgetDates: number[];
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const CreateBudgetModal = ({
  isOpen,
  onClose,
  onSubmit,
  existingBudgetDates,
}: CreateBudgetModalProps) => {
  const incomeId = useId();
  const yearId = useId();
  const monthId = useId();
  const plannedId = useId();

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth(); // 0-indexed

  // State
  const [year, setYear] = useState<number>(currentYear);
  const [month, setMonth] = useState<number>(currentMonth);
  const [income, setIncome] = useState<string>("");
  const [plannedExpenses, setPlannedExpenses] = useState<string>("0");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Generate an array of years starting from current year (e.g., next 10 years)
  const availableYears = Array.from({ length: 11 }, (_, i) => currentYear + i);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedIncome = parseFloat(income);
    const parsedPlanned = parseFloat(plannedExpenses);

    if (isNaN(parsedIncome) || parsedIncome <= 0) {
      setError("Please enter a valid positive income amount.");
      return;
    }

    if (isNaN(parsedPlanned) || parsedPlanned < 0) {
      setError("Please enter a valid non-negative planned expenses amount.");
      return;
    }

    // Disallow past months in the current year
    if (year === currentYear && month < currentMonth) {
      setError("Cannot create a budget for a past month.");
      return;
    }

    // Timestamp normalized to 1st of selected month at 00:00:00 UTC
    const targetTimestamp = Math.floor(
      Date.UTC(year, month, 1, 0, 0, 0) / 1000,
    );

    // Check duplicate
    if (existingBudgetDates.includes(targetTimestamp)) {
      setError(`A budget for ${MONTH_NAMES[month]} ${year} already exists.`);
      return;
    }

    onSubmit({
      date: targetTimestamp,
      income: parsedIncome,
      plannedExpenses: parsedPlanned,
      status: "Draft",
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 relative">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">
            Create Monthly Budget
          </h3>
          <button
            onClick={onClose}
            type="button"
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-3">
            {/* Year Selection (only current year and forward) */}
            <div>
              <label
                htmlFor={yearId}
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Year
              </label>
              <select
                id={yearId}
                value={year}
                onChange={(e) => {
                  const newYear = parseInt(e.target.value, 10);
                  setYear(newYear);
                  // Auto-adjust month if current selection becomes invalid
                  if (newYear === currentYear && month < currentMonth) {
                    setMonth(currentMonth);
                  }
                }}
                className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            {/* Month Selection */}
            <div>
              <label
                htmlFor={monthId}
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Month
              </label>
              <select
                id={monthId}
                value={month}
                onChange={(e) => setMonth(parseInt(e.target.value, 10))}
                className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                {MONTH_NAMES.map((name, idx) => {
                  const isPastMonth =
                    year === currentYear && idx < currentMonth;
                  return (
                    <option key={name} value={idx} disabled={isPastMonth}>
                      {name} {isPastMonth ? "(Past)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Income Input */}
          <div>
            <label
              htmlFor={incomeId}
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Monthly Expected Income ($)
            </label>
            <input
              id={incomeId}
              type="number"
              step="0.01"
              min="0"
              required
              placeholder="e.g. 5000"
              value={income}
              onChange={(e) => setIncome(e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* Planned Expenses Input */}
          <div>
            <label
              htmlFor={plannedId}
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Initial Planned Expenses ($)
            </label>
            <input
              id={plannedId}
              type="number"
              step="0.01"
              min="0"
              placeholder="e.g. 2000"
              value={plannedExpenses}
              onChange={(e) => setPlannedExpenses(e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              Save Budget
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
