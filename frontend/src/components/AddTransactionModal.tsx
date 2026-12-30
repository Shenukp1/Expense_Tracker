import { useId, useState } from "react";
import {
  BudgetTransaction,
  MonthAllocation,
  MonthlyBudgetTracker,
  TransactionType,
  formatMonthKey,
} from "../types/monthlyBudgets";

export interface TransactionFormPayload {
  name: string;
  amount: number;
  type: TransactionType;
  targetMonthKey: string;
  targetTrackerId?: string;
}

export interface AddTransactionModalProps {
  isOpen: boolean;
  months: MonthAllocation[];
  defaultMonthKey: string;
  initialTransaction?: BudgetTransaction | null;
  trackers?: MonthlyBudgetTracker[];
  selectedTrackerId?: string;
  onClose: () => void;
  onSubmit: (payload: TransactionFormPayload, existingId?: string) => void;
  onDelete?: (existingId: string, sourceMonthKey: string) => void;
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
  onClose,
  onSubmit,
  onDelete,
}: AddTransactionModalProps) => {
  if (!isOpen) return null;

  return (
    <AddTransactionForm
      key={`${initialTransaction?.id ?? "new"}-${defaultMonthKey}-${selectedTrackerId ?? ""}`}
      months={months}
      defaultMonthKey={defaultMonthKey}
      initialTransaction={initialTransaction}
      trackers={trackers}
      selectedTrackerId={selectedTrackerId}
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
  onClose,
  onSubmit,
  onDelete,
}: Omit<AddTransactionModalProps, "isOpen">) => {
  const trackerId = useId();
  const nameId = useId();
  const amountId = useId();
  const monthId = useId();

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

  const [name, setName] = useState(initialTransaction?.name ?? "");
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : "",
  );
  const [type, setType] = useState<TransactionType>(
    initialTransaction?.type ?? "expense",
  );
  const [targetMonthKey, setTargetMonthKey] = useState(() =>
    activeMonths.some((m) => m.monthKey === defaultMonthKey)
      ? defaultMonthKey
      : (activeTracker?.startMonthKey ??
        activeMonths[0]?.monthKey ??
        defaultMonthKey),
  );
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(initialTransaction);

  const handleTrackerChange = (nextTrackerId: string) => {
    setActiveTrackerId(nextTrackerId);
    const nextTracker = trackers?.find((t) => t.id === nextTrackerId);
    if (nextTracker) {
      setTargetMonthKey(
        nextTracker.months.some((m) => m.monthKey === nextTracker.startMonthKey)
          ? nextTracker.startMonthKey
          : (nextTracker.months[0]?.monthKey ?? nextTracker.startMonthKey),
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Enter a transaction name.");
      return;
    }

    const trimmedAmount = amount.trim();
    const parsedAmount = Number(trimmedAmount);
    if (!trimmedAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a valid amount greater than $0.");
      return;
    }

    if (!activeMonths.some((m) => m.monthKey === targetMonthKey)) {
      setError("Select a valid month.");
      return;
    }

    onSubmit(
      {
        name: trimmedName,
        amount: parsedAmount,
        type,
        targetMonthKey,
        targetTrackerId: hasTrackers
          ? (activeTracker?.id ?? activeTrackerId)
          : undefined,
      },
      initialTransaction?.id,
    );
  };

  const handleDelete = () => {
    if (initialTransaction && onDelete) {
      onDelete(initialTransaction.id, defaultMonthKey);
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
            aria-label="Close transaction modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer shrink-0"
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
                onChange={(e) => setTargetMonthKey(e.target.value)}
                className={fieldClasses}
              >
                {activeMonths.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {formatMonthKey(m.monthKey)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Action bar */}
          <div className="px-5 pt-3 pb-safe bg-ivory border-t border-sand flex items-center justify-between gap-2 shrink-0">
            <div>
              {isEditing && onDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="min-h-11 px-4 py-2.5 text-sm font-medium text-terracotta hover:bg-terracotta-soft rounded-full transition-colors cursor-pointer"
                >
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-5 py-2.5 text-sm font-medium text-ink-soft hover:bg-cream-subtle rounded-full transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-11 px-5 py-2.5 text-sm font-medium text-ivory bg-ink hover:bg-ink-soft rounded-full transition-colors cursor-pointer"
              >
                {isEditing ? "Save" : "Create"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
