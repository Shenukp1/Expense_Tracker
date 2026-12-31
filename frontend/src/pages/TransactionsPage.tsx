// The purpose of this file is to render the dedicated Transactions page with search, filter, add, edit, and delete flows synced with AppShell trackers.

import { useState } from "react";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "../api/trackers";
import { useAppShell } from "../components/AppShell";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "../components/AddTransactionModal";
import { TransactionSearchPanel } from "../components/TransactionSearchPanel";
import { useAuth } from "../context/AuthContext";
import {
  BudgetTransaction,
  MonthlyBudgetTracker,
  sortTrackersChronologically,
} from "../types/monthlyBudgets";

export const TransactionsPage = () => {
  const { user } = useAuth();
  const {
    trackers,
    categories,
    isTrackersLoading,
    trackersError,
    refreshTrackers,
    transactionsVersion,
    bumpTransactionsVersion,
    openCreator,
  } = useAppShell();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<BudgetTransaction | null>(null);

  const currencyCode = user?.currencyCode ?? "USD";
  const sortedTrackers = sortTrackersChronologically(trackers);

  const findOwningTracker = (
    tx: BudgetTransaction,
  ): MonthlyBudgetTracker | undefined =>
    sortedTrackers.find((t) =>
      t.months.some(
        (m) =>
          (tx.monthAllocationId && m.id === tx.monthAllocationId) ||
          (tx.monthKey && m.monthKey === tx.monthKey),
      ),
    ) ?? sortedTrackers[0];

  const resolveMonthAllocationId = (
    payload: TransactionFormPayload,
  ): string | undefined => {
    if (payload.targetMonthAllocationId) {
      return payload.targetMonthAllocationId;
    }

    for (const tracker of sortedTrackers) {
      if (payload.targetTrackerId && tracker.id !== payload.targetTrackerId) {
        continue;
      }
      const match = tracker.months.find(
        (m) => m.monthKey === payload.targetMonthKey,
      );
      if (match?.id) {
        return match.id;
      }
    }

    return undefined;
  };

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Reload all trackers and bump transactionsVersion after every mutation so signed
  // rollover on /budgets and search results on /transactions stay synchronized.
  const handleSaveTx = async (
    payload: TransactionFormPayload,
    existingId?: string,
  ) => {
    const requestPayload = {
      monthAllocationId: resolveMonthAllocationId(payload),
      monthKey: payload.targetMonthKey,
      categoryId: payload.categoryId,
      name: payload.name,
      amount: payload.amount,
      type: payload.type,
      occurredOn: payload.occurredOn,
      notes: payload.notes,
    };

    if (existingId) {
      await updateTransaction(existingId, requestPayload);
    } else {
      await createTransaction(requestPayload);
    }

    await refreshTrackers();
    bumpTransactionsVersion();
    setIsAddOpen(false);
    setEditingTx(null);
  };

  const handleDeleteTx = async (txId: string) => {
    await deleteTransaction(txId);
    await refreshTrackers();
    bumpTransactionsVersion();
    setEditingTx(null);
  };

  const activeOwner = editingTx
    ? findOwningTracker(editingTx)
    : (sortedTrackers[0] ?? undefined);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
            Transactions.
          </h1>
          <p className="text-xs sm:text-sm text-text-muted">
            Search, filter, and manage transactions across all budget trackers
          </p>
        </div>

        {sortedTrackers.length > 0 && (
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="min-h-11 px-4 py-2.5 rounded-lg bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text text-accent-fg text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            + Add Transaction
          </button>
        )}
      </header>

      <main className="flex flex-col gap-4">
        {trackersError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-danger-soft border border-danger-border text-danger text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2"
          >
            <span>{trackersError}</span>
            <button
              type="button"
              onClick={() => void refreshTrackers().catch(() => undefined)}
              className="min-h-9 px-3.5 py-1 text-xs font-medium bg-surface text-danger border border-danger-border rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
            >
              Retry
            </button>
          </div>
        )}

        {isTrackersLoading && sortedTrackers.length === 0 ? (
          <div
            role="status"
            className="bg-surface border border-border rounded-xl p-5 flex flex-col gap-4 animate-pulse"
          >
            <span className="sr-only">Loading transactions…</span>
            <div className="h-5 w-36 rounded-md bg-surface-subtle" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[0, 1, 2, 3, 4, 5].map((slot) => (
                <div
                  key={slot}
                  className="h-11 rounded-lg bg-surface-subtle"
                />
              ))}
            </div>
            <div className="h-24 rounded-xl bg-surface-subtle" />
          </div>
        ) : sortedTrackers.length === 0 ? (
          <section className="bg-surface border border-border rounded-xl p-8 text-center flex flex-col items-center gap-4">
            <p className="text-sm text-text-muted max-w-sm">
              No budget trackers yet. Create a budget tracker first to start
              recording transactions.
            </p>
            <button
              type="button"
              onClick={openCreator}
              className="min-h-11 px-5 py-2.5 bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text text-accent-fg text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              + Add Budget Tracker
            </button>
          </section>
        ) : (
          <TransactionSearchPanel
            categories={categories}
            currencyCode={currencyCode}
            refreshKey={transactionsVersion}
            onEditTransaction={(tx) => setEditingTx(tx)}
            onDeleteTransaction={(tx) => handleDeleteTx(tx.id)}
          />
        )}
      </main>

      {(isAddOpen || editingTx !== null) && activeOwner && (
        <AddTransactionModal
          isOpen
          trackers={sortedTrackers}
          selectedTrackerId={activeOwner.id}
          months={activeOwner.months}
          defaultMonthKey={editingTx?.monthKey ?? activeOwner.startMonthKey}
          initialTransaction={editingTx}
          categories={categories}
          currencyCode={currencyCode}
          onClose={() => {
            setIsAddOpen(false);
            setEditingTx(null);
          }}
          onSubmit={handleSaveTx}
          onDelete={(id) => handleDeleteTx(id)}
        />
      )}
    </div>
  );
};

export default TransactionsPage;
