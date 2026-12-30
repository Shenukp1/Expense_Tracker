// The purpose of this file is to render the 4-tab navigation dock and floating quick-add menu.

import { useEffect, useState } from "react";

export type BottomDockTab = "overview" | "budgets" | "recurring" | "savings";

export interface BottomDockProps {
  activeTab: BottomDockTab | null;
  onTabChange: (tab: BottomDockTab) => void;
  hasTrackers: boolean;
  onAddMonthlyBudget: () => void;
  onAddTransaction: () => void;
  onAddRecurring?: () => void;
}

const navButtonClasses = (isActive: boolean) =>
  `min-h-11 px-1.5 sm:px-3 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
    isActive ? "text-ink" : "text-stone-muted hover:text-ink-soft"
  }`;

export const BottomDock = ({
  activeTab,
  onTabChange,
  hasTrackers,
  onAddMonthlyBudget,
  onAddTransaction,
  onAddRecurring,
}: BottomDockProps) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleTabClick = (tab: BottomDockTab) => {
    setIsOpen(false);
    onTabChange(tab);
  };

  const handleAddBudgetClick = () => {
    setIsOpen(false);
    onAddMonthlyBudget();
  };

  const handleAddTransactionClick = () => {
    if (!hasTrackers) return;
    setIsOpen(false);
    onAddTransaction();
  };

  const handleAddRecurringClick = () => {
    if (!onAddRecurring) return;
    setIsOpen(false);
    onAddRecurring();
  };

  return (
    <>
      {isOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-30 bg-ink/25 backdrop-blur-[2px]"
          />

          <div
            aria-label="Quick add menu"
            className="fixed inset-x-0 bottom-24 md:bottom-26 z-40 flex flex-col items-center gap-2.5 px-4 pointer-events-none"
          >
            <button
              type="button"
              onClick={handleAddBudgetClick}
              className="pointer-events-auto w-full max-w-xs bg-ivory border border-sand hover:border-sand-strong hover:bg-cream-subtle/60 shadow-md rounded-full px-3 py-2 flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-cream-subtle flex items-center justify-center text-ink-soft shrink-0">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-5 h-5"
                >
                  <rect x="3" y="4" width="18" height="17" rx="3" />
                  <path d="M8 2v4M16 2v4M3 10h18" />
                </svg>
              </span>
              <span className="text-sm font-medium text-ink">
                Add Monthly Budget
              </span>
            </button>

            <button
              type="button"
              disabled={!hasTrackers}
              onClick={handleAddTransactionClick}
              className={`pointer-events-auto w-full max-w-xs bg-ivory border border-sand shadow-md rounded-full px-3 py-2 flex items-center gap-3 text-left transition-colors ${
                hasTrackers
                  ? "hover:border-sand-strong hover:bg-cream-subtle/60 cursor-pointer"
                  : "opacity-75 cursor-not-allowed"
              }`}
            >
              <span className="w-10 h-10 rounded-full bg-cream-subtle flex items-center justify-center text-ink-soft shrink-0">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-5 h-5"
                >
                  <path d="M12 3v18M17 8.5c0-1.9-2.2-3.5-5-3.5s-5 1.6-5 3.5 2.2 3.5 5 3.5 5 1.6 5 3.5-2.2 3.5-5 3.5-5-1.6-5-3.5" />
                </svg>
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-medium text-ink">
                  Add Transaction
                </span>
                {!hasTrackers && (
                  <span className="text-[11px] text-stone-muted">
                    Create a budget first
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              disabled={!onAddRecurring}
              onClick={handleAddRecurringClick}
              className={`relative pointer-events-auto w-full max-w-xs bg-ivory border border-sand shadow-md rounded-full px-3 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                onAddRecurring
                  ? "hover:border-sand-strong hover:bg-cream-subtle/60 cursor-pointer"
                  : "opacity-75 cursor-not-allowed"
              }`}
            >
              <span className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-cream-subtle flex items-center justify-center text-ink-soft shrink-0">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-5 h-5"
                  >
                    <path d="M17 2l4 4-4 4" />
                    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                    <path d="M7 22l-4-4 4-4" />
                    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
                  </svg>
                </span>
                <span className="text-sm font-medium text-ink">
                  Add Recurring Payment
                </span>
              </span>
              {!onAddRecurring && (
                <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream-subtle text-stone-muted border border-sand shrink-0">
                  Soon
                </span>
              )}
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-ivory border-r border-b border-sand"
              />
            </button>
          </div>
        </>
      )}

      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-ivory/95 backdrop-blur-md border-t border-sand pb-safe pt-2 px-2 sm:px-4 md:inset-x-auto md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:rounded-full md:border md:border-sand md:shadow-lg md:px-6 md:py-2"
      >
        <div className="grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center gap-1 sm:gap-2 md:gap-4">
          <button
            type="button"
            onClick={() => handleTabClick("overview")}
            aria-current={activeTab === "overview" ? "page" : undefined}
            className={navButtonClasses(activeTab === "overview")}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={activeTab === "overview" ? "2" : "1.6"}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span className="uppercase tracking-wider sm:tracking-widest text-[9px] sm:text-[10px] font-medium">
              Overview
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabClick("budgets")}
            aria-current={activeTab === "budgets" ? "page" : undefined}
            className={navButtonClasses(activeTab === "budgets")}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={activeTab === "budgets" ? "2" : "1.6"}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M3 10h18M9 15h6" />
            </svg>
            <span className="uppercase tracking-wider sm:tracking-widest text-[9px] sm:text-[10px] font-medium">
              Budgets
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? "Close quick add menu" : "Open quick add menu"}
            aria-expanded={isOpen}
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-ink hover:bg-ink-soft text-ivory shadow-md flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`w-6 h-6 transition-transform duration-200 ${
                isOpen ? "rotate-45" : ""
              }`}
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => handleTabClick("recurring")}
            aria-current={activeTab === "recurring" ? "page" : undefined}
            className={navButtonClasses(activeTab === "recurring")}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={activeTab === "recurring" ? "2" : "1.6"}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <path d="M17 2l4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="M7 22l-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span className="uppercase tracking-wider sm:tracking-widest text-[9px] sm:text-[10px] font-medium">
              Recurring
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabClick("savings")}
            aria-current={activeTab === "savings" ? "page" : undefined}
            className={navButtonClasses(activeTab === "savings")}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={activeTab === "savings" ? "2" : "1.6"}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <ellipse cx="12" cy="6" rx="7" ry="2.5" />
              <path d="M5 6v6c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5V6" />
              <path d="M5 12v6c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5v-6" />
            </svg>
            <span className="uppercase tracking-wider sm:tracking-widest text-[9px] sm:text-[10px] font-medium">
              Savings
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
