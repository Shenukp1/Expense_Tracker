// The purpose of this file is to display account details and let users log out of one or all devices.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";

export const SettingsPage = () => {
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  const [pendingAction, setPendingAction] = useState<"logout" | "all" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const handleLogout = async () => {
    setError(null);
    setPendingAction("logout");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to log out right now. Please try again.",
      );
      setPendingAction(null);
    }
  };

  const handleLogoutAll = async () => {
    setError(null);
    setPendingAction("all");
    try {
      await logoutAll();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to log out all devices right now. Please try again.",
      );
      setPendingAction(null);
    }
  };

  const isBusy = pendingAction !== null;

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
          Settings.
        </h1>
        <p className="text-xs sm:text-sm text-text-muted">
          Account details and active sessions
        </p>
      </header>

      <main className="flex flex-col gap-4">
        <section className="bg-surface border border-border rounded-xl p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
            <div className="flex flex-col gap-1">
              <span className="font-mono uppercase tracking-widest text-[11px] font-medium text-text-muted">
                Signed in as
              </span>
              <span className="font-mono text-xl font-semibold text-text">
                {user?.username ?? "—"}
              </span>
            </div>

            <span className="px-3 py-1 rounded-md bg-accent-soft border border-accent-border font-mono text-xs font-medium tracking-wider text-accent-text">
              {user?.currencyCode ?? "USD"}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-text-muted">
            Display currency is shown without FX conversion. Password updates,
            currency switching, categories, and CSV import/export will be added
            in Phase 5.
          </p>

          {error && (
            <div
              role="alert"
              className="bg-danger-soft border border-danger-border text-danger rounded-lg px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:justify-between gap-3 pt-2 border-t border-border">
            <button
              type="button"
              onClick={handleLogout}
              disabled={isBusy}
              className="min-h-11 px-5 py-2.5 rounded-lg bg-surface-subtle hover:bg-border/60 active:scale-[0.99] border border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text disabled:opacity-60 disabled:cursor-not-allowed text-text text-sm font-medium transition-colors cursor-pointer"
            >
              {pendingAction === "logout" ? "Logging out…" : "Log Out"}
            </button>

            <button
              type="button"
              onClick={handleLogoutAll}
              disabled={isBusy}
              className="min-h-11 px-5 py-2.5 rounded-lg bg-danger-soft hover:bg-danger/20 active:scale-[0.99] border border-danger-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text disabled:opacity-60 disabled:cursor-not-allowed text-danger text-sm font-medium transition-colors cursor-pointer"
            >
              {pendingAction === "all"
                ? "Logging out…"
                : "Log Out All Devices"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};

export default SettingsPage;
