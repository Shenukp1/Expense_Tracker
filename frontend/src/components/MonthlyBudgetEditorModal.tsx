import { useId, useState } from "react";
import {
  MONTH_NAMES,
  MonthAllocation,
  MonthlyBudgetTracker,
  buildMonthRange,
  formatMonthKey,
  formatOverlapError,
  getOverlappingMonthKeys,
  getRemovedMonthsWithTransactions,
  toMonthKey,
} from "../types/monthlyBudgets";

export interface MonthlyBudgetEditorModalProps {
  isOpen: boolean;
  tracker: MonthlyBudgetTracker | null;
  existingTrackers?: MonthlyBudgetTracker[];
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
  existingTrackers = [],
  onClose,
  onSave,
}: MonthlyBudgetEditorModalProps) => {
  if (!isOpen || !tracker) return null;

  return (
    <MonthlyBudgetEditorForm
      key={tracker.id}
      tracker={tracker}
      existingTrackers={existingTrackers}
      onClose={onClose}
      onSave={onSave}
    />
  );
};

interface MonthlyBudgetEditorFormProps {
  tracker: MonthlyBudgetTracker;
  existingTrackers: MonthlyBudgetTracker[];
  onClose: () => void;
  onSave: (updatedTracker: MonthlyBudgetTracker) => void;
}

const MonthlyBudgetEditorForm = ({
  tracker,
  existingTrackers,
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
  const overlappingMonthKeys = isValidRange
    ? getOverlappingMonthKeys(startKey, endKey, existingTrackers, tracker.id)
    : [];
  const overlapWarning = formatOverlapError(overlappingMonthKeys);
  const hasOverlappingMonths = overlappingMonthKeys.length > 0;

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

    if (!isValidRange || hasBlockedRemovals || hasOverlappingMonths) {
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/35 backdrop-blur-[2px] sm:p-4">
      <div className="bg-ivory w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-sand shadow-xl flex flex-col overflow-hidden">
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-sand-strong" />
        </div>

        {/* Pinned top header */}
        <div className="px-5 py-4 border-b border-sand flex items-center justify-between gap-3">
          <h3 className="font-serif text-xl text-ink">
            Edit Monthly Budget Tracker
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer"
          >
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable form body with pinned footer */}
        <form
          noValidate
          onSubmit={handleSave}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          <div
            className={`flex flex-col gap-5 overflow-y-auto flex-1 min-h-0 ${isValidRange ? "p-5" : "px-5 pt-5 pb-safe"}`}
          >
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-terracotta-soft border border-terracotta-border text-terracotta text-xs sm:text-sm"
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
                className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm"
              >
                End month must be the same as or after the start month.
              </p>
            )}

            {/* Guardrail warning if shrinking removes months with transactions */}
            {isValidRange && hasBlockedRemovals && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-terracotta-soft border border-terracotta-border text-terracotta text-xs sm:text-sm"
              >
                {removalWarning}
              </p>
            )}

            {/* Overlap warning if expanded range hits another tracker's months */}
            {isValidRange && overlapWarning && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-terracotta-soft border border-terracotta-border text-terracotta text-xs sm:text-sm"
              >
                {overlapWarning}
              </p>
            )}

            {isValidRange && (
              <>
                {months.length > 1 && (
                  <label className="min-h-11 flex items-center gap-2.5 text-sm text-ink-soft cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={copyFirstToAll}
                      onChange={(e) => setCopyFirstToAll(e.target.checked)}
                      className="w-5 h-5 rounded border border-sand-strong accent-ink text-ink focus:ring-ink shrink-0 cursor-pointer"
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
                        className="p-3.5 rounded-xl border border-sand bg-cream flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="block font-serif text-sm text-ink">
                            {formatMonthKey(m.monthKey)}
                          </span>
                          {txCount > 0 && (
                            <span className="text-[11px] font-medium text-olive bg-olive-soft border border-olive-border rounded-full px-2.5 py-0.5 shrink-0">
                              {txCount}{" "}
                              {txCount === 1 ? "transaction" : "transactions"}
                            </span>
                          )}
                        </div>
                        <input
                          type="number"
                          inputMode="decimal"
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
                          className="w-full text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-xl border border-sand bg-white text-ink placeholder:text-stone-faint disabled:bg-cream-subtle disabled:text-stone-muted focus:outline-none focus:border-ink transition-colors"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Sticky Footer Actions */}
          {isValidRange && (
            <div className="px-5 pt-4 pb-safe border-t border-sand bg-ivory flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-5 py-2.5 rounded-full text-sm font-medium text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={hasBlockedRemovals || hasOverlappingMonths}
                className="min-h-11 px-5 py-2.5 rounded-full text-sm font-medium bg-ink text-ivory hover:bg-ink-soft disabled:bg-sand disabled:text-stone-muted disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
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
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={monthSelectId}
        className="block text-xs font-medium tracking-wide uppercase text-stone-muted"
      >
        {label}
      </label>
      <div className="flex gap-2">
        <select
          id={monthSelectId}
          value={month}
          onChange={(e) => onMonthChange(Number(e.target.value))}
          className="flex-1 min-w-0 text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-xl border border-sand bg-white text-ink focus:outline-none focus:border-ink transition-colors"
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
          className="w-28 sm:w-24 text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-xl border border-sand bg-white text-ink focus:outline-none focus:border-ink transition-colors"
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
