// The purpose of this file is to render the Monthly Budgets page (standalone or embedded inside AppShell) along with transaction search and edit modals.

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
import { CsvImportExportModal } from "../components/CsvImportExportModal";
import { MonthlyBudgetsSection } from "../components/MonthlyBudgetsSection";
import { TransactionSearchPanel } from "../components/TransactionSearchPanel";
import { BottomDock, BottomDockTab } from "../components/ui/BottomDock";
import {
  BudgetTransaction,
  MonthlyBudgetTracker,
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
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);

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

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Reload all trackers and bump searchRefreshKey after mutations so signed
  // rollover across cards and the search results list stay synchronized.
  const syncTrackers = async () => {
    if (onRefreshTrackers) {
      await onRefreshTrackers();
    } else {
      const fresh = await getTrackers();
      setTrackers(fresh);
    }
    setSearchRefreshKey((k) => k + 1);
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
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          {!embedded && (
            <span className="font-serif italic text-sm text-stone-muted">
              budget tracker
            </span>
          )}
          <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            Monthly Budgets.
          </h1>
          <p className="text-xs sm:text-sm text-stone-muted">
            {budgetsSummary}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCsvModalOpen(true)}
          className="min-h-10 px-4 py-2 rounded-full border border-sand bg-ivory hover:bg-cream-subtle text-ink-soft text-xs font-medium transition-colors cursor-pointer"
        >
          Import / Export CSV
        </button>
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
          onDataChanged={() => setSearchRefreshKey((k) => k + 1)}
          isCreatorOpen={isCreatorOpen}
          onCreatorOpenChange={setIsCreatorOpen}
          isQuickAddTransactionOpen={isQuickTxOpen}
          onQuickAddTransactionOpenChange={setIsQuickTxOpen}
        />

        {trackers.length > 0 && (
          <TransactionSearchPanel
            categories={categories}
            currencyCode={currencyCode}
            refreshKey={searchRefreshKey}
            onEditTransaction={(tx) => setEditingSearchTx(tx)}
            onDeleteTransaction={(tx) => handleDeleteSearchTx(tx.id)}
          />
        )}
      </main>

      {editingSearchTx && editingOwner && (
        <AddTransactionModal
          isOpen
          trackers={trackers}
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

      <CsvImportExportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        currencyCode={currencyCode}
        onImported={() => void syncTrackers()}
      />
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
    Exclude<BottomDockTab, "budgets">,
    { title: string; subtitle: string; cardTitle: string; body: string }
  > = {
    overview: {
      title: "Overview.",
      subtitle: "Monthly cash flow, upcoming commitments, and savings",
      cardTitle: "Cash-Flow Overview",
      body: "Net cash flow, spending breakdown, and savings progress will live here in Phase 5.",
    },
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
    <div className="min-h-dvh bg-cream text-ink font-sans flex justify-center pb-dock-safe">
      <div className="w-full max-w-4xl px-4 sm:px-6 lg:px-8 pt-safe flex flex-col gap-6">
        {activeTab === "budgets" ? (
          <div className="pt-3 sm:pt-6">{budgetsContent}</div>
        ) : (
          <div className="pt-3 sm:pt-6 flex flex-col gap-6">
            <header className="flex flex-col gap-1.5">
              <span className="font-serif italic text-sm text-stone-muted">
                budget tracker
              </span>
              <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
                {placeholderHeading[activeTab].title}
              </h1>
              <p className="text-xs sm:text-sm text-stone-muted">
                {placeholderHeading[activeTab].subtitle}
              </p>
            </header>

            <main>
              <section className="bg-ivory border border-sand rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
                <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                  Coming soon
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
                  {placeholderHeading[activeTab].cardTitle}
                </h2>
                <p className="text-sm text-stone-muted max-w-md">
                  {placeholderHeading[activeTab].body}
                </p>
              </section>
            </main>
          </div>
        )}
      </div>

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
