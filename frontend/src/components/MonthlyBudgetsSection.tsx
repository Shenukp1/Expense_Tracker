import { useState } from "react";
import { Card } from "./ui/Card";
import { MonthlyBudgetTrackerCard } from "./ui/MonthlyBudgetTrackerCard";
import { MonthlyBudgetCreatorModal } from "./MonthlyBudgetCreatorModal";
import { MonthlyBudgetEditorModal } from "./MonthlyBudgetEditorModal";
import { AddMonthlyTransactions } from "./AddMonthlyTransactions";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";

export const MonthlyBudgetsSection = () => {
  const [trackers, setTrackers] = useState<MonthlyBudgetTracker[]>([]);
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [editingTrackerId, setEditingTrackerId] = useState<string | null>(null);
  const [transactionsTrackerId, setTransactionsTrackerId] = useState<
    string | null
  >(null);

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
    setTrackers((prev) => [...prev, tracker]);
  };

  const handleReplaceTracker = (updatedTracker: MonthlyBudgetTracker) => {
    setTrackers((prev) =>
      prev.map((t) => (t.id === updatedTracker.id ? updatedTracker : t)),
    );
  };

  return (
    <>
      <Card
        title="Monthly Budgets"
        subtitle="Planned monthly horizon and available spending capacity"
        action={
          <button
            type="button"
            onClick={() => setIsCreatorOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            <span>+ Add Budget Tracker</span>
          </button>
        }
      >
        {trackers.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 text-center flex flex-col items-center gap-2">
            <p className="text-sm font-medium text-slate-600">
              No monthly budget trackers yet. Click + Add Budget Tracker to plan
              a multi-month horizon.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {trackers.map((tracker) => (
              <MonthlyBudgetTrackerCard
                key={tracker.id}
                tracker={tracker}
                onEdit={(t) => setEditingTrackerId(t.id)}
                onAddTransactions={(t) => setTransactionsTrackerId(t.id)}
              />
            ))}
          </div>
        )}
      </Card>

      <MonthlyBudgetCreatorModal
        isOpen={isCreatorOpen}
        onClose={() => setIsCreatorOpen(false)}
        onCreate={handleCreateTracker}
      />

      <MonthlyBudgetEditorModal
        isOpen={editingTracker !== null}
        tracker={editingTracker}
        onClose={() => setEditingTrackerId(null)}
        onSave={handleReplaceTracker}
      />

      <AddMonthlyTransactions
        isOpen={transactionsTracker !== null}
        tracker={transactionsTracker}
        onClose={() => setTransactionsTrackerId(null)}
        onUpdateTracker={handleReplaceTracker}
      />
    </>
  );
};
