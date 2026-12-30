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
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          Settings.
        </h1>
        <p className="text-xs sm:text-sm text-stone-muted">
          Account details and active sessions
        </p>
      </header>

      <main className="flex flex-col gap-4">
        <section className="bg-ivory border border-sand rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-sand">
            <div className="flex flex-col gap-0.5">
              <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                Signed in as
              </span>
              <span className="font-serif text-xl text-ink">
                {user?.username ?? "—"}
              </span>
            </div>

            <span className="px-3 py-1 rounded-full bg-cream-subtle border border-sand text-xs font-medium tracking-wider text-ink-soft">
              {user?.currencyCode ?? "USD"}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-stone-muted">
            Display currency is shown without FX conversion. Password updates,
            currency switching, categories, and CSV import/export will be added
            in Phase 5.
          </p>

          {error && (
            <div
              role="alert"
              className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleLogout}
              disabled={isBusy}
              className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft disabled:opacity-60 disabled:cursor-not-allowed text-ivory text-sm font-medium transition-colors cursor-pointer"
            >
              {pendingAction === "logout" ? "Logging out…" : "Log Out"}
            </button>

            <button
              type="button"
              onClick={handleLogoutAll}
              disabled={isBusy}
              className="min-h-11 px-5 py-2.5 rounded-full bg-terracotta-soft hover:bg-terracotta/15 border border-terracotta-border disabled:opacity-60 disabled:cursor-not-allowed text-terracotta text-sm font-medium transition-colors cursor-pointer"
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
