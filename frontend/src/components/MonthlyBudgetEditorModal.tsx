import { useId, useState } from "react";
import {
  MONTH_NAMES,
  MonthAllocation,
  MonthlyBudgetTracker,
  buildMonthRange,
  formatMonthKey,
  getRemovedMonthsWithTransactions,
  toMonthKey,
} from "../types/monthlyBudgets";

export interface MonthlyBudgetEditorModalProps {
  isOpen: boolean;
  tracker: MonthlyBudgetTracker | null;
  onClose: () => void;
  onSave: (updatedTracker: MonthlyBudgetTracker) => void;
}

const parseMonthKey = (monthKey: string): { year: number; month: number } => {
  const [yearStr, monthStr] = monthKey.split("-");
  return {
    year: Number(yearStr),
    month: Number(monthStr) - 1,
  };
};

export const MonthlyBudgetEditorModal = ({
  isOpen,
  tracker,
  onClose,
  onSave,
}: MonthlyBudgetEditorModalProps) => {
  if (!isOpen || !tracker) return null;

  return (
    <MonthlyBudgetEditorForm
      key={tracker.id}
      tracker={tracker}
      onClose={onClose}
      onSave={onSave}
    />
  );
};

interface MonthlyBudgetEditorFormProps {
  tracker: MonthlyBudgetTracker;
  onClose: () => void;
  onSave: (updatedTracker: MonthlyBudgetTracker) => void;
}

const MonthlyBudgetEditorForm = ({
  tracker,
  onClose,
  onSave,
}: MonthlyBudgetEditorFormProps) => {
  const currentYear = new Date().getUTCFullYear();

  const [startMonth, setStartMonth] = useState<number>(
    () => parseMonthKey(tracker.startMonthKey).month,
  );
  const [startYear, setStartYear] = useState<number>(
    () => parseMonthKey(tracker.startMonthKey).year,
  );
  const [endMonth, setEndMonth] = useState<number>(
    () => parseMonthKey(tracker.endMonthKey).month,
  );
  const [endYear, setEndYear] = useState<number>(
    () => parseMonthKey(tracker.endMonthKey).year,
  );
  const [budgetsByMonth, setBudgetsByMonth] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        tracker.months.map((m) => [m.monthKey, String(m.budget)]),
      ),
  );
  const [copyFirstToAll, setCopyFirstToAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trackerStartYear = parseMonthKey(tracker.startMonthKey).year;
  const trackerEndYear = parseMonthKey(tracker.endMonthKey).year;
  const minYear = Math.min(currentYear, trackerStartYear);
  const maxYear = Math.max(currentYear + 5, trackerEndYear + 2);
  const years = Array.from(
    { length: maxYear - minYear + 1 },
    (_, i) => minYear + i,
  );

  const startKey = toMonthKey(startYear, startMonth);
  const endKey = toMonthKey(endYear, endMonth);
  const isValidRange = startKey <= endKey;

  const months = isValidRange
    ? buildMonthRange(startKey, endKey, tracker.months)
    : [];
  const removedWithTransactions = isValidRange
    ? getRemovedMonthsWithTransactions(startKey, endKey, tracker.months)
    : [];
  const hasBlockedRemovals = removedWithTransactions.length > 0;

  const affectedMonthLabels = removedWithTransactions
    .map((m) => formatMonthKey(m.monthKey))
    .join(", ");
  const removalWarning =
    removedWithTransactions.length === 1
      ? `Cannot remove ${affectedMonthLabels} because it has existing transactions. Move or delete those transactions first.`
      : `Cannot remove ${affectedMonthLabels} because they have existing transactions. Move or delete those transactions first.`;

  const firstMonthBudget =
    months.length > 0 ? (budgetsByMonth[months[0].monthKey] ?? "") : "";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidRange || hasBlockedRemovals) {
      return;
    }

    const updatedMonths: MonthAllocation[] = [];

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

      updatedMonths.push({
        ...m,
        budget: parsed,
        transactions: m.transactions,
      });
    }

    // TODO(security): Validate budget payloads server-side once persisted to backend API
    onSave({
      ...tracker,
      startMonthKey: startKey,
      endMonthKey: endKey,
      months: updatedMonths,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[85vh] flex flex-col">
        {/* Pinned top header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">
            Edit Monthly Budget Tracker
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable form body */}
        <form
          noValidate
          onSubmit={handleSave}
          className="p-5 flex flex-col gap-5 overflow-y-auto"
        >
          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs"
            >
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
              onMonthChange={(m) => {
                setStartMonth(m);
                setError(null);
              }}
              onYearChange={(y) => {
                setStartYear(y);
                setError(null);
              }}
            />
            <MonthYearPicker
              label="End Month"
              month={endMonth}
              year={endYear}
              years={years}
              onMonthChange={(m) => {
                setEndMonth(m);
                setError(null);
              }}
              onYearChange={(y) => {
                setEndYear(y);
                setError(null);
              }}
            />
          </div>

          {/* Range warning if End is before Start */}
          {!isValidRange && (
            <p
              role="alert"
              className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5"
            >
              End month must be the same as or after the start month.
            </p>
          )}

          {/* Guardrail warning if shrinking removes months with transactions */}
          {isValidRange && hasBlockedRemovals && (
            <p
              role="alert"
              className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5"
            >
              {removalWarning}
            </p>
          )}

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

              {/* Month Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {months.map((m, index) => {
                  const isLocked = copyFirstToAll && index > 0;
                  const value = isLocked
                    ? firstMonthBudget
                    : (budgetsByMonth[m.monthKey] ?? "");
                  const txCount = m.transactions.length;

                  return (
                    <div
                      key={m.monthKey}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="block text-xs font-semibold text-slate-700">
                          {formatMonthKey(m.monthKey)}
                        </span>
                        {txCount > 0 && (
                          <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-full px-2 py-0.5">
                            {txCount}{" "}
                            {txCount === 1 ? "transaction" : "transactions"}
                          </span>
                        )}
                      </div>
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
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={hasBlockedRemovals}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  Save Changes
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
  month: number;
  year: number;
  years: number[];
  onMonthChange: (month: number) => void;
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
          onChange={(e) => onMonthChange(Number(e.target.value))}
          className="flex-1 text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
        >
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
