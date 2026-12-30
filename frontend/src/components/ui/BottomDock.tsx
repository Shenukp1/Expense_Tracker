import { useEffect, useState } from "react";

export type BottomDockTab = "budgets" | "recurring";

export interface BottomDockProps {
  activeTab: BottomDockTab;
  onTabChange: (tab: BottomDockTab) => void;
  hasTrackers: boolean;
  onAddMonthlyBudget: () => void;
  onAddTransaction: () => void;
}

export const BottomDock = ({
  activeTab,
  onTabChange,
  hasTrackers,
  onAddMonthlyBudget,
  onAddTransaction,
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
              disabled
              className="relative pointer-events-auto w-full max-w-xs bg-ivory border border-sand shadow-md rounded-full px-3 py-2 flex items-center justify-between gap-3 text-left opacity-75 cursor-not-allowed"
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
              <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream-subtle text-stone-muted border border-sand shrink-0">
                Soon
              </span>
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
        className="fixed bottom-0 inset-x-0 z-40 bg-ivory/95 backdrop-blur-md border-t border-sand pb-safe pt-2 px-6 md:inset-x-auto md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:rounded-full md:border md:border-sand md:shadow-lg md:px-8 md:py-2.5"
      >
        <div className="flex items-center justify-between md:justify-center gap-8 sm:gap-12">
          <button
            type="button"
            onClick={() => handleTabClick("budgets")}
            aria-current={activeTab === "budgets" ? "page" : undefined}
            className={`min-h-11 px-3 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === "budgets"
                ? "text-ink"
                : "text-stone-muted hover:text-ink-soft"
            }`}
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
            <span className="uppercase tracking-widest text-[10px] font-medium">
              Budgets
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? "Close quick add menu" : "Open quick add menu"}
            aria-expanded={isOpen}
            className="w-13 h-13 rounded-full bg-ink hover:bg-ink-soft text-ivory shadow-md flex items-center justify-center cursor-pointer transition-colors shrink-0"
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
            className={`min-h-11 px-3 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === "recurring"
                ? "text-ink"
                : "text-stone-muted hover:text-ink-soft"
            }`}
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
            <span className="uppercase tracking-widest text-[10px] font-medium">
              Recurring
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
