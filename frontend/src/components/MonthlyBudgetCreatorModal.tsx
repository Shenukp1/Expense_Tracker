// The purpose of this file is to render the modal for creating a new monthly
// budget tracker and validating its date range and per-month budget amounts.

import { useId, useState } from "react";
import type { CurrencyCode } from "../api/auth";
import {
  MONTH_NAMES,
  MonthAllocation,
  MonthlyBudgetTracker,
  buildMonthRange,
  formatMonthKey,
  formatOverlapError,
  getOverlappingMonthKeys,
  toMonthKey,
} from "../types/monthlyBudgets";
import { formatCurrency } from "../utils/currency";

interface MonthlyBudgetCreatorModalProps {
  isOpen: boolean;
  existingTrackers?: MonthlyBudgetTracker[];
  currencyCode?: CurrencyCode;
  onClose: () => void;
  onCreate: (tracker: MonthlyBudgetTracker) => Promise<void> | void;
}

export const MonthlyBudgetCreatorModal = ({
  isOpen,
  existingTrackers = [],
  currencyCode = "USD",
  onClose,
  onCreate,
}: MonthlyBudgetCreatorModalProps) => {
  const currentYear = new Date().getUTCFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear + i);

  const [startMonth, setStartMonth] = useState<number | "">("");
  const [startYear, setStartYear] = useState<number>(currentYear);
  const [endMonth, setEndMonth] = useState<number | "">("");
  const [endYear, setEndYear] = useState<number>(currentYear);

  const [budgetsByMonth, setBudgetsByMonth] = useState<Record<string, string>>(
    {},
  );
  const [copyFirstToAll, setCopyFirstToAll] = useState(false);
  const [carryOverFromPrevious, setCarryOverFromPrevious] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const startKey = startMonth !== "" ? toMonthKey(startYear, startMonth) : "";
  const endKey = endMonth !== "" ? toMonthKey(endYear, endMonth) : "";
  const bothChosen = startKey !== "" && endKey !== "";
  const isValidRange = bothChosen && startKey <= endKey;
  const overlappingMonthKeys = isValidRange
    ? getOverlappingMonthKeys(startKey, endKey, existingTrackers)
    : [];
  const overlapWarning = formatOverlapError(overlappingMonthKeys);
  const hasOverlappingMonths = overlappingMonthKeys.length > 0;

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
    setCarryOverFromPrevious(true);
    setIsSubmitting(false);
    setError(null);
    onClose();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    if (!isValidRange || hasOverlappingMonths) {
      if (overlapWarning) {
        setError(overlapWarning);
      }
      return;
    }

    const populatedMonths: MonthAllocation[] = [];

    for (const m of months) {
      const rawValue = copyFirstToAll
        ? firstMonthBudget
        : (budgetsByMonth[m.monthKey] ?? "");
      const trimmed = rawValue.trim();
      const parsed = Number(trimmed);

      if (!trimmed || !Number.isFinite(parsed) || parsed <= 0) {
        setError(
          `Enter a valid budget greater than ${formatCurrency(0, currencyCode)} for ${formatMonthKey(m.monthKey)}.`,
        );
        return;
      }

      populatedMonths.push({ ...m, budget: parsed });
    }

    setIsSubmitting(true);
    try {
      await onCreate({
        id: crypto.randomUUID(),
        startMonthKey: startKey,
        endMonthKey: endKey,
        carryOverFromPrevious,
        months: populatedMonths,
      });
      resetAndClose();
    } catch (err) {
      // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
      // Keep the modal open on server errors (such as 409 month overlaps) so the
      // user can adjust the range without losing the budgets they already typed.
      setError(
        err instanceof Error
          ? err.message
          : "Failed to create budget tracker.",
      );
      setIsSubmitting(false);
    }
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
            Create Monthly Budget Tracker
          </h3>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer disabled:opacity-50"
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
          onSubmit={handleCreate}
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
            {bothChosen && !isValidRange && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm"
              >
                End month must be the same as or after the start month.
              </p>
            )}

            {/* Overlap warning if any selected month already exists in another tracker */}
            {isValidRange && overlapWarning && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-terracotta-soft border border-terracotta-border text-terracotta text-xs sm:text-sm"
              >
                {overlapWarning}
              </p>
            )}

            {/* Only appears AFTER a valid range is chosen */}
            {isValidRange && (
              <>
                <div className="flex flex-col gap-2">
                  <label className="min-h-11 flex items-center gap-2.5 text-sm text-ink-soft cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={carryOverFromPrevious}
                      onChange={(e) =>
                        setCarryOverFromPrevious(e.target.checked)
                      }
                      className="w-5 h-5 rounded border border-sand-strong accent-ink text-ink focus:ring-ink shrink-0 cursor-pointer"
                    />
                    Carry over balance from previous budget
                  </label>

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
                </div>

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
                        className="p-3.5 rounded-xl border border-sand bg-cream flex flex-col gap-2"
                      >
                        <span className="block font-serif text-sm text-ink">
                          {formatMonthKey(m.monthKey)}
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.01"
                          placeholder={`Budget (${currencyCode})`}
                          disabled={isLocked || isSubmitting}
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
                onClick={resetAndClose}
                disabled={isSubmitting}
                className="min-h-11 px-5 py-2.5 rounded-full text-sm font-medium text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={hasOverlappingMonths || isSubmitting}
                className="min-h-11 px-5 py-2.5 rounded-full text-sm font-medium bg-ink text-ivory hover:bg-ink-soft disabled:bg-sand disabled:text-stone-muted disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isSubmitting ? "Creating…" : "Create"}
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
          onChange={(e) =>
            onMonthChange(e.target.value === "" ? "" : Number(e.target.value))
          }
          className="flex-1 min-w-0 text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-xl border border-sand bg-white text-ink focus:outline-none focus:border-ink transition-colors"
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
