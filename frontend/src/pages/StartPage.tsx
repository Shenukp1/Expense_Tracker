import { useState } from "react";
import { MonthlyBudgetsSection } from "../components/MonthlyBudgetsSection";
import { BottomDock, BottomDockTab } from "../components/ui/BottomDock";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);

const StartPage = () => {
  const [activeTab, setActiveTab] = useState<BottomDockTab>("budgets");
  const [trackers, setTrackers] = useState<MonthlyBudgetTracker[]>([]);
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [isQuickTxOpen, setIsQuickTxOpen] = useState(false);

  const totalBudgeted = trackers.reduce(
    (sum, tracker) =>
      sum + tracker.months.reduce((mSum, m) => mSum + m.budget, 0),
    0,
  );

  const budgetsSummary =
    trackers.length === 0
      ? "No active trackers yet"
      : `${trackers.length === 1 ? "1 active tracker" : `${trackers.length} active trackers`} · ${formatCurrency(totalBudgeted)} budgeted`;

  const handleAddMonthlyBudget = () => {
    setActiveTab("budgets");
    setIsCreatorOpen(true);
  };

  const handleAddTransaction = () => {
    if (trackers.length === 0) return;
    setActiveTab("budgets");
    setIsQuickTxOpen(true);
  };

  return (
    <div className="min-h-dvh bg-cream text-ink font-sans flex justify-center pb-dock-safe">
      <div className="w-full max-w-4xl px-4 sm:px-6 lg:px-8 pt-safe flex flex-col gap-6">
        <header className="pt-3 sm:pt-6 flex flex-col gap-1.5">
          <span className="font-serif italic text-sm text-stone-muted">
            budget tracker
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            {activeTab === "budgets" ? "Monthly Budgets." : "Recurring."}
          </h1>
          <p className="text-xs sm:text-sm text-stone-muted">
            {activeTab === "budgets"
              ? budgetsSummary
              : "Fixed commitments across your monthly horizon"}
          </p>
        </header>

        <main>
          {activeTab === "budgets" ? (
            <MonthlyBudgetsSection
              trackers={trackers}
              onTrackersChange={setTrackers}
              isCreatorOpen={isCreatorOpen}
              onCreatorOpenChange={setIsCreatorOpen}
              isQuickAddTransactionOpen={isQuickTxOpen}
              onQuickAddTransactionOpenChange={setIsQuickTxOpen}
            />
          ) : (
            <section className="bg-ivory border border-sand rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
              <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                Coming soon
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
                Recurring Commitments
              </h2>
              <p className="text-sm text-stone-muted max-w-md">
                Fixed bills, subscriptions, and scheduled payments will live
                here so you can see them alongside your monthly budgets.
              </p>
            </section>
          )}
        </main>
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
