import { useId, useState } from "react";
import {
  MONTH_NAMES,
  MonthAllocation,
  MonthlyBudgetTracker,
  buildMonthRange,
  formatMonthKey,
  toMonthKey,
} from "../types/monthlyBudgets";

interface MonthlyBudgetCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (tracker: MonthlyBudgetTracker) => void;
}

export const MonthlyBudgetCreatorModal = ({
  isOpen,
  onClose,
  onCreate,
}: MonthlyBudgetCreatorModalProps) => {
  const currentYear = new Date().getUTCFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear + i);

  // "" means the user hasn't picked a month yet
  const [startMonth, setStartMonth] = useState<number | "">("");
  const [startYear, setStartYear] = useState<number>(currentYear);
  const [endMonth, setEndMonth] = useState<number | "">("");
  const [endYear, setEndYear] = useState<number>(currentYear);

  // Stores typed input strings keyed by "YYYY-MM"
  const [budgetsByMonth, setBudgetsByMonth] = useState<Record<string, string>>(
    {},
  );
  const [copyFirstToAll, setCopyFirstToAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Derived range values
  const startKey = startMonth !== "" ? toMonthKey(startYear, startMonth) : "";
  const endKey = endMonth !== "" ? toMonthKey(endYear, endMonth) : "";
  const bothChosen = startKey !== "" && endKey !== "";
  const isValidRange = bothChosen && startKey <= endKey;

  const months = isValidRange ? buildMonthRange(startKey, endKey) : [];
  const firstMonthBudget =
    months.length > 0 ? (budgetsByMonth[months[0].monthKey] ?? "") : "";

  const resetAndClose = () => {
    setStartMonth("");
    setEndMonth("");
    setStartYear(currentYear);
    setEndYear(currentYear);
    setBudgetsByMonth({});
    setCopyFirstToAll(false);
    setError(null);
    onClose();
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const populatedMonths: MonthAllocation[] = [];

    for (const m of months) {
      const rawValue = copyFirstToAll
        ? firstMonthBudget
        : (budgetsByMonth[m.monthKey] ?? "");
      const trimmed = rawValue.trim();
      const parsed = Number(trimmed);

      if (!trimmed || !Number.isFinite(parsed) || parsed <= 0) {
        setError(
          `Enter a valid budget greater than $0 for ${formatMonthKey(m.monthKey)}.`,
        );
        return;
      }

      populatedMonths.push({ ...m, budget: parsed });
    }

    // TODO(security): Validate budget payloads server-side once persisted to backend API
    onCreate({
      id: crypto.randomUUID(),
      startMonthKey: startKey,
      endMonthKey: endKey,
      months: populatedMonths,
    });

    resetAndClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[85vh] flex flex-col">
        {/* Pinned top header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">
            Create Monthly Budget Tracker
          </h3>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable form body */}
        <form
          onSubmit={handleCreate}
          className="p-5 flex flex-col gap-5 overflow-y-auto"
        >
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          {/* Pick Start & End Months */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <MonthYearPicker
              label="Start Month"
              month={startMonth}
              year={startYear}
              years={years}
              onMonthChange={setStartMonth}
              onYearChange={setStartYear}
            />
            <MonthYearPicker
              label="End Month"
              month={endMonth}
              year={endYear}
              years={years}
              onMonthChange={setEndMonth}
              onYearChange={setEndYear}
            />
          </div>

          {/* Range warning if End is before Start */}
          {bothChosen && !isValidRange && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              End month must be the same as or after the start month.
            </p>
          )}

          {/* Only appears AFTER a valid range is chosen */}
          {isValidRange && (
            <>
              {months.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={copyFirstToAll}
                    onChange={(e) => setCopyFirstToAll(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Copy first month&apos;s budget to all months
                </label>
              )}

              {/* Generated Month Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {months.map((m, index) => {
                  const isLocked = copyFirstToAll && index > 0;
                  const value = isLocked
                    ? firstMonthBudget
                    : (budgetsByMonth[m.monthKey] ?? "");

                  return (
                    <div
                      key={m.monthKey}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-1.5"
                    >
                      <span className="block text-xs font-semibold text-slate-700">
                        {formatMonthKey(m.monthKey)}
                      </span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="Budget ($)"
                        disabled={isLocked}
                        value={value}
                        aria-label={`Budget for ${formatMonthKey(m.monthKey)}`}
                        onChange={(e) =>
                          setBudgetsByMonth((prev) => ({
                            ...prev,
                            [m.monthKey]: e.target.value,
                          }))
                        }
                        className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-white disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                >
                  Create
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};

interface MonthYearPickerProps {
  label: string;
  month: number | "";
  year: number;
  years: number[];
  onMonthChange: (month: number | "") => void;
  onYearChange: (year: number) => void;
}

const MonthYearPicker = ({
  label,
  month,
  year,
  years,
  onMonthChange,
  onYearChange,
}: MonthYearPickerProps) => {
  const monthSelectId = useId();

  return (
    <div>
      <label
        htmlFor={monthSelectId}
        className="block text-xs font-semibold text-slate-600 pb-1"
      >
        {label}
      </label>
      <div className="flex gap-2">
        <select
          id={monthSelectId}
          value={month}
          onChange={(e) =>
            onMonthChange(e.target.value === "" ? "" : Number(e.target.value))
          }
          className="flex-1 text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
        >
          <option value="">Month...</option>
          {MONTH_NAMES.map((name, idx) => (
            <option key={name} value={idx}>
              {name.slice(0, 3)}
            </option>
          ))}
        </select>

        <select
          aria-label={`${label} year`}
          value={year}
          onChange={(e) => onYearChange(Number(e.target.value))}
          className="w-24 text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
        >
          {years.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
