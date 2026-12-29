import { useId, useState } from "react";
import {
  BudgetTransaction,
  MonthAllocation,
  TransactionType,
  formatMonthKey,
} from "../types/monthlyBudgets";

export interface TransactionFormPayload {
  name: string;
  amount: number;
  type: TransactionType;
  targetMonthKey: string;
}

export interface AddTransactionModalProps {
  isOpen: boolean;
  months: MonthAllocation[];
  defaultMonthKey: string;
  initialTransaction?: BudgetTransaction | null;
  onClose: () => void;
  onSubmit: (payload: TransactionFormPayload, existingId?: string) => void;
  onDelete?: (existingId: string, sourceMonthKey: string) => void;
}

export const AddTransactionModal = ({
  isOpen,
  months,
  defaultMonthKey,
  initialTransaction = null,
  onClose,
  onSubmit,
  onDelete,
}: AddTransactionModalProps) => {
  if (!isOpen) return null;

  return (
    <AddTransactionForm
      key={`${initialTransaction?.id ?? "new"}-${defaultMonthKey}`}
      months={months}
      defaultMonthKey={defaultMonthKey}
      initialTransaction={initialTransaction}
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
  onClose,
  onSubmit,
  onDelete,
}: Omit<AddTransactionModalProps, "isOpen">) => {
  const nameId = useId();
  const amountId = useId();
  const typeId = useId();
  const monthId = useId();

  const [name, setName] = useState(initialTransaction?.name ?? "");
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : "",
  );
  const [type, setType] = useState<TransactionType>(
    initialTransaction?.type ?? "expense",
  );
  const [targetMonthKey, setTargetMonthKey] = useState(defaultMonthKey);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(initialTransaction);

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

    if (!months.some((m) => m.monthKey === targetMonthKey)) {
      setError("Select a valid month.");
      return;
    }

    onSubmit(
      {
        name: trimmedName,
        amount: parsedAmount,
        type,
        targetMonthKey,
      },
      initialTransaction?.id,
    );
  };

  const handleDelete = () => {
    if (initialTransaction && onDelete) {
      onDelete(initialTransaction.id, defaultMonthKey);
    }
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h4 className="text-base font-semibold text-slate-800">
            {isEditing ? "Edit Transaction" : "Add Transaction"}
          </h4>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction modal"
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-5 flex flex-col gap-4"
        >
          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label
              htmlFor={nameId}
              className="block text-xs font-semibold text-slate-600"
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
              className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={amountId}
              className="block text-xs font-semibold text-slate-600"
            >
              Amount ($)
            </label>
            <input
              id={amountId}
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={typeId}
              className="block text-xs font-semibold text-slate-600"
            >
              Transaction Type
            </label>
            <select
              id={typeId}
              value={type}
              onChange={(e) => setType(e.target.value as TransactionType)}
              className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
            >
              <option value="expense">Expense (reduces budget)</option>
              <option value="deposit">Deposit (adds to budget)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={monthId}
              className="block text-xs font-semibold text-slate-600"
            >
              Month
            </label>
            <select
              id={monthId}
              value={targetMonthKey}
              onChange={(e) => setTargetMonthKey(e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-200 p-2 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500"
            >
              {months.map((m) => (
                <option key={m.monthKey} value={m.monthKey}>
                  {formatMonthKey(m.monthKey)}
                </option>
              ))}
            </select>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <div>
              {isEditing && onDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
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
