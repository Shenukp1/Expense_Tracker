// The purpose of this file is to coordinate the tracker card grid, create/edit/
// transaction modals, and API refreshes for the Monthly Budgets section.

import { useState } from "react";
import type { CurrencyCode } from "../api/auth";
import type { CategoryDto } from "../api/categories";
import {
  createTracker,
  createTransaction,
  deleteTracker,
  deleteTransaction,
  getTrackers,
  toSaveTrackerPayload,
  updateTracker,
  updateTransaction,
} from "../api/trackers";
import {
  MonthlyBudgetTracker,
  sortTrackersChronologically,
} from "../types/monthlyBudgets";
import { AddMonthlyTransactions } from "./AddMonthlyTransactions";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "./AddTransactionModal";
import { MonthlyBudgetCreatorModal } from "./MonthlyBudgetCreatorModal";
import { MonthlyBudgetEditorModal } from "./MonthlyBudgetEditorModal";
import { MonthlyBudgetTrackerCard } from "./ui/MonthlyBudgetTrackerCard";

export interface MonthlyBudgetsSectionProps {
  trackers?: MonthlyBudgetTracker[];
  onTrackersChange?: React.Dispatch<
    React.SetStateAction<MonthlyBudgetTracker[]>
  >;
  categories?: CategoryDto[];
  currencyCode?: CurrencyCode;
  isLoading?: boolean;
  loadError?: string | null;
  onRefreshTrackers?: () => Promise<void>;
  onDataChanged?: () => void;
  hideHeaderAction?: boolean;
  isCreatorOpen?: boolean;
  onCreatorOpenChange?: (open: boolean) => void;
  isQuickAddTransactionOpen?: boolean;
  onQuickAddTransactionOpenChange?: (open: boolean) => void;
}

export const MonthlyBudgetsSection = ({
  trackers: controlledTrackers,
  onTrackersChange,
  categories = [],
  currencyCode = "USD",
  isLoading = false,
  loadError = null,
  onRefreshTrackers,
  onDataChanged,
  hideHeaderAction = false,
  isCreatorOpen: controlledCreatorOpen,
  onCreatorOpenChange,
  isQuickAddTransactionOpen: controlledQuickAddOpen,
  onQuickAddTransactionOpenChange,
}: MonthlyBudgetsSectionProps = {}) => {
  const [internalTrackers, setInternalTrackers] = useState<
    MonthlyBudgetTracker[]
  >([]);
  const [internalCreatorOpen, setInternalCreatorOpen] = useState(false);
  const [internalQuickAddOpen, setInternalQuickAddOpen] = useState(false);
  const [editingTrackerId, setEditingTrackerId] = useState<string | null>(null);
  const [transactionsTrackerId, setTransactionsTrackerId] = useState<
    string | null
  >(null);

  const trackers = controlledTrackers ?? internalTrackers;
  const sortedTrackers = sortTrackersChronologically(trackers);
  const updateTrackers = onTrackersChange ?? setInternalTrackers;

  const isCreatorOpen = controlledCreatorOpen ?? internalCreatorOpen;
  const setCreatorOpen = onCreatorOpenChange ?? setInternalCreatorOpen;

  const isQuickAddTransactionOpen =
    controlledQuickAddOpen ?? internalQuickAddOpen;
  const setQuickAddTransactionOpen =
    onQuickAddTransactionOpenChange ?? setInternalQuickAddOpen;

  const editingTracker =
    editingTrackerId !== null
      ? (trackers.find((t) => t.id === editingTrackerId) ?? null)
      : null;

  const transactionsTracker =
    transactionsTrackerId !== null
      ? (trackers.find((t) => t.id === transactionsTrackerId) ?? null)
      : null;

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Reload all trackers after every mutation instead of patching one card locally,
  // because editing one month or transaction can shift signed rollover on later cards.
  const syncTrackers = async () => {
    if (onRefreshTrackers) {
      await onRefreshTrackers();
    } else {
      const fresh = await getTrackers();
      updateTrackers(sortTrackersChronologically(fresh));
    }
    onDataChanged?.();
  };

  const handleCreateTracker = async (tracker: MonthlyBudgetTracker) => {
    await createTracker(toSaveTrackerPayload(tracker));
    await syncTrackers();
  };

  const handleSaveTracker = async (updatedTracker: MonthlyBudgetTracker) => {
    await updateTracker(updatedTracker.id, toSaveTrackerPayload(updatedTracker));
    await syncTrackers();
  };

  const handleDeleteTracker = async (trackerId: string) => {
    await deleteTracker(trackerId);
    await syncTrackers();
  };

  // Fall back to matching by monthKey if a local month object has no server id yet.
  const resolveMonthAllocationId = (
    payload: TransactionFormPayload,
  ): string | undefined => {
    if (payload.targetMonthAllocationId) {
      return payload.targetMonthAllocationId;
    }

    for (const tracker of trackers) {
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

  const handleSaveTransaction = async (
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

    await syncTrackers();
  };

  const handleDeleteTransaction = async (existingId: string) => {
    await deleteTransaction(existingId);
    await syncTrackers();
  };

  const handleQuickAddTransaction = async (payload: TransactionFormPayload) => {
    await handleSaveTransaction(payload);
    setQuickAddTransactionOpen(false);
  };

  const defaultQuickTracker = sortedTrackers[0] ?? null;

  return (
    <section aria-label="Monthly budgets" className="flex flex-col gap-4">
      {loadError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger-soft border border-danger-border text-danger text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2"
        >
          <span>{loadError}</span>
          {onRefreshTrackers && (
            <button
              type="button"
              onClick={() => void onRefreshTrackers().catch(() => undefined)}
              className="min-h-9 px-3.5 py-1 text-xs font-medium bg-surface text-danger border border-danger-border rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {isLoading && sortedTrackers.length === 0 ? (
        <div role="status" className="flex flex-col gap-4">
          <span className="sr-only">Loading monthly budgets…</span>
          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
            aria-hidden="true"
          >
            {[0, 1].map((slot) => (
              <div
                key={slot}
                className="bg-surface border border-border rounded-xl p-5 flex flex-col gap-4 animate-pulse"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="h-3.5 w-32 rounded-md bg-surface-subtle" />
                  <div className="h-9 w-14 rounded-lg bg-surface-subtle" />
                </div>
                <div className="h-9 w-40 rounded-md bg-surface-subtle" />
                <div className="h-2 w-full rounded-full bg-surface-subtle" />
                <div className="flex items-center justify-between gap-2">
                  <div className="h-3 w-20 rounded-md bg-surface-subtle" />
                  <div className="h-3 w-24 rounded-md bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : sortedTrackers.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-8 text-center flex flex-col items-center gap-4">
          <p className="text-sm text-text-muted max-w-sm">
            No monthly budget trackers yet. Create one to plan your spending
            horizon across one or more months.
          </p>
          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="min-h-11 px-5 py-2.5 bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text text-accent-fg text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            + Add Budget Tracker
          </button>
        </div>
      ) : (
        <>
          {!hideHeaderAction && (
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-mono uppercase tracking-widest text-xs font-medium text-text-muted">
                Active trackers
              </h2>
              <button
                type="button"
                onClick={() => setCreatorOpen(true)}
                className="min-h-10 px-4 py-1.5 text-xs font-medium text-text bg-surface-subtle hover:bg-border/60 active:scale-[0.99] border border-border-strong rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
              >
                + Add Budget Tracker
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedTrackers.map((tracker) => (
              <MonthlyBudgetTrackerCard
                key={tracker.id}
                tracker={tracker}
                currencyCode={currencyCode}
                onEdit={(t) => setEditingTrackerId(t.id)}
                onAddTransactions={(t) => setTransactionsTrackerId(t.id)}
              />
            ))}
          </div>
        </>
      )}

      <MonthlyBudgetCreatorModal
        isOpen={isCreatorOpen}
        existingTrackers={sortedTrackers}
        currencyCode={currencyCode}
        onClose={() => setCreatorOpen(false)}
        onCreate={handleCreateTracker}
      />

      <MonthlyBudgetEditorModal
        isOpen={editingTracker !== null}
        tracker={editingTracker}
        existingTrackers={sortedTrackers}
        currencyCode={currencyCode}
        onClose={() => setEditingTrackerId(null)}
        onSave={handleSaveTracker}
        onDelete={handleDeleteTracker}
      />

      <AddMonthlyTransactions
        isOpen={transactionsTracker !== null}
        tracker={transactionsTracker}
        categories={categories}
        currencyCode={currencyCode}
        onClose={() => setTransactionsTrackerId(null)}
        onUpdateTracker={(updated) => {
          updateTrackers((prev) =>
            sortTrackersChronologically(
              prev.map((t) => (t.id === updated.id ? updated : t)),
            ),
          );
        }}
        onSaveTransaction={handleSaveTransaction}
        onDeleteTransaction={handleDeleteTransaction}
      />

      {isQuickAddTransactionOpen && defaultQuickTracker && (
        <AddTransactionModal
          isOpen
          trackers={sortedTrackers}
          selectedTrackerId={defaultQuickTracker.id}
          months={defaultQuickTracker.months}
          defaultMonthKey={defaultQuickTracker.startMonthKey}
          categories={categories}
          currencyCode={currencyCode}
          onClose={() => setQuickAddTransactionOpen(false)}
          onSubmit={handleQuickAddTransaction}
        />
      )}
    </section>
  );
};
