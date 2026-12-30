// The purpose of this file is to render the modal form for creating, editing,
// moving across months/trackers, or deleting a transaction.

import { useId, useState } from "react";
import type { CurrencyCode } from "../api/auth";
import type { CategoryDto } from "../api/categories";
import {
  BudgetTransaction,
  MonthAllocation,
  MonthlyBudgetTracker,
  TransactionType,
  formatMonthKey,
  getDefaultDateForMonth,
} from "../types/monthlyBudgets";
import { formatCurrency } from "../utils/currency";

export interface TransactionFormPayload {
  name: string;
  amount: number;
  type: TransactionType;
  targetMonthKey: string;
  targetMonthAllocationId?: string;
  targetTrackerId?: string;
  occurredOn: string;
  categoryId: string | null;
  notes: string | null;
}

export interface AddTransactionModalProps {
  isOpen: boolean;
  months: MonthAllocation[];
  defaultMonthKey: string;
  initialTransaction?: BudgetTransaction | null;
  trackers?: MonthlyBudgetTracker[];
  selectedTrackerId?: string;
  categories?: CategoryDto[];
  currencyCode?: CurrencyCode;
  onClose: () => void;
  onSubmit: (
    payload: TransactionFormPayload,
    existingId?: string,
  ) => Promise<void> | void;
  onDelete?: (
    existingId: string,
    sourceMonthKey: string,
  ) => Promise<void> | void;
}

const formatTrackerRange = (tracker: MonthlyBudgetTracker): string =>
  tracker.startMonthKey === tracker.endMonthKey
    ? formatMonthKey(tracker.startMonthKey)
    : `${formatMonthKey(tracker.startMonthKey)} – ${formatMonthKey(tracker.endMonthKey)}`;

export const AddTransactionModal = ({
  isOpen,
  months,
  defaultMonthKey,
  initialTransaction = null,
  trackers,
  selectedTrackerId,
  categories = [],
  currencyCode = "USD",
  onClose,
  onSubmit,
  onDelete,
}: AddTransactionModalProps) => {
  if (!isOpen) return null;

  // Key by transaction/month/tracker so switching contexts cleanly resets local form state.
  return (
    <AddTransactionForm
      key={`${initialTransaction?.id ?? "new"}-${defaultMonthKey}-${selectedTrackerId ?? ""}`}
      months={months}
      defaultMonthKey={defaultMonthKey}
      initialTransaction={initialTransaction}
      trackers={trackers}
      selectedTrackerId={selectedTrackerId}
      categories={categories}
      currencyCode={currencyCode}
      onClose={onClose}
      onSubmit={onSubmit}
      onDelete={onDelete}
    />
  );
};

const AddTransactionForm = ({
  months,
  defaultMonthKey,
  initialTransaction = null,
  trackers,
  selectedTrackerId,
  categories = [],
  currencyCode = "USD",
  onClose,
  onSubmit,
  onDelete,
}: Omit<AddTransactionModalProps, "isOpen">) => {
  const trackerId = useId();
  const nameId = useId();
  const amountId = useId();
  const dateId = useId();
  const categorySelectId = useId();
  const monthId = useId();
  const notesId = useId();

  const hasTrackers = Boolean(trackers && trackers.length > 0);
  const initialTrackerId = hasTrackers
    ? trackers!.some((t) => t.id === selectedTrackerId)
      ? selectedTrackerId!
      : trackers![0].id
    : "";

  const [activeTrackerId, setActiveTrackerId] = useState(initialTrackerId);
  const activeTracker = hasTrackers
    ? (trackers!.find((t) => t.id === activeTrackerId) ?? trackers![0])
    : undefined;
  const activeMonths = activeTracker ? activeTracker.months : months;

  const initialMonthKey = activeMonths.some(
    (m) => m.monthKey === defaultMonthKey,
  )
    ? defaultMonthKey
    : (activeTracker?.startMonthKey ??
      activeMonths[0]?.monthKey ??
      defaultMonthKey);

  const [name, setName] = useState(initialTransaction?.name ?? "");
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : "",
  );
  const [type, setType] = useState<TransactionType>(
    initialTransaction?.type ?? "expense",
  );
  const [targetMonthKey, setTargetMonthKey] = useState(initialMonthKey);
  const [occurredOn, setOccurredOn] = useState(
    () =>
      initialTransaction?.occurredOn ?? getDefaultDateForMonth(initialMonthKey),
  );
  const [hasEditedDate, setHasEditedDate] = useState(
    Boolean(initialTransaction?.occurredOn),
  );
  const [categoryId, setCategoryId] = useState(
    initialTransaction?.categoryId ?? "",
  );
  const [notes, setNotes] = useState(initialTransaction?.notes ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(initialTransaction);

  // Auto-update the date when changing month/tracker only until the user edits it manually.
  const handleTrackerChange = (nextTrackerId: string) => {
    setActiveTrackerId(nextTrackerId);
    const nextTracker = trackers?.find((t) => t.id === nextTrackerId);
    if (nextTracker) {
      const nextMonthKey = nextTracker.months.some(
        (m) => m.monthKey === nextTracker.startMonthKey,
      )
        ? nextTracker.startMonthKey
        : (nextTracker.months[0]?.monthKey ?? nextTracker.startMonthKey);
      setTargetMonthKey(nextMonthKey);
      if (!hasEditedDate) {
        setOccurredOn(getDefaultDateForMonth(nextMonthKey));
      }
    }
  };

  const handleMonthChange = (nextMonthKey: string) => {
    setTargetMonthKey(nextMonthKey);
    if (!hasEditedDate) {
      setOccurredOn(getDefaultDateForMonth(nextMonthKey));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Enter a transaction name.");
      return;
    }

    const trimmedAmount = amount.trim();
    const parsedAmount = Number(trimmedAmount);
    if (!trimmedAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(
        `Enter a valid amount greater than ${formatCurrency(0, currencyCode)}.`,
      );
      return;
    }

    const selectedMonth = activeMonths.find(
      (m) => m.monthKey === targetMonthKey,
    );
    if (!selectedMonth) {
      setError("Select a valid month.");
      return;
    }

    const finalDate = occurredOn.trim() || getDefaultDateForMonth(targetMonthKey);
    const trimmedNotes = notes.trim();

    setIsSubmitting(true);
    try {
      await onSubmit(
        {
          name: trimmedName,
          amount: parsedAmount,
          type,
          targetMonthKey,
          targetMonthAllocationId: selectedMonth.id,
          targetTrackerId: hasTrackers
            ? (activeTracker?.id ?? activeTrackerId)
            : undefined,
          occurredOn: finalDate,
          categoryId: categoryId || null,
          notes: trimmedNotes || null,
        },
        initialTransaction?.id,
      );
    } catch (err) {
      // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
      // Keep the modal open on API failures so the user sees the error message and
      // can retry without re-entering the transaction details.
      setError(
        err instanceof Error ? err.message : "Failed to save transaction.",
      );
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!initialTransaction || !onDelete || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await onDelete(initialTransaction.id, defaultMonthKey);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete transaction.",
      );
      setIsSubmitting(false);
    }
  };

  const fieldClasses =
    "w-full text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-xl border border-sand bg-white text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors";

  return (
    <div className="fixed inset-0 z-60 flex items-end sm:items-center justify-center bg-ink/40 backdrop-blur-[2px] sm:p-4">
      <div className="bg-ivory w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-sand shadow-xl flex flex-col overflow-hidden">
        {/* Mobile drag handle */}
        <div
          className="flex justify-center pt-3 pb-1 sm:hidden shrink-0"
          aria-hidden="true"
        >
          <div className="w-10 h-1 rounded-full bg-sand-strong" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-sand flex items-center justify-between gap-3 shrink-0">
          <h4 className="font-serif text-xl text-ink leading-tight">
            {isEditing ? "Edit Transaction" : "Add Transaction"}
          </h4>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close transaction modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="p-5 flex flex-col gap-4 overflow-y-auto flex-1">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-terracotta-soft border border-terracotta-border text-terracotta text-sm"
              >
                {error}
              </div>
            )}

            {trackers && trackers.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={trackerId}
                  className="block text-xs font-medium text-stone-muted"
                >
                  Budget Tracker
                </label>
                <select
                  id={trackerId}
                  value={activeTracker?.id ?? activeTrackerId}
                  onChange={(e) => handleTrackerChange(e.target.value)}
                  className={fieldClasses}
                >
                  {trackers.map((tracker) => (
                    <option key={tracker.id} value={tracker.id}>
                      {formatTrackerRange(tracker)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={monthId}
                className="block text-xs font-medium text-stone-muted"
              >
                Month
              </label>
              <select
                id={monthId}
                value={targetMonthKey}
                onChange={(e) => handleMonthChange(e.target.value)}
                className={fieldClasses}
              >
                {activeMonths.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {formatMonthKey(m.monthKey)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={nameId}
                className="block text-xs font-medium text-stone-muted"
              >
                Transaction Name
              </label>
              <input
                id={nameId}
                type="text"
                maxLength={100}
                placeholder="e.g. Groceries"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClasses}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={amountId}
                className="block text-xs font-medium text-stone-muted"
              >
                Amount ($)
              </label>
              <input
                id={amountId}
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={fieldClasses}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="block text-xs font-medium text-stone-muted">
                Transaction Type
              </span>
              <div
                role="group"
                aria-label="Transaction Type"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-cream-subtle border border-sand"
              >
                <button
                  type="button"
                  aria-pressed={type === "expense"}
                  onClick={() => setType("expense")}
                  className={`min-h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    type === "expense"
                      ? "bg-ivory text-terracotta border border-terracotta-border shadow-xs"
                      : "text-stone-muted hover:text-ink border border-transparent"
                  }`}
                >
                  Expense
                </button>
                <button
                  type="button"
                  aria-pressed={type === "deposit"}
                  onClick={() => setType("deposit")}
                  className={`min-h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    type === "deposit"
                      ? "bg-ivory text-olive border border-olive-border shadow-xs"
                      : "text-stone-muted hover:text-ink border border-transparent"
                  }`}
                >
                  Deposit
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={categorySelectId}
                  className="block text-xs font-medium text-stone-muted"
                >
                  Category
                </label>
                <select
                  id={categorySelectId}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={fieldClasses}
                >
                  <option value="">No category</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={dateId}
                  className="block text-xs font-medium text-stone-muted"
                >
                  Date
                </label>
                <input
                  id={dateId}
                  type="date"
                  value={occurredOn}
                  onChange={(e) => {
                    setHasEditedDate(true);
                    setOccurredOn(e.target.value);
                  }}
                  className={fieldClasses}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={notesId}
                className="block text-xs font-medium text-stone-muted"
              >
                Notes
              </label>
              <textarea
                id={notesId}
                rows={2}
                maxLength={2000}
                placeholder="Optional note…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${fieldClasses} resize-none`}
              />
            </div>
          </div>

          {/* Action bar */}
          <div className="px-5 pt-3 pb-safe bg-ivory border-t border-sand flex items-center justify-between gap-2 shrink-0">
            <div>
              {isEditing && onDelete && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleDelete}
                  className="min-h-11 px-4 py-2.5 text-sm font-medium text-terracotta hover:bg-terracotta-soft rounded-full transition-colors cursor-pointer disabled:opacity-50"
                >
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="min-h-11 px-5 py-2.5 text-sm font-medium text-ink-soft hover:bg-cream-subtle rounded-full transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 px-5 py-2.5 text-sm font-medium text-ivory bg-ink hover:bg-ink-soft rounded-full transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Saving…" : isEditing ? "Save" : "Create"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
