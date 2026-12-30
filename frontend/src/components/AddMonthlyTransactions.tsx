// The purpose of this file is to display a tracker's per-month budget cards,
// rollover breakdowns, and collapsible transaction lists with add/edit/delete flows.

import { useState } from "react";
import type { CurrencyCode } from "../api/auth";
import type { CategoryDto } from "../api/categories";
import {
  BudgetTransaction,
  MonthlyBudgetTracker,
  formatMonthKey,
} from "../types/monthlyBudgets";
import { formatCurrency } from "../utils/currency";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "./AddTransactionModal";

export interface AddMonthlyTransactionsProps {
  isOpen: boolean;
  tracker: MonthlyBudgetTracker | null;
  categories?: CategoryDto[];
  currencyCode?: CurrencyCode;
  onClose: () => void;
  onUpdateTracker: (updatedTracker: MonthlyBudgetTracker) => void;
  onSaveTransaction?: (
    payload: TransactionFormPayload,
    existingId?: string,
  ) => Promise<void>;
  onDeleteTransaction?: (existingId: string) => Promise<void>;
}

interface ActiveModalState {
  defaultMonthKey: string;
  initialTransaction: BudgetTransaction | null;
}

export const AddMonthlyTransactions = ({
  isOpen,
  tracker,
  categories = [],
  currencyCode = "USD",
  onClose,
  onUpdateTracker,
  onSaveTransaction,
  onDeleteTransaction,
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

  const handleSubmitTransaction = async (
    payload: TransactionFormPayload,
    existingId?: string,
  ) => {
    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // When backed by the API, delegate straight to onSaveTransaction (which reloads
    // all trackers) instead of mutating local state so signed rollover stays accurate.
    if (onSaveTransaction) {
      await onSaveTransaction(payload, existingId);
      setExpandedMonths((prev) => ({
        ...prev,
        [payload.targetMonthKey]: true,
      }));
      setActiveModal(null);
      return;
    }

    const sourceMonthKey =
      activeModal?.defaultMonthKey ?? payload.targetMonthKey;
    const categoryName =
      categories.find((c) => c.id === payload.categoryId)?.name ?? null;

    const updatedMonths = tracker.months.map((month) => {
      const nextTx: BudgetTransaction = {
        id: existingId ?? crypto.randomUUID(),
        monthAllocationId: month.id,
        monthKey: payload.targetMonthKey,
        categoryId: payload.categoryId,
        categoryName,
        name: payload.name,
        amount: payload.amount,
        type: payload.type,
        occurredOn: payload.occurredOn,
        notes: payload.notes,
      };

      if (!existingId) {
        if (month.monthKey === payload.targetMonthKey) {
          return {
            ...month,
            transactions: [...month.transactions, nextTx],
          };
        }
        return month;
      }

      if (payload.targetMonthKey === sourceMonthKey) {
        if (month.monthKey === sourceMonthKey) {
          return {
            ...month,
            transactions: month.transactions.map((tx) =>
              tx.id === existingId ? nextTx : tx,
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
          transactions: [...month.transactions, nextTx],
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

  const handleDeleteTransaction = async (
    existingId: string,
    sourceMonthKey: string,
  ) => {
    if (onDeleteTransaction) {
      await onDeleteTransaction(existingId);
      setActiveModal(null);
      return;
    }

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
    <div className="fixed inset-0 z-50 flex flex-col sm:items-center sm:justify-center bg-cream sm:bg-ink/35 sm:backdrop-blur-[2px] sm:p-4">
      <div className="w-full h-full sm:h-auto sm:max-w-2xl sm:max-h-[85vh] bg-cream sm:bg-ivory sm:rounded-2xl sm:border sm:border-sand sm:shadow-xl flex flex-col overflow-hidden">
        {/* Sticky top header */}
        <div className="sticky top-0 z-10 pt-safe sm:pt-4 px-4 sm:px-5 pb-4 bg-ivory border-b border-sand flex items-center sm:flex-row-reverse justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-ink sm:text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer shrink-0"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5 sm:hidden"
            >
              <path d="M19 12H5" />
              <path d="M12 19l-7-7 7-7" />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5 hidden sm:block"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            <h3 className="font-serif text-xl text-ink leading-tight truncate">
              Monthly Transactions
            </h3>
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-muted truncate">
              {rangeLabel}
            </p>
          </div>
        </div>

        {/* Month Cards */}
        <div className="p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto flex-1 pb-safe">
          {tracker.months.map((m) => {
            const monthLabel = formatMonthKey(m.monthKey);
            // Prefer backend-computed totals when present; fall back to local sums for standalone tests.
            const expenses =
              typeof m.totalExpenses === "number"
                ? m.totalExpenses
                : m.transactions
                    .filter((tx) => tx.type === "expense")
                    .reduce((sum, tx) => sum + tx.amount, 0);
            const deposits =
              typeof m.totalDeposits === "number"
                ? m.totalDeposits
                : m.transactions
                    .filter((tx) => tx.type === "deposit")
                    .reduce((sum, tx) => sum + tx.amount, 0);

            const rolloverIn = m.rolloverIn ?? 0;
            const hasRollover = rolloverIn !== 0;
            const effectiveBudget =
              typeof m.effectiveBudget === "number"
                ? m.effectiveBudget
                : m.budget + rolloverIn;
            const netUsed = Math.max(0, expenses - deposits);
            const remaining =
              typeof m.endingBalance === "number"
                ? m.endingBalance
                : effectiveBudget - expenses + deposits;
            const isOverBudget = remaining < 0;
            const percentRemaining =
              effectiveBudget > 0
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      Math.round((remaining / effectiveBudget) * 100),
                    ),
                  )
                : 0;
            const isExpanded = Boolean(expandedMonths[m.monthKey]);

            return (
              <div
                key={m.monthKey}
                className="p-4 sm:p-5 rounded-2xl border border-sand bg-ivory flex flex-col gap-3.5"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1 min-w-0">
                    <h4 className="font-serif text-lg text-ink leading-tight">
                      {monthLabel}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-muted">
                      <span>
                        Budget{" "}
                        <span className="font-serif text-sm text-ink">
                          {formatCurrency(m.budget, currencyCode)}
                        </span>
                      </span>
                      {hasRollover && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              rolloverIn > 0
                                ? "text-olive font-medium"
                                : "text-terracotta font-medium"
                            }
                          >
                            {rolloverIn > 0 ? "+" : ""}
                            {formatCurrency(rolloverIn, currencyCode)} rollover
                          </span>
                          <span aria-hidden="true">→</span>
                          <span>
                            Effective{" "}
                            <span className="font-serif text-sm text-ink">
                              {formatCurrency(effectiveBudget, currencyCode)}
                            </span>
                          </span>
                        </>
                      )}
                    </div>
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
                    className="min-h-10 px-4 py-2 text-xs font-medium text-ivory bg-ink hover:bg-ink-soft rounded-full transition-colors cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="flex flex-col gap-1.5">
                  <div
                    role="progressbar"
                    aria-label={`${monthLabel} budget remaining`}
                    aria-valuenow={percentRemaining}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className={`w-full h-2 rounded-full overflow-hidden ${
                      isOverBudget
                        ? "bg-terracotta-soft ring-1 ring-inset ring-terracotta-border"
                        : "bg-sand"
                    }`}
                  >
                    <div
                      style={{ width: `${percentRemaining}%` }}
                      className={`h-full rounded-full transition-all ${
                        isOverBudget ? "bg-terracotta" : "bg-olive"
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-muted">
                      {formatCurrency(netUsed, currencyCode)} used
                    </span>
                    <span
                      className={`font-medium ${
                        isOverBudget ? "text-terracotta" : "text-stone-muted"
                      }`}
                    >
                      {formatCurrency(remaining, currencyCode)} remaining
                    </span>
                  </div>
                </div>

                {/* Collapsible Transactions List */}
                {m.transactions.length > 0 && (
                  <div className="flex flex-col gap-2.5 pt-3 border-t border-sand">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleMonth(m.monthKey)}
                      className="flex items-center justify-between w-full min-h-10 px-1 text-xs font-medium text-stone-muted hover:text-ink transition-colors cursor-pointer"
                    >
                      <span>
                        {isExpanded
                          ? `Hide transactions (${m.transactions.length})`
                          : `Show transactions (${m.transactions.length})`}
                      </span>
                      <span aria-hidden="true" className="text-stone-faint">
                        {isExpanded ? "▴" : "▾"}
                      </span>
                    </button>

                    {isExpanded && (
                      <ul className="rounded-xl border border-sand bg-white divide-y divide-sand overflow-hidden">
                        {m.transactions.map((tx) => {
                          const isDeposit = tx.type === "deposit";
                          return (
                            <li key={tx.id}>
                              <button
                                type="button"
                                aria-label={`Edit ${tx.name}`}
                                onClick={() =>
                                  setActiveModal({
                                    defaultMonthKey: m.monthKey,
                                    initialTransaction: tx,
                                  })
                                }
                                className="w-full min-h-12 px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-ivory transition-colors cursor-pointer"
                              >
                                <span className="flex items-start gap-2.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className={`w-2 h-2 rounded-full shrink-0 translate-y-1.5 ${
                                      isDeposit ? "bg-olive" : "bg-terracotta"
                                    }`}
                                  />
                                  <span className="flex flex-col gap-0.5 min-w-0">
                                    <span className="text-sm font-medium text-ink truncate">
                                      {tx.name}
                                    </span>
                                    {(tx.occurredOn ||
                                      tx.categoryName ||
                                      tx.notes) && (
                                      <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-muted">
                                        {tx.occurredOn && (
                                          <span>{tx.occurredOn}</span>
                                        )}
                                        {tx.categoryName && (
                                          <span className="rounded-full bg-cream-subtle border border-sand px-2 py-0.5 text-ink-soft">
                                            {tx.categoryName}
                                          </span>
                                        )}
                                        {tx.notes && (
                                          <span className="truncate max-w-48">
                                            {tx.notes}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`font-serif text-base ${
                                      isDeposit
                                        ? "text-olive"
                                        : "text-terracotta"
                                    }`}
                                  >
                                    {isDeposit
                                      ? `+${formatCurrency(tx.amount, currencyCode)}`
                                      : `-${formatCurrency(tx.amount, currencyCode)}`}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="text-stone-faint text-base leading-none"
                                  >
                                    ›
                                  </span>
                                </span>
                              </button>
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
        categories={categories}
        currencyCode={currencyCode}
        onClose={() => setActiveModal(null)}
        onSubmit={handleSubmitTransaction}
        onDelete={handleDeleteTransaction}
      />
    </div>
  );
};
