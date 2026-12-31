// The purpose of this file is to display a tracker's per-month budget cards,
// rollover breakdowns, and collapsible transaction lists with add/edit/delete flows.

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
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
  const headingId = useId();
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>(
    {},
  );
  const [activeModal, setActiveModal] = useState<ActiveModalState | null>(null);

  useEffect(() => {
    if (!isOpen || !tracker || activeModal !== null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, tracker, activeModal, onClose]);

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

  const modalContent = (
    <div className="fixed inset-0 z-50 flex flex-col sm:items-center sm:justify-center bg-canvas sm:bg-black/75 sm:backdrop-blur-[2px] sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="w-full h-full sm:h-auto sm:max-w-2xl sm:max-h-[85vh] bg-canvas sm:bg-surface sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl flex flex-col overflow-hidden animate-surface-in"
      >
        {/* Sticky top header */}
        <div className="sticky top-0 z-10 pt-safe sm:pt-4 px-4 sm:px-5 pb-4 bg-bar border-b border-border flex items-center sm:flex-row-reverse justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text sm:text-text-muted hover:text-text hover:bg-surface-subtle transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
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
            <h2
              id={headingId}
              className="text-lg sm:text-xl font-semibold text-text leading-tight truncate"
            >
              Monthly Transactions
            </h2>
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-text-muted truncate">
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
                className="p-4 sm:p-5 rounded-xl border border-border bg-surface flex flex-col gap-3.5"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1 min-w-0">
                    <h3 className="text-base font-semibold text-text leading-tight">
                      {monthLabel}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted font-mono tabular-nums">
                      <span>
                        Budget{" "}
                        <span className="text-sm font-medium text-text">
                          {formatCurrency(m.budget, currencyCode)}
                        </span>
                      </span>
                      {hasRollover && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              rolloverIn > 0
                                ? "text-positive font-medium"
                                : "text-danger font-medium"
                            }
                          >
                            {rolloverIn > 0 ? "+" : ""}
                            {formatCurrency(rolloverIn, currencyCode)} rollover
                          </span>
                          <span aria-hidden="true">→</span>
                          <span>
                            Effective{" "}
                            <span className="text-sm font-medium text-text">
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
                    className="min-h-10 px-4 py-2 text-xs font-semibold text-accent-fg bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text rounded-lg transition-colors cursor-pointer shrink-0"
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
                        ? "bg-danger-soft ring-1 ring-inset ring-danger-border"
                        : "bg-surface-subtle border border-border"
                    }`}
                  >
                    <div
                      style={{ width: `${percentRemaining}%` }}
                      className={`h-full rounded-full transition-all ${
                        isOverBudget ? "bg-danger" : "bg-positive"
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                    <span className="text-text-muted">
                      {formatCurrency(netUsed, currencyCode)} used
                    </span>
                    <span
                      className={`font-medium ${
                        isOverBudget ? "text-danger" : "text-text-muted"
                      }`}
                    >
                      {formatCurrency(remaining, currencyCode)} remaining
                    </span>
                  </div>
                </div>

                {/* Collapsible Transactions List */}
                {m.transactions.length > 0 && (
                  <div className="flex flex-col gap-2.5 pt-3 border-t border-border">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleMonth(m.monthKey)}
                      className="flex items-center justify-between w-full min-h-10 px-1 text-xs font-medium text-text-muted hover:text-text transition-colors cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
                    >
                      <span>
                        {isExpanded
                          ? `Hide transactions (${m.transactions.length})`
                          : `Show transactions (${m.transactions.length})`}
                      </span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`w-4 h-4 text-text-faint transition-transform duration-150 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      >
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>

                    {isExpanded && (
                      <ul className="rounded-xl border border-border bg-surface-row divide-y divide-border overflow-hidden">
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
                                className="w-full min-h-12 px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-text"
                              >
                                <span className="flex items-start gap-2.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className={`w-2 h-2 rounded-full shrink-0 translate-y-1.5 ${
                                      isDeposit ? "bg-positive" : "bg-danger"
                                    }`}
                                  />
                                  <span className="flex flex-col gap-0.5 min-w-0">
                                    <span className="text-sm font-medium text-text truncate">
                                      {tx.name}
                                    </span>
                                    {(tx.occurredOn ||
                                      tx.categoryName ||
                                      tx.notes) && (
                                      <span className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-text-muted tabular-nums">
                                        {tx.occurredOn && (
                                          <span>{tx.occurredOn}</span>
                                        )}
                                        {tx.categoryName && (
                                          <span className="font-sans rounded-md bg-surface-subtle border border-border px-2 py-0.5 text-accent-text">
                                            {tx.categoryName}
                                          </span>
                                        )}
                                        {tx.notes && (
                                          <span className="font-sans truncate max-w-48">
                                            {tx.notes}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`font-mono text-sm sm:text-base font-medium tabular-nums ${
                                      isDeposit
                                        ? "text-positive"
                                        : "text-danger"
                                    }`}
                                  >
                                    {isDeposit
                                      ? `+${formatCurrency(tx.amount, currencyCode)}`
                                      : `-${formatCurrency(tx.amount, currencyCode)}`}
                                  </span>
                                  <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth={1.75}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="w-4 h-4 text-text-faint shrink-0"
                                  >
                                    <path d="M9 18l6-6-6-6" />
                                  </svg>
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

  return typeof document === "undefined"
    ? modalContent
    : createPortal(modalContent, document.body);
};
