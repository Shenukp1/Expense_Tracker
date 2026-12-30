import { useState } from "react";
import { MonthlyBudgetTrackerCard } from "./ui/MonthlyBudgetTrackerCard";
import { MonthlyBudgetCreatorModal } from "./MonthlyBudgetCreatorModal";
import { MonthlyBudgetEditorModal } from "./MonthlyBudgetEditorModal";
import { AddMonthlyTransactions } from "./AddMonthlyTransactions";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "./AddTransactionModal";
import {
  MonthlyBudgetTracker,
  getOverlappingMonthKeys,
  sortTrackersChronologically,
} from "../types/monthlyBudgets";

export interface MonthlyBudgetsSectionProps {
  trackers?: MonthlyBudgetTracker[];
  onTrackersChange?: React.Dispatch<
    React.SetStateAction<MonthlyBudgetTracker[]>
  >;
  isCreatorOpen?: boolean;
  onCreatorOpenChange?: (open: boolean) => void;
  isQuickAddTransactionOpen?: boolean;
  onQuickAddTransactionOpenChange?: (open: boolean) => void;
}

export const MonthlyBudgetsSection = ({
  trackers: controlledTrackers,
  onTrackersChange,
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

  // TODO(security): Validate and persist tracker mutations via backend API
  const handleCreateTracker = (tracker: MonthlyBudgetTracker) => {
    updateTrackers((prev) => {
      if (
        getOverlappingMonthKeys(
          tracker.startMonthKey,
          tracker.endMonthKey,
          prev,
        ).length > 0
      ) {
        return prev;
      }
      return sortTrackersChronologically([...prev, tracker]);
    });
  };

  const handleReplaceTracker = (updatedTracker: MonthlyBudgetTracker) => {
    updateTrackers((prev) => {
      if (
        getOverlappingMonthKeys(
          updatedTracker.startMonthKey,
          updatedTracker.endMonthKey,
          prev,
          updatedTracker.id,
        ).length > 0
      ) {
        return prev;
      }
      return sortTrackersChronologically(
        prev.map((t) => (t.id === updatedTracker.id ? updatedTracker : t)),
      );
    });
  };

  const handleQuickAddTransaction = (payload: TransactionFormPayload) => {
    const targetTrackerId = payload.targetTrackerId ?? trackers[0]?.id;
    if (!targetTrackerId) return;

    updateTrackers((prev) =>
      prev.map((tracker) => {
        if (tracker.id !== targetTrackerId) return tracker;
        return {
          ...tracker,
          months: tracker.months.map((month) => {
            if (month.monthKey !== payload.targetMonthKey) return month;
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
          }),
        };
      }),
    );

    setQuickAddTransactionOpen(false);
  };

  const defaultQuickTracker = sortedTrackers[0] ?? null;

  return (
    <section aria-label="Monthly budgets" className="flex flex-col gap-4">
      {sortedTrackers.length === 0 ? (
        <div className="bg-ivory border border-sand rounded-2xl p-8 text-center flex flex-col items-center gap-4">
          <p className="text-sm text-stone-muted max-w-sm">
            No monthly budget trackers yet. Create one to plan your spending
            horizon across one or more months.
          </p>
          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="min-h-11 px-5 py-2.5 bg-ink hover:bg-ink-soft text-ivory text-sm font-medium rounded-full transition-colors cursor-pointer"
          >
            + Add Budget Tracker
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
              Active trackers
            </span>
            <button
              type="button"
              onClick={() => setCreatorOpen(true)}
              className="min-h-10 px-4 py-1.5 text-xs font-medium text-ink-soft bg-ivory hover:bg-cream-subtle border border-sand rounded-full transition-colors cursor-pointer shrink-0"
            >
              + Add Budget Tracker
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedTrackers.map((tracker) => (
              <MonthlyBudgetTrackerCard
                key={tracker.id}
                tracker={tracker}
                onEdit={(t) => setEditingTrackerId(t.id)}
                onAddTransactions={(t) => setTransactionsTrackerId(t.id)}
              />
            ))}
          </div>
        </>
      )}

      <MonthlyBudgetCreatorModal
        isOpen={isCreatorOpen}
        existingTrackers={trackers}
        onClose={() => setCreatorOpen(false)}
        onCreate={handleCreateTracker}
      />

      <MonthlyBudgetEditorModal
        isOpen={editingTracker !== null}
        tracker={editingTracker}
        existingTrackers={trackers}
        onClose={() => setEditingTrackerId(null)}
        onSave={handleReplaceTracker}
      />

      <AddMonthlyTransactions
        isOpen={transactionsTracker !== null}
        tracker={transactionsTracker}
        onClose={() => setTransactionsTrackerId(null)}
        onUpdateTracker={handleReplaceTracker}
      />

      {isQuickAddTransactionOpen && defaultQuickTracker && (
        <AddTransactionModal
          isOpen
          trackers={sortedTrackers}
          selectedTrackerId={defaultQuickTracker.id}
          months={defaultQuickTracker.months}
          defaultMonthKey={defaultQuickTracker.startMonthKey}
          onClose={() => setQuickAddTransactionOpen(false)}
          onSubmit={handleQuickAddTransaction}
        />
      )}
    </section>
  );
};
