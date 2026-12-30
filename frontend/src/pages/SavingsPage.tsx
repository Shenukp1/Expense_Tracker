// The purpose of this file is to render the Savings page for managing goals, progress, archived goals, and contribution history.

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "../api/client";
import {
  deleteSavingsContribution,
  deleteSavingsGoal,
  getSavingsGoals,
} from "../api/savings";
import { SavingsContributionModal } from "../components/SavingsContributionModal";
import { SavingsGoalModal } from "../components/SavingsGoalModal";
import { useAuth } from "../context/AuthContext";
import type { SavingsGoal } from "../types/savings";

const formatIsoDate = (isoDate: string): string => {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return isoDate;
  }
  // Format in UTC so YYYY-MM-DD strings never shift back a day in western time zones.
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month, day)));
};

const getTodayIso = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const clampPercent = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
};

export const SavingsPage = () => {
  const { formatAmount } = useAuth();

  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [contributionGoal, setContributionGoal] = useState<SavingsGoal | null>(
    null,
  );

  const [expandedGoalIds, setExpandedGoalIds] = useState<
    Record<string, boolean>
  >({});
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(
    null,
  );
  const [confirmDeleteContributionId, setConfirmDeleteContributionId] =
    useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const loadGoals = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getSavingsGoals();
      setGoals(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load savings goals right now.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchInitial = async () => {
      try {
        const data = await getSavingsGoals();
        if (!cancelled) {
          setGoals(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Unable to load savings goals right now.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeGoals = useMemo(
    () => goals.filter((goal) => !goal.isArchived),
    [goals],
  );
  const archivedGoals = useMemo(
    () => goals.filter((goal) => goal.isArchived),
    [goals],
  );

  const totalSaved = useMemo(
    () => activeGoals.reduce((sum, goal) => sum + goal.currentSaved, 0),
    [activeGoals],
  );

  const todayIso = useMemo(() => getTodayIso(), []);

  const handleOpenCreateGoal = () => {
    setEditingGoal(null);
    setIsGoalModalOpen(true);
  };

  const handleOpenEditGoal = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setIsGoalModalOpen(true);
  };

  const handleGoalSaved = () => {
    void loadGoals();
  };

  const handleContributionSaved = (goalId: string) => {
    setExpandedGoalIds((prev) => ({ ...prev, [goalId]: true }));
    void loadGoals();
  };

  const handleToggleHistory = (goalId: string) => {
    setExpandedGoalIds((prev) => ({ ...prev, [goalId]: !prev[goalId] }));
    setConfirmDeleteContributionId(null);
  };

  const handleDeleteGoal = async (goalId: string) => {
    setError(null);
    setBusyId(goalId);
    try {
      await deleteSavingsGoal(goalId);
      setGoals((prev) => prev.filter((goal) => goal.id !== goalId));
      setConfirmDeleteGoalId(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to delete goal right now.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteContribution = async (
    goalId: string,
    contributionId: string,
  ) => {
    setError(null);
    setBusyId(contributionId);
    try {
      await deleteSavingsContribution(goalId, contributionId);
      setConfirmDeleteContributionId(null);
      await loadGoals();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to delete entry right now.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const renderGoalCard = (goal: SavingsGoal) => {
    const percent = clampPercent(goal.percentComplete);
    const roundedPercent = Math.round(percent);
    const isComplete = goal.currentSaved >= goal.targetAmount;
    const isPastTargetDate =
      !isComplete && goal.targetDate !== null && goal.targetDate < todayIso;
    const isOffTrack = goal.currentSaved < 0 || isPastTargetDate;
    const isExpanded = Boolean(expandedGoalIds[goal.id]);
    const isConfirmingGoalDelete = confirmDeleteGoalId === goal.id;
    const isGoalBusy = busyId === goal.id;

    return (
      <article
        key={goal.id}
        className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-2xl text-ink tracking-tight">
                {goal.name}
              </h2>
              {goal.isArchived && (
                <span className="px-2.5 py-0.5 rounded-full bg-cream-subtle border border-sand text-[11px] font-medium uppercase tracking-wider text-stone-muted">
                  Archived
                </span>
              )}
              {isComplete && !goal.isArchived && (
                <span className="px-2.5 py-0.5 rounded-full bg-olive-soft border border-olive-border text-[11px] font-medium uppercase tracking-wider text-olive">
                  Complete
                </span>
              )}
            </div>
            {goal.targetDate && (
              <p className="text-xs text-stone-muted">
                Target {formatIsoDate(goal.targetDate)}
                {isPastTargetDate ? " · Past target date" : ""}
              </p>
            )}
          </div>

          <span
            className={`font-serif text-lg shrink-0 ${
              isOffTrack ? "text-terracotta" : "text-olive"
            }`}
          >
            {roundedPercent}%
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-serif text-3xl text-ink tracking-tight">
              {formatAmount(goal.currentSaved)}
            </span>
            <span className="text-xs text-stone-muted">
              of {formatAmount(goal.targetAmount)} goal
            </span>
          </div>

          <div className="w-full bg-cream-subtle rounded-full h-2 overflow-hidden">
            <div
              role="progressbar"
              aria-label={`Progress for ${goal.name}`}
              aria-valuenow={roundedPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className={`h-2 rounded-full transition-all ${
                isOffTrack ? "bg-terracotta" : "bg-olive"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {goal.notes && (
          <p className="text-xs sm:text-sm text-stone-muted">{goal.notes}</p>
        )}

        {goal.linkedRecurringNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
              Linked recurring
            </span>
            {goal.linkedRecurringNames.map((name) => (
              <span
                key={`${goal.id}-${name}`}
                className="px-2.5 py-1 rounded-full bg-olive-soft border border-olive-border text-xs font-medium text-olive"
              >
                {name}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-sand">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setContributionGoal(goal)}
              className="min-h-10 px-4 py-1.5 rounded-full bg-ink hover:bg-ink-soft text-ivory text-xs font-medium transition-colors cursor-pointer"
            >
              + Log Entry
            </button>
            <button
              type="button"
              onClick={() => handleOpenEditGoal(goal)}
              className="min-h-10 px-3.5 py-1.5 rounded-full border border-sand hover:border-sand-strong hover:bg-cream-subtle text-xs font-medium text-ink-soft transition-colors cursor-pointer"
            >
              Edit
            </button>

            {isConfirmingGoalDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isGoalBusy}
                  onClick={() => void handleDeleteGoal(goal.id)}
                  className="min-h-10 px-3.5 py-1.5 rounded-full bg-terracotta text-ivory text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isGoalBusy ? "Deleting…" : "Confirm delete"}
                </button>
                <button
                  type="button"
                  disabled={isGoalBusy}
                  onClick={() => setConfirmDeleteGoalId(null)}
                  className="min-h-10 px-3 py-1.5 rounded-full border border-sand text-xs font-medium text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteGoalId(goal.id)}
                className="min-h-10 px-3.5 py-1.5 rounded-full border border-terracotta-border text-xs font-medium text-terracotta hover:bg-terracotta-soft transition-colors cursor-pointer"
              >
                Delete
              </button>
            )}
          </div>

          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => handleToggleHistory(goal.id)}
            className="min-h-10 px-3.5 py-1.5 rounded-full bg-cream-subtle hover:bg-sand/50 text-xs font-medium text-ink-soft transition-colors cursor-pointer"
          >
            {isExpanded
              ? `Hide History (${goal.contributions.length})`
              : `History (${goal.contributions.length})`}
          </button>
        </div>

        {isExpanded && (
          <div className="flex flex-col gap-2 pt-3 border-t border-sand">
            {goal.contributions.length === 0 ? (
              <p className="text-xs text-stone-muted py-2">
                No deposits or withdrawals recorded yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {goal.contributions.map((entry) => {
                  const isDeposit = entry.type === "deposit";
                  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
                  // Hide delete on auto-logged rows so recurring payment status stays the source of truth
                  // (the backend also rejects deleting them with HTTP 409).
                  const isAutoLogged = entry.recurringOccurrenceId !== null;
                  const isConfirmingEntryDelete =
                    confirmDeleteContributionId === entry.id;
                  const isEntryBusy = busyId === entry.id;

                  return (
                    <li
                      key={entry.id}
                      className="rounded-xl border border-sand bg-cream/40 px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              isDeposit ? "text-olive" : "text-terracotta"
                            }`}
                          >
                            {isDeposit ? "+" : "-"}
                            {formatAmount(entry.amount)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              isAutoLogged
                                ? "bg-olive-soft border border-olive-border text-olive"
                                : "bg-cream-subtle border border-sand text-stone-muted"
                            }`}
                          >
                            {isAutoLogged ? "Auto-logged" : "Manual"}
                          </span>
                          <span className="text-xs text-stone-muted">
                            {formatIsoDate(entry.contributedOn)}
                          </span>
                        </div>
                        {entry.notes && (
                          <p className="text-xs text-stone-muted truncate">
                            {entry.notes}
                          </p>
                        )}
                      </div>

                      {!isAutoLogged &&
                        (isConfirmingEntryDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isEntryBusy}
                              onClick={() =>
                                void handleDeleteContribution(goal.id, entry.id)
                              }
                              className="min-h-9 px-3 py-1 rounded-full bg-terracotta text-ivory text-xs font-medium cursor-pointer disabled:opacity-60"
                            >
                              {isEntryBusy ? "Deleting…" : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={isEntryBusy}
                              onClick={() =>
                                setConfirmDeleteContributionId(null)
                              }
                              className="min-h-9 px-3 py-1 rounded-full border border-sand text-xs font-medium text-stone-muted hover:text-ink cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Delete entry of ${formatAmount(entry.amount)} on ${formatIsoDate(entry.contributedOn)}`}
                            onClick={() =>
                              setConfirmDeleteContributionId(entry.id)
                            }
                            className="min-h-9 px-3 py-1 rounded-full border border-terracotta-border text-xs font-medium text-terracotta hover:bg-terracotta-soft transition-colors cursor-pointer"
                          >
                            Delete
                          </button>
                        ))}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            Savings.
          </h1>
          <p className="text-xs sm:text-sm text-stone-muted">
            Goals and steady progress over time
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateGoal}
          className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft text-ivory text-sm font-medium transition-colors cursor-pointer shrink-0"
        >
          + New Goal
        </button>
      </header>

      <section className="bg-ivory border border-sand rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
            Total saved
          </span>
          <span className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            {formatAmount(totalSaved)}
          </span>
        </div>

        <div className="flex flex-col sm:items-end gap-1">
          <span className="px-3 py-1 rounded-full bg-olive-soft border border-olive-border text-xs font-medium text-olive">
            {activeGoals.length}{" "}
            {activeGoals.length === 1 ? "active goal" : "active goals"}
          </span>
          {archivedGoals.length > 0 && (
            <span className="text-xs text-stone-muted">
              {archivedGoals.length} archived
            </span>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadGoals()}
            className="min-h-9 px-3.5 py-1 rounded-full border border-terracotta-border text-xs font-medium text-terracotta hover:bg-cream cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <main className="flex flex-col gap-4">
        {isLoading ? (
          <div
            role="status"
            aria-busy="true"
            className="bg-ivory border border-sand rounded-2xl p-8 text-center text-sm text-stone-muted font-serif italic"
          >
            Loading savings goals…
          </div>
        ) : activeGoals.length === 0 ? (
          <section className="bg-ivory border border-sand rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
            <h2 className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
              {archivedGoals.length > 0
                ? "No active goals"
                : "Start your first savings goal"}
            </h2>
            <p className="text-sm text-stone-muted max-w-md">
              Track target amounts, log deposits and withdrawals, and monitor
              steady progress alongside your recurring savings transfers.
            </p>
            <button
              type="button"
              onClick={handleOpenCreateGoal}
              className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft text-ivory text-sm font-medium transition-colors cursor-pointer"
            >
              + New Goal
            </button>
          </section>
        ) : (
          <div className="flex flex-col gap-4">
            {activeGoals.map((goal) => renderGoalCard(goal))}
          </div>
        )}

        {archivedGoals.length > 0 && (
          <section className="flex flex-col gap-4 pt-2">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={showArchived}
                onClick={() => setShowArchived((prev) => !prev)}
                className="min-h-10 px-4 py-2 rounded-full border border-sand bg-ivory hover:bg-cream-subtle text-xs font-medium text-ink-soft transition-colors cursor-pointer"
              >
                {showArchived
                  ? `Hide archived goals (${archivedGoals.length})`
                  : `Show archived goals (${archivedGoals.length})`}
              </button>
            </div>

            {showArchived && (
              <div className="flex flex-col gap-4">
                {archivedGoals.map((goal) => renderGoalCard(goal))}
              </div>
            )}
          </section>
        )}
      </main>

      {isGoalModalOpen && (
        <SavingsGoalModal
          key={editingGoal?.id ?? "new"}
          isOpen
          goal={editingGoal}
          onClose={() => {
            setIsGoalModalOpen(false);
            setEditingGoal(null);
          }}
          onSaved={handleGoalSaved}
        />
      )}

      {contributionGoal !== null && (
        <SavingsContributionModal
          key={contributionGoal.id}
          isOpen
          goal={contributionGoal}
          onClose={() => setContributionGoal(null)}
          onSaved={handleContributionSaved}
        />
      )}
    </div>
  );
};

export default SavingsPage;
