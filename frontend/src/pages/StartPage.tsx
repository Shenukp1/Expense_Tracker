// The purpose of this file is to render the Monthly Budgets page (standalone or embedded inside AppShell), keeping budgets focused strictly on tracker cards and modals.

import { useState } from "react";
import type { CurrencyCode } from "../api/auth";
import type { CategoryDto } from "../api/categories";
import {
  deleteTransaction,
  getTrackers,
  updateTransaction,
} from "../api/trackers";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "../components/AddTransactionModal";
import { MonthlyBudgetsSection } from "../components/MonthlyBudgetsSection";
import { TransactionSearchPanel } from "../components/TransactionSearchPanel";
import { BottomDock, BottomDockTab } from "../components/ui/BottomDock";
import {
  BudgetTransaction,
  MonthlyBudgetTracker,
  sortTrackersChronologically,
} from "../types/monthlyBudgets";
import { formatCurrency } from "../utils/currency";

export interface StartPageProps {
  embedded?: boolean;
  trackers?: MonthlyBudgetTracker[];
  onTrackersChange?: React.Dispatch<
    React.SetStateAction<MonthlyBudgetTracker[]>
  >;
  categories?: CategoryDto[];
  isLoading?: boolean;
  loadError?: string | null;
  onRefreshTrackers?: () => Promise<void>;
  onDataChanged?: () => void;
  isCreatorOpen?: boolean;
  onCreatorOpenChange?: (open: boolean) => void;
  isQuickTxOpen?: boolean;
  onQuickTxOpenChange?: (open: boolean) => void;
  currencyCode?: CurrencyCode;
}

const StartPage = ({
  embedded = false,
  trackers: controlledTrackers,
  onTrackersChange,
  categories = [],
  isLoading = false,
  loadError = null,
  onRefreshTrackers,
  onDataChanged,
  isCreatorOpen: controlledCreatorOpen,
  onCreatorOpenChange,
  isQuickTxOpen: controlledQuickTxOpen,
  onQuickTxOpenChange,
  currencyCode = "USD",
}: StartPageProps = {}) => {
  const [activeTab, setActiveTab] = useState<BottomDockTab>("budgets");
  const [internalTrackers, setInternalTrackers] = useState<
    MonthlyBudgetTracker[]
  >([]);
  const [internalCreatorOpen, setInternalCreatorOpen] = useState(false);
  const [internalQuickTxOpen, setInternalQuickTxOpen] = useState(false);
  const [searchRefreshKey, setSearchRefreshKey] = useState(0);
  const [editingSearchTx, setEditingSearchTx] =
    useState<BudgetTransaction | null>(null);

  const trackers = controlledTrackers ?? internalTrackers;
  const setTrackers = onTrackersChange ?? setInternalTrackers;
  const isCreatorOpen = controlledCreatorOpen ?? internalCreatorOpen;
  const setIsCreatorOpen = onCreatorOpenChange ?? setInternalCreatorOpen;
  const isQuickTxOpen = controlledQuickTxOpen ?? internalQuickTxOpen;
  const setIsQuickTxOpen = onQuickTxOpenChange ?? setInternalQuickTxOpen;

  const totalBudgeted = trackers.reduce(
    (sum, tracker) =>
      sum + tracker.months.reduce((mSum, m) => mSum + m.budget, 0),
    0,
  );

  const budgetsSummary =
    trackers.length === 0
      ? "No active trackers yet"
      : `${trackers.length === 1 ? "1 active tracker" : `${trackers.length} active trackers`} · ${formatCurrency(totalBudgeted, currencyCode)} budgeted`;

  const handleDataChanged = () => {
    setSearchRefreshKey((k) => k + 1);
    onDataChanged?.();
  };

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Reload all trackers and bump searchRefreshKey after mutations so signed
  // rollover across cards and standalone search results stay synchronized.
  const syncTrackers = async () => {
    if (onRefreshTrackers) {
      await onRefreshTrackers();
    } else {
      const fresh = await getTrackers();
      setTrackers(fresh);
    }
    handleDataChanged();
  };

  const findOwningTracker = (
    tx: BudgetTransaction,
  ): MonthlyBudgetTracker | undefined =>
    trackers.find((t) =>
      t.months.some(
        (m) =>
          (tx.monthAllocationId && m.id === tx.monthAllocationId) ||
          (tx.monthKey && m.monthKey === tx.monthKey),
      ),
    ) ?? trackers[0];

  const handleSaveSearchTx = async (
    payload: TransactionFormPayload,
    existingId?: string,
  ) => {
    if (!existingId) return;
    await updateTransaction(existingId, {
      monthAllocationId: payload.targetMonthAllocationId,
      monthKey: payload.targetMonthKey,
      categoryId: payload.categoryId,
      name: payload.name,
      amount: payload.amount,
      type: payload.type,
      occurredOn: payload.occurredOn,
      notes: payload.notes,
    });
    await syncTrackers();
    setEditingSearchTx(null);
  };

  const handleDeleteSearchTx = async (txId: string) => {
    await deleteTransaction(txId);
    await syncTrackers();
    setEditingSearchTx(null);
  };

  const editingOwner = editingSearchTx
    ? findOwningTracker(editingSearchTx)
    : undefined;

  const budgetsContent = (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          {!embedded && (
            <div className="flex items-center gap-2 pb-1">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-accent shrink-0"
              />
              <span className="text-sm font-semibold tracking-tight text-text-soft">
                budget tracker
              </span>
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
            Monthly Budgets.
          </h1>
          <p className="font-mono text-xs sm:text-sm text-text-muted tabular-nums">
            {budgetsSummary}
          </p>
        </div>

        {trackers.length > 0 && (
          <button
            type="button"
            onClick={() => setIsCreatorOpen(true)}
            className="min-h-11 px-4 py-2.5 bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text text-accent-fg text-sm font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
          >
            + Add Budget Tracker
          </button>
        )}
      </header>

      <main className="flex flex-col gap-6">
        <MonthlyBudgetsSection
          trackers={trackers}
          onTrackersChange={setTrackers}
          categories={categories}
          currencyCode={currencyCode}
          isLoading={isLoading}
          loadError={loadError}
          onRefreshTrackers={onRefreshTrackers}
          onDataChanged={handleDataChanged}
          hideHeaderAction
          isCreatorOpen={isCreatorOpen}
          onCreatorOpenChange={setIsCreatorOpen}
          isQuickAddTransactionOpen={embedded ? false : isQuickTxOpen}
          onQuickAddTransactionOpenChange={
            embedded ? undefined : setIsQuickTxOpen
          }
        />
      </main>
    </div>
  );

  if (embedded) {
    return budgetsContent;
  }

  const handleAddMonthlyBudget = () => {
    setActiveTab("budgets");
    setIsCreatorOpen(true);
  };

  const handleAddTransaction = () => {
    if (trackers.length === 0) return;
    setActiveTab("budgets");
    setIsQuickTxOpen(true);
  };

  const placeholderHeading: Record<
    Exclude<BottomDockTab, "budgets" | "transactions">,
    { title: string; subtitle: string; cardTitle: string; body: string }
  > = {
    recurring: {
      title: "Recurring.",
      subtitle: "Fixed commitments across your monthly horizon",
      cardTitle: "Recurring Commitments",
      body: "Fixed bills, subscriptions, and scheduled payments will live here so you can see them alongside your monthly budgets.",
    },
    savings: {
      title: "Savings.",
      subtitle: "Goals and steady progress over time",
      cardTitle: "Savings Goals",
      body: "Target amounts, deposits, withdrawals, and recurring savings transfers will live here in Phase 4.",
    },
  };

  return (
    <div className="min-h-dvh bg-canvas text-text font-sans flex justify-center pb-dock-safe">
      <div className="w-full max-w-5xl px-4 sm:px-6 lg:px-8 pt-safe flex flex-col gap-6">
        {activeTab === "budgets" ? (
          <div className="pt-2 sm:pt-4">{budgetsContent}</div>
        ) : activeTab === "transactions" ? (
          <div className="pt-2 sm:pt-4 flex flex-col gap-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 pb-1">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-accent shrink-0"
                  />
                  <span className="text-sm font-semibold tracking-tight text-text-soft">
                    budget tracker
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
                  Transactions.
                </h1>
                <p className="text-xs sm:text-sm text-text-muted">
                  Search, filter, and manage transactions across all budget
                  trackers
                </p>
              </div>
              {trackers.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddTransaction}
                  className="min-h-11 px-4 py-2.5 bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text text-accent-fg text-sm font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  + Add Transaction
                </button>
              )}
            </header>
            <main>
              {trackers.length === 0 ? (
                <section className="bg-surface border border-border rounded-xl p-8 text-center flex flex-col items-center gap-4">
                  <p className="text-sm text-text-muted max-w-sm">
                    No budget trackers yet. Create a budget tracker first to
                    start recording transactions.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddMonthlyBudget}
                    className="min-h-11 px-5 py-2.5 bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text text-accent-fg text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    + Add Budget Tracker
                  </button>
                </section>
              ) : (
                <TransactionSearchPanel
                  categories={categories}
                  currencyCode={currencyCode}
                  refreshKey={searchRefreshKey}
                  onEditTransaction={(tx) => setEditingSearchTx(tx)}
                  onDeleteTransaction={(tx) => handleDeleteSearchTx(tx.id)}
                />
              )}
            </main>
          </div>
        ) : (
          <div className="pt-2 sm:pt-4 flex flex-col gap-6">
            <header className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 pb-1">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-accent shrink-0"
                />
                <span className="text-sm font-semibold tracking-tight text-text-soft">
                  budget tracker
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
                {placeholderHeading[activeTab].title}
              </h1>
              <p className="text-xs sm:text-sm text-text-muted">
                {placeholderHeading[activeTab].subtitle}
              </p>
            </header>

            <main>
              <section className="bg-surface border border-border rounded-xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-semibold text-text tracking-tight">
                  {placeholderHeading[activeTab].cardTitle}
                </h2>
                <p className="text-sm text-text-muted max-w-md">
                  {placeholderHeading[activeTab].body}
                </p>
                <span className="px-3 py-1 rounded-md bg-accent-soft border border-accent-border font-mono uppercase tracking-widest text-xs font-medium text-accent-text">
                  Coming soon
                </span>
              </section>
            </main>
          </div>
        )}
      </div>

      {editingSearchTx && editingOwner && (
        <AddTransactionModal
          isOpen
          trackers={sortTrackersChronologically(trackers)}
          selectedTrackerId={editingOwner.id}
          months={editingOwner.months}
          defaultMonthKey={
            editingSearchTx.monthKey ?? editingOwner.startMonthKey
          }
          initialTransaction={editingSearchTx}
          categories={categories}
          currencyCode={currencyCode}
          onClose={() => setEditingSearchTx(null)}
          onSubmit={handleSaveSearchTx}
          onDelete={(id) => handleDeleteSearchTx(id)}
        />
      )}

      <BottomDock
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasTrackers={trackers.length > 0}
        onAddMonthlyBudget={handleAddMonthlyBudget}
        onAddTransaction={handleAddTransaction}
      />
    </div>
  );
};

export default StartPage;
