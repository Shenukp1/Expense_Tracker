import { useState } from "react";
import {
  BudgetTransaction,
  MonthlyBudgetTracker,
  formatMonthKey,
} from "../types/monthlyBudgets";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "./AddTransactionModal";

export interface AddMonthlyTransactionsProps {
  isOpen: boolean;
  tracker: MonthlyBudgetTracker | null;
  onClose: () => void;
  onUpdateTracker: (updatedTracker: MonthlyBudgetTracker) => void;
}

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);

interface ActiveModalState {
  defaultMonthKey: string;
  initialTransaction: BudgetTransaction | null;
}

export const AddMonthlyTransactions = ({
  isOpen,
  tracker,
  onClose,
  onUpdateTracker,
}: AddMonthlyTransactionsProps) => {
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>(
    {},
  );
  const [activeModal, setActiveModal] = useState<ActiveModalState | null>(null);

  if (!isOpen || !tracker) return null;

  const rangeLabel =
    tracker.startMonthKey === tracker.endMonthKey
      ? formatMonthKey(tracker.startMonthKey)
      : `${formatMonthKey(tracker.startMonthKey)} – ${formatMonthKey(tracker.endMonthKey)}`;

  const toggleMonth = (monthKey: string) => {
    setExpandedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

  // TODO(security): Validate transaction payloads server-side once persisted to backend API
  const handleSubmitTransaction = (
    payload: TransactionFormPayload,
    existingId?: string,
  ) => {
    const sourceMonthKey =
      activeModal?.defaultMonthKey ?? payload.targetMonthKey;

    const updatedMonths = tracker.months.map((month) => {
      if (!existingId) {
        if (month.monthKey === payload.targetMonthKey) {
          return {
            ...month,
            transactions: [
              ...month.transactions,
              {
                id: crypto.randomUUID(),
                name: payload.name,
                amount: payload.amount,
                type: payload.type,
              },
            ],
          };
        }
        return month;
      }

      if (payload.targetMonthKey === sourceMonthKey) {
        if (month.monthKey === sourceMonthKey) {
          return {
            ...month,
            transactions: month.transactions.map((tx) =>
              tx.id === existingId
                ? {
                    ...tx,
                    name: payload.name,
                    amount: payload.amount,
                    type: payload.type,
                  }
                : tx,
            ),
          };
        }
        return month;
      }

      if (month.monthKey === sourceMonthKey) {
        return {
          ...month,
          transactions: month.transactions.filter((tx) => tx.id !== existingId),
        };
      }

      if (month.monthKey === payload.targetMonthKey) {
        return {
          ...month,
          transactions: [
            ...month.transactions,
            {
              id: existingId,
              name: payload.name,
              amount: payload.amount,
              type: payload.type,
            },
          ],
        };
      }

      return month;
    });

    setExpandedMonths((prev) => ({
      ...prev,
      [payload.targetMonthKey]: true,
    }));

    onUpdateTracker({
      ...tracker,
      months: updatedMonths,
    });

    setActiveModal(null);
  };

  const handleDeleteTransaction = (
    existingId: string,
    sourceMonthKey: string,
  ) => {
    const updatedMonths = tracker.months.map((month) => {
      if (month.monthKey !== sourceMonthKey) return month;
      return {
        ...month,
        transactions: month.transactions.filter((tx) => tx.id !== existingId),
      };
    });

    onUpdateTracker({
      ...tracker,
      months: updatedMonths,
    });

    setActiveModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-base font-semibold text-slate-800">
              Monthly Transactions
            </h3>
            <p className="text-xs text-slate-500">{rangeLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Month Cards */}
        <div className="p-5 flex flex-col gap-4 overflow-y-auto">
          {tracker.months.map((m) => {
            const monthLabel = formatMonthKey(m.monthKey);
            const expenses = m.transactions
              .filter((tx) => tx.type === "expense")
              .reduce((sum, tx) => sum + tx.amount, 0);
            const deposits = m.transactions
              .filter((tx) => tx.type === "deposit")
              .reduce((sum, tx) => sum + tx.amount, 0);

            const netUsed = Math.max(0, expenses - deposits);
            const remaining = m.budget - expenses + deposits;
            const percentUsed =
              m.budget > 0
                ? Math.min(100, Math.round((netUsed / m.budget) * 100))
                : 0;
            const isOverBudget = expenses - deposits > m.budget;
            const isExpanded = Boolean(expandedMonths[m.monthKey]);

            return (
              <div
                key={m.monthKey}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-3"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h4 className="text-sm font-semibold text-slate-800">
                      {monthLabel}
                    </h4>
                    <p className="text-xs text-slate-500">
                      Total Budget:{" "}
                      <span className="font-semibold text-slate-700">
                        {formatCurrency(m.budget)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Add transactions for ${monthLabel}`}
                    onClick={() =>
                      setActiveModal({
                        defaultMonthKey: m.monthKey,
                        initialTransaction: null,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer shrink-0"
                  >
                    Add transactions
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="flex flex-col gap-1.5">
                  <div
                    role="progressbar"
                    aria-label={`${monthLabel} budget usage`}
                    aria-valuenow={percentUsed}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden"
                  >
                    <div
                      style={{ width: `${percentUsed}%` }}
                      className={`h-full rounded-full transition-all ${
                        isOverBudget ? "bg-rose-500" : "bg-indigo-600"
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      {formatCurrency(netUsed)} used
                    </span>
                    <span
                      className={`font-medium ${
                        isOverBudget ? "text-rose-600" : "text-slate-600"
                      }`}
                    >
                      {formatCurrency(remaining)} remaining
                    </span>
                  </div>
                </div>

                {/* Toggle Dropdown */}
                {m.transactions.length > 0 && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleMonth(m.monthKey)}
                      className="flex items-center justify-between w-full text-xs font-semibold text-slate-700 hover:text-indigo-600 py-1 cursor-pointer"
                    >
                      <span>
                        {isExpanded
                          ? `Hide transactions (${m.transactions.length})`
                          : `Show transactions (${m.transactions.length})`}
                      </span>
                      <span aria-hidden="true">{isExpanded ? "▲" : "▼"}</span>
                    </button>

                    {isExpanded && (
                      <ul className="flex flex-col gap-2">
                        {m.transactions.map((tx) => {
                          const isDeposit = tx.type === "deposit";
                          return (
                            <li
                              key={tx.id}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white border border-slate-200"
                            >
                              <span className="text-xs font-medium text-slate-800 truncate">
                                {tx.name}
                              </span>
                              <div className="flex items-center gap-3 shrink-0">
                                <span
                                  className={`text-xs font-semibold ${
                                    isDeposit
                                      ? "text-emerald-600"
                                      : "text-rose-600"
                                  }`}
                                >
                                  {isDeposit
                                    ? `+${formatCurrency(tx.amount)}`
                                    : `-${formatCurrency(tx.amount)}`}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Edit ${tx.name}`}
                                  onClick={() =>
                                    setActiveModal({
                                      defaultMonthKey: m.monthKey,
                                      initialTransaction: tx,
                                    })
                                  }
                                  className="px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                                >
                                  Edit
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <AddTransactionModal
        isOpen={Boolean(activeModal)}
        months={tracker.months}
        defaultMonthKey={activeModal?.defaultMonthKey ?? tracker.startMonthKey}
        initialTransaction={activeModal?.initialTransaction ?? null}
        onClose={() => setActiveModal(null)}
        onSubmit={handleSubmitTransaction}
        onDelete={handleDeleteTransaction}
      />
    </div>
  );
};
