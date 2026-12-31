// The purpose of this file is to render the modal for creating a new monthly
// budget tracker and validating its date range and per-month budget amounts.

import { useCallback, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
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
  const headingId = useId();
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

  const resetAndClose = useCallback(() => {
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
  }, [currentYear, onClose]);

  useEffect(() => {
    if (!isOpen || isSubmitting) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        resetAndClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, resetAndClose]);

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
        err instanceof Error ? err.message : "Failed to create budget tracker.",
      );
      setIsSubmitting(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-[2px] sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="bg-surface w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-border shadow-2xl flex flex-col overflow-hidden animate-surface-in"
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-border-strong" />
        </div>

        {/* Pinned top header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <h2 id={headingId} className="text-lg font-semibold text-text">
            Create Monthly Budget Tracker
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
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
                className="p-3 rounded-lg bg-danger-soft border border-danger-border text-danger text-xs sm:text-sm"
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
                className="p-3 rounded-lg bg-warning-soft border border-warning-border text-warning text-xs sm:text-sm"
              >
                End month must be the same as or after the start month.
              </p>
            )}

            {/* Overlap warning if any selected month already exists in another tracker */}
            {isValidRange && overlapWarning && (
              <p
                role="alert"
                className="p-3 rounded-lg bg-danger-soft border border-danger-border text-danger text-xs sm:text-sm"
              >
                {overlapWarning}
              </p>
            )}

            {/* Only appears AFTER a valid range is chosen */}
            {isValidRange && (
              <>
                <div className="flex flex-col gap-2">
                  <label className="min-h-11 flex items-center gap-2.5 text-sm text-text-soft cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={carryOverFromPrevious}
                      onChange={(e) =>
                        setCarryOverFromPrevious(e.target.checked)
                      }
                      className="w-5 h-5 rounded border border-border-strong accent-accent shrink-0 cursor-pointer"
                    />
                    Carry over balance from previous budget
                  </label>

                  {months.length > 1 && (
                    <label className="min-h-11 flex items-center gap-2.5 text-sm text-text-soft cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={copyFirstToAll}
                        onChange={(e) => setCopyFirstToAll(e.target.checked)}
                        className="w-5 h-5 rounded border border-border-strong accent-accent shrink-0 cursor-pointer"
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
                        className="p-3.5 rounded-xl border border-border bg-surface-row flex flex-col gap-2"
                      >
                        <span className="block text-sm font-medium text-text">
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
                          className="w-full text-base sm:text-sm min-h-11 px-3.5 py-2.5 rounded-lg border border-border-strong bg-field text-text placeholder:text-text-faint disabled:bg-surface-subtle disabled:text-text-muted focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors font-mono tabular-nums"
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
            <div className="px-5 pt-4 pb-safe border-t border-border bg-bar flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={isSubmitting}
                className="min-h-11 px-5 py-2.5 rounded-lg text-sm font-medium text-text-muted hover:text-text hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={hasOverlappingMonths || isSubmitting}
                className="min-h-11 px-5 py-2.5 rounded-lg text-sm font-semibold bg-accent text-accent-fg hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text disabled:bg-surface-subtle disabled:text-text-muted disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isSubmitting ? "Creating…" : "Create"}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );

  return typeof document === "undefined"
    ? modalContent
    : createPortal(modalContent, document.body);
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
        className="block font-mono text-[11px] font-medium tracking-wider uppercase text-text-muted"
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
          className="flex-1 min-w-0 text-base sm:text-sm min-h-11 px-3.5 py-2.5 rounded-lg border border-border-strong bg-field text-text focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors"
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
          className="w-28 sm:w-24 text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-lg border border-border-strong bg-field text-text focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors font-mono tabular-nums"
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
