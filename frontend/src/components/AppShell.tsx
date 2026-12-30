// The purpose of this file is to guard authenticated routes, track online status, host the shared layout and bottom dock, and share loaded trackers and categories across routes.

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
import { getTrackers } from "../api/trackers";
import { useAuth } from "../context/AuthContext";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";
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
  isCreatorOpen: boolean;
  setIsCreatorOpen: (open: boolean) => void;
  isQuickTxOpen: boolean;
  setIsQuickTxOpen: (open: boolean) => void;
}

export const useAppShell = (): AppShellContextValue =>
  useOutletContext<AppShellContextValue>();

const TAB_PATHS: Record<BottomDockTab, string> = {
  overview: "/",
  budgets: "/budgets",
  recurring: "/recurring",
  savings: "/savings",
};

const getActiveTab = (pathname: string): BottomDockTab | null => {
  if (pathname === "/") return "overview";
  if (pathname === "/budgets" || pathname.startsWith("/budgets/")) {
    return "budgets";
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
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [isQuickTxOpen, setIsQuickTxOpen] = useState(false);

  const userId = user?.id ?? null;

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
    if (visibleTrackers.length === 0) return;
    setIsQuickTxOpen(true);
    if (location.pathname !== "/budgets") {
      navigate("/budgets");
    }
  }, [location.pathname, navigate, visibleTrackers.length]);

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
      isCreatorOpen,
      setIsCreatorOpen,
      isQuickTxOpen,
      setIsQuickTxOpen,
    }),
    [
      visibleTrackers,
      visibleCategories,
      isTrackersLoading,
      visibleError,
      refreshTrackers,
      refreshCategories,
      isCreatorOpen,
      isQuickTxOpen,
    ],
  );

  // Wait for /api/auth/me before redirecting so refreshes do not bounce signed-in users to /login.
  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        className="min-h-dvh bg-cream text-stone-muted font-sans flex items-center justify-center px-4"
      >
        <p className="font-serif italic text-base">Loading…</p>
      </div>
    );
  }

  // Preserve the attempted route so LoginPage/RegisterPage redirect back after sign-in.
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const activeTab = getActiveTab(location.pathname);
  const isSettingsActive = location.pathname === "/settings";

  return (
    <div className="min-h-dvh bg-cream text-ink font-sans flex justify-center pb-dock-safe">
      <div className="w-full max-w-4xl px-4 sm:px-6 lg:px-8 pt-safe flex flex-col gap-4 sm:gap-6">
        <div className="pt-2 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="font-serif italic text-sm text-stone-muted hover:text-ink transition-colors"
          >
            budget tracker
          </Link>

          <Link
            to="/settings"
            aria-label="Account settings"
            aria-current={isSettingsActive ? "page" : undefined}
            className={`min-h-10 px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-2 transition-colors ${
              isSettingsActive
                ? "bg-ink text-ivory border-ink"
                : "bg-ivory text-ink-soft border-sand hover:border-sand-strong hover:bg-cream-subtle/60"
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
            <span className="hidden sm:inline max-w-36 truncate">
              {user.username}
            </span>
          </Link>
        </div>

        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-2.5 text-xs sm:text-sm flex items-center gap-2.5"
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

      <BottomDock
        activeTab={activeTab}
        onTabChange={handleTabChange}
        hasTrackers={visibleTrackers.length > 0}
        onAddMonthlyBudget={handleAddMonthlyBudget}
        onAddTransaction={handleAddTransaction}
        onAddRecurring={handleAddRecurring}
      />
    </div>
  );
};
