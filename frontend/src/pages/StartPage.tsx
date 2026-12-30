// The purpose of this file is to render the Monthly Budgets page, either standalone or embedded inside AppShell.

import { useState } from "react";
import type { CurrencyCode } from "../api/auth";
import { MonthlyBudgetsSection } from "../components/MonthlyBudgetsSection";
import { BottomDock, BottomDockTab } from "../components/ui/BottomDock";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";
import { formatCurrency } from "../utils/currency";

export interface StartPageProps {
  embedded?: boolean;
  trackers?: MonthlyBudgetTracker[];
  onTrackersChange?: React.Dispatch<
    React.SetStateAction<MonthlyBudgetTracker[]>
  >;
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

  const budgetsContent = (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        {!embedded && (
          <span className="font-serif italic text-sm text-stone-muted">
            budget tracker
          </span>
        )}
        <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          Monthly Budgets.
        </h1>
        <p className="text-xs sm:text-sm text-stone-muted">{budgetsSummary}</p>
      </header>

      <main>
        <MonthlyBudgetsSection
          trackers={trackers}
          onTrackersChange={setTrackers}
          isCreatorOpen={isCreatorOpen}
          onCreatorOpenChange={setIsCreatorOpen}
          isQuickAddTransactionOpen={isQuickTxOpen}
          onQuickAddTransactionOpenChange={setIsQuickTxOpen}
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
