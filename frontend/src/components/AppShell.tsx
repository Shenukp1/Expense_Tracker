// The purpose of this file is to guard authenticated routes, track online status, host the shared top bar, centered bottom dock, and global quick-add transaction modal, and share trackers and categories across routes.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import { CategoryDto, getCategories } from "../api/categories";
import { createTransaction, getTrackers } from "../api/trackers";
import { useAuth } from "../context/AuthContext";
import {
  MonthlyBudgetTracker,
  sortTrackersChronologically,
} from "../types/monthlyBudgets";
import {
  AddTransactionModal,
  TransactionFormPayload,
} from "./AddTransactionModal";
import { BottomDock, BottomDockTab } from "./ui/BottomDock";

export interface AppShellContextValue {
  trackers: MonthlyBudgetTracker[];
  setTrackers: React.Dispatch<React.SetStateAction<MonthlyBudgetTracker[]>>;
  categories: CategoryDto[];
  setCategories: React.Dispatch<React.SetStateAction<CategoryDto[]>>;
  isTrackersLoading: boolean;
  trackersError: string | null;
  refreshTrackers: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  transactionsVersion: number;
  bumpTransactionsVersion: () => void;
  isCreatorOpen: boolean;
  setIsCreatorOpen: (open: boolean) => void;
  openCreator: () => void;
}

export const useAppShell = (): AppShellContextValue =>
  useOutletContext<AppShellContextValue>();

const TAB_PATHS: Record<BottomDockTab, string> = {
  budgets: "/budgets",
  transactions: "/transactions",
  recurring: "/recurring",
  savings: "/savings",
};

const getActiveTab = (pathname: string): BottomDockTab | null => {
  if (pathname === "/budgets" || pathname.startsWith("/budgets/")) {
    return "budgets";
  }
  if (pathname === "/transactions" || pathname.startsWith("/transactions/")) {
    return "transactions";
  }
  if (pathname === "/recurring" || pathname.startsWith("/recurring/")) {
    return "recurring";
  }
  if (pathname === "/savings" || pathname.startsWith("/savings/")) {
    return "savings";
  }
  return null;
};

export const AppShell = () => {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [trackers, setTrackers] = useState<MonthlyBudgetTracker[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [trackersError, setTrackersError] = useState<string | null>(null);
  const [transactionsVersion, setTransactionsVersion] = useState(0);
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [isQuickTxOpen, setIsQuickTxOpen] = useState(false);

  const userId = user?.id ?? null;

  const bumpTransactionsVersion = useCallback(() => {
    setTransactionsVersion((v) => v + 1);
  }, []);

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Reload the full tracker list after any mutation so backend-computed signed
  // rollover stays synchronized across every tracker card and route.
  const refreshTrackers = useCallback(async () => {
    if (!userId) return;
    setTrackersError(null);
    try {
      const data = await getTrackers();
      setTrackers(data);
      setLoadedUserId(userId);
    } catch (err) {
      setTrackersError(
        err instanceof Error ? err.message : "Failed to load budget trackers.",
      );
      throw err;
    }
  }, [userId]);

  const refreshCategories = useCallback(async () => {
    if (!userId) return;
    const data = await getCategories();
    setCategories(data);
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    let cancelled = false;

    const loadInitial = async () => {
      try {
        const [loadedTrackers, loadedCategories] = await Promise.all([
          getTrackers(),
          getCategories(),
        ]);
        if (!cancelled) {
          setTrackers(loadedTrackers);
          setCategories(loadedCategories);
          setTrackersError(null);
          setLoadedUserId(userId);
        }
      } catch (err) {
        if (!cancelled) {
          setTrackersError(
            err instanceof Error
              ? err.message
              : "Failed to load budget trackers.",
          );
          setLoadedUserId(userId);
        }
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Track which user owns the cached state so switching accounts never flashes stale data.
  const visibleTrackers = useMemo(
    () => (userId && loadedUserId === userId ? trackers : []),
    [userId, loadedUserId, trackers],
  );
  const sortedTrackers = useMemo(
    () => sortTrackersChronologically(visibleTrackers),
    [visibleTrackers],
  );
  const visibleCategories = useMemo(
    () => (userId && loadedUserId === userId ? categories : []),
    [userId, loadedUserId, categories],
  );
  const isTrackersLoading = Boolean(userId && loadedUserId !== userId);
  const visibleError = userId ? trackersError : null;

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleTabChange = useCallback(
    (tab: BottomDockTab) => {
      navigate(TAB_PATHS[tab]);
    },
    [navigate],
  );

  const handleAddMonthlyBudget = useCallback(() => {
    setIsCreatorOpen(true);
    if (location.pathname !== "/budgets") {
      navigate("/budgets");
    }
  }, [location.pathname, navigate]);

  const handleAddTransaction = useCallback(() => {
    if (sortedTrackers.length === 0) return;
    setIsQuickTxOpen(true);
  }, [sortedTrackers.length]);

  const handleQuickAddTransaction = useCallback(
    async (payload: TransactionFormPayload) => {
      let monthAllocationId = payload.targetMonthAllocationId;
      if (!monthAllocationId) {
        for (const tracker of sortedTrackers) {
          if (payload.targetTrackerId && tracker.id !== payload.targetTrackerId) {
            continue;
          }
          const match = tracker.months.find(
            (m) => m.monthKey === payload.targetMonthKey,
          );
          if (match?.id) {
            monthAllocationId = match.id;
            break;
          }
        }
      }

      await createTransaction({
        monthAllocationId,
        monthKey: payload.targetMonthKey,
        categoryId: payload.categoryId,
        name: payload.name,
        amount: payload.amount,
        type: payload.type,
        occurredOn: payload.occurredOn,
        notes: payload.notes,
      });
      await refreshTrackers();
      bumpTransactionsVersion();
      setIsQuickTxOpen(false);
    },
    [sortedTrackers, refreshTrackers, bumpTransactionsVersion],
  );

  const handleAddRecurring = useCallback(() => {
    navigate("/recurring?new=1");
  }, [navigate]);

  const outletContext = useMemo<AppShellContextValue>(
    () => ({
      trackers: visibleTrackers,
      setTrackers,
      categories: visibleCategories,
      setCategories,
      isTrackersLoading,
      trackersError: visibleError,
      refreshTrackers,
      refreshCategories,
      transactionsVersion,
      bumpTransactionsVersion,
      isCreatorOpen,
      setIsCreatorOpen,
      openCreator: handleAddMonthlyBudget,
    }),
    [
      visibleTrackers,
      visibleCategories,
      isTrackersLoading,
      visibleError,
      refreshTrackers,
      refreshCategories,
      transactionsVersion,
      bumpTransactionsVersion,
      isCreatorOpen,
      handleAddMonthlyBudget,
    ],
  );

  // Wait for /api/auth/me before redirecting so refreshes do not bounce signed-in users to /login.
  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        className="min-h-dvh bg-canvas text-text-muted font-sans flex items-center justify-center px-4"
      >
        <p className="font-mono text-sm">Loading…</p>
      </div>
    );
  }

  // Preserve the attempted route so LoginPage/RegisterPage redirect back after sign-in.
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const activeTab = getActiveTab(location.pathname);
  const isOverviewActive = location.pathname === "/";
  const isSettingsActive = location.pathname === "/settings";
  const defaultQuickTracker = sortedTrackers[0] ?? null;

  return (
    <div className="min-h-dvh bg-canvas text-text font-sans flex flex-col pb-dock-safe">
      <header className="sticky top-0 z-30 bg-bar/95 backdrop-blur-md border-b border-border pt-safe md:pt-0 flex justify-center">
        <div className="w-full max-w-5xl px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              to="/"
              className="hidden sm:flex items-center gap-2 text-sm font-semibold tracking-tight text-text hover:text-accent-text transition-colors rounded-lg py-1 pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text shrink-0"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full bg-accent shrink-0"
              />
              <span>budget tracker</span>
            </Link>

            <Link
              to="/"
              aria-current={isOverviewActive ? "page" : undefined}
              className={`min-h-10 px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text shrink-0 ${
                isOverviewActive
                  ? "bg-surface-subtle text-text border-border-strong"
                  : "border-border text-text-muted hover:border-border-strong hover:text-text"
              }`}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-accent sm:hidden shrink-0"
              />
              <span>Overview</span>
            </Link>
          </div>

          <Link
            to="/settings"
            aria-label="Account settings"
            aria-current={isSettingsActive ? "page" : undefined}
            className={`min-h-10 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 sm:gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text min-w-0 shrink-0 ${
              isSettingsActive
                ? "bg-accent-soft text-accent-text border-accent-border"
                : "bg-surface-subtle text-text-soft border-border-strong hover:text-text"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 shrink-0"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c1.6-3.5 4.8-5 8-5s6.4 1.5 8 5" />
            </svg>
            <span className="max-w-20 sm:max-w-36 truncate">
              {user.username}
            </span>
            <span className="font-mono text-[11px] text-accent-text shrink-0">
              {user.currencyCode}
            </span>
          </Link>
        </div>
      </header>

      <div className="flex justify-center w-full flex-1">
        <div className="w-full max-w-5xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 flex flex-col gap-5 sm:gap-6">
          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              className="bg-danger-soft border border-danger-border text-danger rounded-xl px-4 py-2.5 text-xs sm:text-sm flex items-center gap-2.5"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 shrink-0"
              >
                <path d="M2 2l20 20" />
                <path d="M8.5 16.5a5 5 0 0 1 7 0" />
                <path d="M5 13a10 10 0 0 1 5.17-2.69" />
                <path d="M19 13a10 10 0 0 0-2.06-1.56" />
                <circle cx="12" cy="20" r="1" />
              </svg>
              <span>Offline — reconnect to Tailscale to sync changes.</span>
            </div>
          )}

          <Outlet context={outletContext} />
        </div>
      </div>

      <BottomDock
        activeTab={activeTab}
        onTabChange={handleTabChange}
        hasTrackers={visibleTrackers.length > 0}
        onAddMonthlyBudget={handleAddMonthlyBudget}
        onAddTransaction={handleAddTransaction}
        onAddRecurring={handleAddRecurring}
      />

      {isQuickTxOpen && defaultQuickTracker && (
        <AddTransactionModal
          isOpen
          trackers={sortedTrackers}
          selectedTrackerId={defaultQuickTracker.id}
          months={defaultQuickTracker.months}
          defaultMonthKey={defaultQuickTracker.startMonthKey}
          categories={visibleCategories}
          currencyCode={user.currencyCode}
          onClose={() => setIsQuickTxOpen(false)}
          onSubmit={handleQuickAddTransaction}
        />
      )}
    </div>
  );
};
