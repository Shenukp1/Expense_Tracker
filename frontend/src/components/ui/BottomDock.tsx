// The purpose of this file is to render the symmetrical 4-tab bottom navigation dock (fixed bar on mobile, floating centered pill on desktop) and upward quick-add menu.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type BottomDockTab =
  | "budgets"
  | "transactions"
  | "recurring"
  | "savings";

export interface BottomDockProps {
  activeTab: BottomDockTab | null;
  onTabChange: (tab: BottomDockTab) => void;
  hasTrackers: boolean;
  onAddMonthlyBudget: () => void;
  onAddTransaction: () => void;
  onAddRecurring?: () => void;
}

const navButtonClasses = (isActive: boolean) =>
  `min-w-0 md:min-w-26 min-h-12 px-0.5 sm:px-2 md:px-3.5 py-1.5 rounded-xl md:rounded-full border flex flex-col items-center justify-center gap-1 transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${
    isActive
      ? "bg-surface-subtle text-text border-border"
      : "border-transparent text-text-muted hover:text-text hover:bg-surface-subtle/60"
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

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Keep the quick-add scrim at z-30 while the dock and menu stay at z-40 so
  // clicking the rotated close (+) trigger always remains above the dimmed backdrop.
  const quickAddOverlay = isOpen ? (
    <>
      <div
        aria-hidden="true"
        onClick={() => setIsOpen(false)}
        className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px]"
      />

      <div
        aria-label="Quick add menu"
        className="fixed inset-x-0 bottom-dock-menu md:bottom-24 z-40 flex justify-center px-4 pointer-events-none animate-surface-in"
      >
        <div className="pointer-events-auto w-full max-w-xs rounded-2xl bg-surface border border-border p-1.5 flex flex-col gap-0.5 shadow-[0_20px_48px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(243,239,234,0.05)]">
          <button
            type="button"
            onClick={handleAddBudgetClick}
            className="w-full min-h-12 px-2.5 py-2 rounded-[10px] hover:bg-surface-subtle flex items-center gap-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          >
            <span className="w-9 h-9 rounded-lg bg-accent-soft border border-accent-border flex items-center justify-center text-accent-text shrink-0">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-[18px] h-[18px]"
              >
                <rect x="3" y="4" width="18" height="17" rx="3" />
                <path d="M8 2v4M16 2v4M3 10h18" />
              </svg>
            </span>
            <span className="text-sm font-medium text-text">
              Add Monthly Budget
            </span>
          </button>

          <button
            type="button"
            disabled={!hasTrackers}
            onClick={handleAddTransactionClick}
            className={`w-full min-h-12 px-2.5 py-2 rounded-[10px] flex items-center gap-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${
              hasTrackers
                ? "hover:bg-surface-subtle cursor-pointer"
                : "opacity-65 cursor-not-allowed"
            }`}
          >
            <span className="w-9 h-9 rounded-lg bg-surface-subtle border border-border flex items-center justify-center text-text-soft shrink-0">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-[18px] h-[18px]"
              >
                <path d="M12 3v18M17 8.5c0-1.9-2.2-3.5-5-3.5s-5 1.6-5 3.5 2.2 3.5 5 3.5 5 1.6 5 3.5-2.2 3.5-5 3.5-5-1.6-5-3.5" />
              </svg>
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-medium text-text">
                Add Transaction
              </span>
              {!hasTrackers && (
                <span className="text-xs text-text-muted">
                  Create a budget first
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={!onAddRecurring}
            onClick={handleAddRecurringClick}
            className={`w-full min-h-12 px-2.5 py-2 rounded-[10px] flex items-center justify-between gap-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${
              onAddRecurring
                ? "hover:bg-surface-subtle cursor-pointer"
                : "opacity-65 cursor-not-allowed"
            }`}
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-lg bg-surface-subtle border border-border flex items-center justify-center text-text-soft shrink-0">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-[18px] h-[18px]"
                >
                  <path d="M17 2l4 4-4 4" />
                  <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                  <path d="M7 22l-4-4 4-4" />
                  <path d="M21 13v1a4 4 0 0 1-4 4H3" />
                </svg>
              </span>
              <span className="text-sm font-medium text-text whitespace-nowrap">
                Add Recurring Payment
              </span>
            </span>
            {!onAddRecurring && (
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-subtle text-text-muted border border-border shrink-0">
                Soon
              </span>
            )}
          </button>
        </div>
      </div>
    </>
  ) : null;

  return (
    <>
      {quickAddOverlay &&
        (typeof document === "undefined"
          ? quickAddOverlay
          : createPortal(quickAddOverlay, document.body))}

      <div className="fixed bottom-0 inset-x-0 z-40 md:bottom-6 md:px-4 md:flex md:justify-center pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto w-full md:w-auto bg-bar/95 backdrop-blur-md border-t border-border pt-2.5 pb-dock-bar px-1.5 sm:px-3 md:p-1.5 md:rounded-full md:border md:border-border md:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(243,239,234,0.06)]"
        >
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-2.5 md:gap-3">
            <div className="grid grid-cols-2 items-center gap-0.5 sm:gap-1">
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
                  strokeWidth={activeTab === "budgets" ? "1.9" : "1.6"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                    activeTab === "budgets" ? "text-accent-text" : ""
                  }`}
                >
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <path d="M3 10h18M9 15h6" />
                </svg>
                <span className="text-[11px] font-medium leading-none tracking-[-0.015em] sm:tracking-normal">
                  Budgets
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleTabClick("transactions")}
                aria-current={activeTab === "transactions" ? "page" : undefined}
                className={navButtonClasses(activeTab === "transactions")}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={activeTab === "transactions" ? "1.9" : "1.6"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                    activeTab === "transactions" ? "text-accent-text" : ""
                  }`}
                >
                  <path d="M8 6h13M8 12h13M8 18h13" />
                  <path d="M3 6h.01M3 12h.01M3 18h.01" />
                </svg>
                <span className="text-[11px] font-medium leading-none tracking-[-0.015em] sm:tracking-normal">
                  Transactions
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-label={isOpen ? "Close quick add menu" : "Open quick add menu"}
              aria-expanded={isOpen}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-accent hover:bg-accent-hover active:scale-[0.96] text-accent-fg shadow-[0_6px_18px_-4px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] flex items-center justify-center cursor-pointer transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text shrink-0"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-200 ease-[var(--ease-out-expo)] ${
                  isOpen ? "rotate-45" : ""
                }`}
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>

            <div className="grid grid-cols-2 items-center gap-0.5 sm:gap-1">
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
                  strokeWidth={activeTab === "recurring" ? "1.9" : "1.6"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                    activeTab === "recurring" ? "text-accent-text" : ""
                  }`}
                >
                  <path d="M17 2l4 4-4 4" />
                  <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                  <path d="M7 22l-4-4 4-4" />
                  <path d="M21 13v1a4 4 0 0 1-4 4H3" />
                </svg>
                <span className="text-[11px] font-medium leading-none tracking-[-0.015em] sm:tracking-normal">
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
                  strokeWidth={activeTab === "savings" ? "1.9" : "1.6"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                    activeTab === "savings" ? "text-accent-text" : ""
                  }`}
                >
                  <ellipse cx="12" cy="6" rx="7" ry="2.5" />
                  <path d="M5 6v6c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5V6" />
                  <path d="M5 12v6c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5v-6" />
                </svg>
                <span className="text-[11px] font-medium leading-none tracking-[-0.015em] sm:tracking-normal">
                  Savings
                </span>
              </button>
            </div>
          </div>
        </nav>
      </div>
    </>
  );
};
