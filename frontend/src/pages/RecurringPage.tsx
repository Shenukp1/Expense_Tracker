// The purpose of this file is to display and manage income streams, recurring
// commitments, carried arrears, and occurrence status updates by month.

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  createIncomeStream,
  deleteIncomeStream,
  getIncomeStreams,
  updateIncomeStream,
} from "../api/income";
import {
  archiveRecurringCommitment,
  createRecurringCommitment,
  getRecurringCategories,
  getRecurringMonth,
  updateOccurrenceStatus,
  updateRecurringCommitment,
} from "../api/recurring";
import { getSavingsGoals } from "../api/savings";
import { IncomeStreamModal } from "../components/IncomeStreamModal";
import { RecurringCommitmentModal } from "../components/RecurringCommitmentModal";
import { useAuth } from "../context/AuthContext";
import type { SavingsGoal } from "../types/savings";
import type {
  CategoryOption,
  IncomeCadence,
  IncomeStream,
  IncomeStreamPayload,
  OccurrenceStatus,
  RecurringCadence,
  RecurringCommitmentMonth,
  RecurringCommitmentPayload,
  RecurringMonthSummary,
} from "../types/recurring";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const CADENCE_LABELS: Record<IncomeCadence | RecurringCadence, string> = {
  weekly: "Weekly",
  biweekly: "Biweekly",
  monthly: "Monthly",
  annual: "Annual",
  one_time: "One-time",
};

const getCurrentMonthKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const shiftMonthKey = (monthKey: string, delta: number): string => {
  const [y, m] = monthKey.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
};

const formatMonthLabel = (monthKey: string): string => {
  const [y, m] = monthKey.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
};

const formatDateLabel = (isoDate: string): string => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${d}, ${y}`;
};

const EMPTY_SUMMARY: RecurringMonthSummary = {
  dueThisMonth: 0,
  carriedArrears: 0,
  paid: 0,
};

export const RecurringPage = () => {
  const { formatAmount } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey);
  const [incomeStreams, setIncomeStreams] = useState<IncomeStream[]>([]);
  const [projectedMonthlyTotal, setProjectedMonthlyTotal] = useState<number>(0);
  const [summary, setSummary] = useState<RecurringMonthSummary>(EMPTY_SUMMARY);
  const [commitments, setCommitments] = useState<RecurringCommitmentMonth[]>(
    [],
  );
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<IncomeStream | null>(null);
  const [confirmDeleteIncomeId, setConfirmDeleteIncomeId] = useState<
    string | null
  >(null);

  const [isManualRecurringModalOpen, setIsManualRecurringModalOpen] =
    useState(false);
  const [editingCommitment, setEditingCommitment] =
    useState<RecurringCommitmentMonth | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  const [expandedPriorIds, setExpandedPriorIds] = useState<
    Record<string, boolean>
  >({});
  const [postToBudgetByCommitment, setPostToBudgetByCommitment] = useState<
    Record<string, boolean>
  >({});
  const [commitmentErrors, setCommitmentErrors] = useState<
    Record<string, string | null>
  >({});
  const [busyOccurrenceIds, setBusyOccurrenceIds] = useState<
    Record<string, boolean>
  >({});

  // Supports ?new=1 from the bottom dock "+" button without losing URL state.
  const wantsNewFromQuery = searchParams.get("new") === "1";
  const isRecurringModalOpen = isManualRecurringModalOpen || wantsNewFromQuery;

  const closeRecurringModal = useCallback(() => {
    setIsManualRecurringModalOpen(false);
    setEditingCommitment(null);
    if (searchParams.get("new") === "1") {
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadMonthData = useCallback(async (targetMonth: string) => {
    const [incomeRes, recurringRes] = await Promise.all([
      getIncomeStreams(targetMonth),
      getRecurringMonth(targetMonth),
    ]);
    setIncomeStreams(incomeRes.streams);
    setProjectedMonthlyTotal(incomeRes.projectedMonthlyTotal ?? 0);
    setSummary(recurringRes.summary);
    setCommitments(recurringRes.commitments);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setPageError(null);
      try {
        const [incomeRes, recurringRes] = await Promise.all([
          getIncomeStreams(monthKey),
          getRecurringMonth(monthKey),
        ]);
        if (cancelled) return;
        setIncomeStreams(incomeRes.streams);
        setProjectedMonthlyTotal(incomeRes.projectedMonthlyTotal ?? 0);
        setSummary(recurringRes.summary);
        setCommitments(recurringRes.commitments);
      } catch (err) {
        if (cancelled) return;
        setPageError(
          err instanceof Error
            ? err.message
            : "Failed to load recurring schedule.",
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  useEffect(() => {
    let cancelled = false;
    const loadCategories = async () => {
      try {
        const list = await getRecurringCategories();
        if (!cancelled) {
          setCategories(list);
        }
      } catch {
        // Categories are optional for recurring commitments.
      }
    };
    const loadSavingsGoals = async () => {
      try {
        const list = await getSavingsGoals();
        if (!cancelled) {
          setSavingsGoals(list);
        }
      } catch {
        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Linking a savings goal is optional, so a failed goals fetch shouldn't block recurring commitments.
      }
    };
    void loadCategories();
    void loadSavingsGoals();
    return () => {
      cancelled = true;
    };
  }, []);

  const defaultStartDate = `${monthKey}-01`;

  const handleSaveIncome = async (payload: IncomeStreamPayload) => {
    if (editingIncome) {
      await updateIncomeStream(editingIncome.id, payload);
    } else {
      await createIncomeStream(payload);
    }
    setIsIncomeModalOpen(false);
    setEditingIncome(null);
    await loadMonthData(monthKey);
  };

  const handleDeleteIncome = async (id: string) => {
    setPageError(null);
    try {
      await deleteIncomeStream(id);
      setConfirmDeleteIncomeId(null);
      await loadMonthData(monthKey);
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Failed to delete income stream.",
      );
    }
  };

  const handleSaveCommitment = async (payload: RecurringCommitmentPayload) => {
    if (editingCommitment) {
      await updateRecurringCommitment(editingCommitment.id, payload);
    } else {
      await createRecurringCommitment(payload);
    }
    closeRecurringModal();
    await loadMonthData(monthKey);
  };

  const handleArchiveCommitment = async (id: string) => {
    setCommitmentErrors((prev) => ({ ...prev, [id]: null }));
    try {
      await archiveRecurringCommitment(id);
      setConfirmArchiveId(null);
      await loadMonthData(monthKey);
    } catch (err) {
      setCommitmentErrors((prev) => ({
        ...prev,
        [id]:
          err instanceof Error ? err.message : "Failed to archive commitment.",
      }));
    }
  };

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Surface API errors (like 409 when postToBudget has no budget tracker for that month)
  // on the specific commitment card, then reload the month view so arrears stay in sync.
  const handleOccurrenceStatusChange = async (
    commitmentId: string,
    occurrenceId: string,
    status: OccurrenceStatus,
  ) => {
    const shouldPost =
      status === "paid" && Boolean(postToBudgetByCommitment[commitmentId]);
    setCommitmentErrors((prev) => ({ ...prev, [commitmentId]: null }));
    setBusyOccurrenceIds((prev) => ({ ...prev, [occurrenceId]: true }));
    try {
      await updateOccurrenceStatus(occurrenceId, {
        status,
        postToBudget: shouldPost,
      });
      await loadMonthData(monthKey);
    } catch (err) {
      setCommitmentErrors((prev) => ({
        ...prev,
        [commitmentId]:
          err instanceof Error
            ? err.message
            : "Failed to update occurrence status.",
      }));
    } finally {
      setBusyOccurrenceIds((prev) => ({ ...prev, [occurrenceId]: false }));
    }
  };

  const togglePriorExpanded = (commitmentId: string) => {
    setExpandedPriorIds((prev) => ({
      ...prev,
      [commitmentId]: !prev[commitmentId],
    }));
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            Recurring.
          </h1>
          <p className="text-xs sm:text-sm text-stone-muted">
            Income streams, fixed commitments, and carried arrears
          </p>
        </div>

        <div
          aria-label="Month switcher"
          className="flex items-center justify-between sm:justify-end gap-2 bg-ivory border border-sand rounded-full p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setMonthKey((prev) => shiftMonthKey(prev, -1))}
            aria-label="Previous month"
            className="min-h-9 px-3 py-1.5 rounded-full text-xs font-medium text-ink-soft hover:bg-cream-subtle cursor-pointer transition-colors"
          >
            &lt; Prev
          </button>
          <span
            aria-live="polite"
            className="px-3 text-xs sm:text-sm font-serif text-ink whitespace-nowrap"
          >
            {formatMonthLabel(monthKey)}
          </span>
          <button
            type="button"
            onClick={() => setMonthKey((prev) => shiftMonthKey(prev, 1))}
            aria-label="Next month"
            className="min-h-9 px-3 py-1.5 rounded-full text-xs font-medium text-ink-soft hover:bg-cream-subtle cursor-pointer transition-colors"
          >
            Next &gt;
          </button>
        </div>
      </header>

      {pageError && (
        <div
          role="alert"
          className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-2xl px-4 py-3 text-xs sm:text-sm"
        >
          {pageError}
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          className="bg-ivory border border-sand rounded-2xl p-8 text-center text-sm text-stone-muted font-serif italic"
        >
          Loading schedule…
        </div>
      ) : (
        <main className="flex flex-col gap-6">
          <section
            aria-labelledby="income-streams-heading"
            className="bg-ivory border border-sand rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="uppercase tracking-widest text-[10px] font-medium text-stone-muted">
                  Monthly projected total
                </span>
                <div className="flex items-baseline gap-3 flex-wrap">
                  <h2
                    id="income-streams-heading"
                    className="font-serif text-2xl text-ink tracking-tight"
                  >
                    Income Streams
                  </h2>
                  <span className="font-serif text-2xl text-olive">
                    {formatAmount(projectedMonthlyTotal)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingIncome(null);
                  setIsIncomeModalOpen(true);
                }}
                className="min-h-10 px-4 py-2 rounded-full bg-ink hover:bg-ink-soft text-ivory text-xs font-medium cursor-pointer transition-colors self-start sm:self-auto"
              >
                + Add Income
              </button>
            </div>

            {incomeStreams.length === 0 ? (
              <p className="text-sm text-stone-muted bg-cream/60 border border-sand rounded-xl p-4 text-center">
                No income streams yet. Add a paycheck or recurring inflow to
                project {formatMonthLabel(monthKey)}.
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {incomeStreams.map((stream) => (
                  <li
                    key={stream.id}
                    className="bg-cream/55 border border-sand rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm text-ink">
                          {stream.name}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream-subtle border border-sand text-stone-muted font-medium">
                          {CADENCE_LABELS[stream.cadence]}
                        </span>
                        {!stream.isActive && (
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream-subtle border border-sand-strong text-stone-muted font-medium">
                            Paused
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-muted flex items-center gap-2 flex-wrap">
                        <span>{formatAmount(stream.amount)} per occurrence</span>
                        <span>· Starts {formatDateLabel(stream.startDate)}</span>
                        {stream.endDate && (
                          <span>· Ends {formatDateLabel(stream.endDate)}</span>
                        )}
                      </div>
                      {stream.notes && (
                        <p className="text-xs text-stone-faint">
                          {stream.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 flex-wrap sm:justify-end">
                      <div className="flex flex-col sm:items-end">
                        <span className="text-[10px] uppercase tracking-wider text-stone-muted">
                          This month
                        </span>
                        <span className="text-sm font-medium text-olive">
                          {formatAmount(stream.projectedMonthlyAmount ?? 0)}
                        </span>
                      </div>

                      {confirmDeleteIncomeId === stream.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteIncome(stream.id)}
                            className="min-h-8 px-3 py-1 rounded-full bg-terracotta text-ivory text-xs font-medium cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIncomeId(null)}
                            className="min-h-8 px-3 py-1 rounded-full border border-sand text-xs text-ink-soft cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIncome(stream);
                              setIsIncomeModalOpen(true);
                            }}
                            className="min-h-8 px-3 py-1 rounded-full border border-sand hover:border-sand-strong text-xs font-medium text-ink-soft cursor-pointer transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIncomeId(stream.id)}
                            className="min-h-8 px-3 py-1 rounded-full border border-terracotta-border hover:bg-terracotta-soft text-xs font-medium text-terracotta cursor-pointer transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="recurring-commitments-heading"
            className="bg-ivory border border-sand rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2
                  id="recurring-commitments-heading"
                  className="font-serif text-2xl text-ink tracking-tight"
                >
                  Recurring Commitments
                </h2>
                <p className="text-xs text-stone-muted">
                  Missed months stay unpaid until you mark them paid or skipped.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingCommitment(null);
                  setIsManualRecurringModalOpen(true);
                }}
                className="min-h-10 px-4 py-2 rounded-full bg-ink hover:bg-ink-soft text-ivory text-xs font-medium cursor-pointer transition-colors self-start sm:self-auto"
              >
                + Add Recurring
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-cream/70 border border-sand rounded-xl p-3.5 flex flex-col gap-1">
                <span className="uppercase tracking-widest text-[10px] font-medium text-stone-muted">
                  Due this month
                </span>
                <span className="font-serif text-2xl text-ink">
                  {formatAmount(summary.dueThisMonth)}
                </span>
              </div>
              <div className="bg-cream/70 border border-sand rounded-xl p-3.5 flex flex-col gap-1">
                <span className="uppercase tracking-widest text-[10px] font-medium text-stone-muted">
                  Carried arrears
                </span>
                <span
                  className={`font-serif text-2xl ${
                    summary.carriedArrears > 0 ? "text-terracotta" : "text-ink"
                  }`}
                >
                  {formatAmount(summary.carriedArrears)}
                </span>
              </div>
              <div className="bg-cream/70 border border-sand rounded-xl p-3.5 flex flex-col gap-1">
                <span className="uppercase tracking-widest text-[10px] font-medium text-stone-muted">
                  Paid
                </span>
                <span className="font-serif text-2xl text-olive">
                  {formatAmount(summary.paid)}
                </span>
              </div>
            </div>

            {commitments.length === 0 ? (
              <p className="text-sm text-stone-muted bg-cream/60 border border-sand rounded-xl p-4 text-center">
                No recurring commitments for {formatMonthLabel(monthKey)}.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {commitments.map((commitment) => {
                  const isPriorExpanded = Boolean(
                    expandedPriorIds[commitment.id],
                  );
                  const isPostToBudget = Boolean(
                    postToBudgetByCommitment[commitment.id],
                  );
                  const cardError = commitmentErrors[commitment.id];
                  const hasUnpaid =
                    commitment.currentMonthOccurrences.some(
                      (o) => o.status !== "paid",
                    ) || commitment.priorUnpaidOccurrences.length > 0;

                  return (
                    <li
                      key={commitment.id}
                      className="bg-cream/55 border border-sand rounded-xl p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-base text-ink">
                              {commitment.name}
                            </span>
                            <span
                              className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border font-medium ${
                                commitment.commitmentType === "savings"
                                  ? "bg-olive-soft border-olive-border text-olive"
                                  : "bg-cream-subtle border-sand text-ink-soft"
                              }`}
                            >
                              {commitment.commitmentType === "savings"
                                ? "Savings"
                                : "Bill"}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream-subtle border border-sand text-stone-muted font-medium">
                              {CADENCE_LABELS[commitment.cadence]}
                            </span>
                            {commitment.categoryName && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-ivory border border-sand text-stone-muted">
                                {commitment.categoryName}
                              </span>
                            )}
                            {commitment.savingsGoalName && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-olive-soft border border-olive-border text-olive">
                                Goal: {commitment.savingsGoalName}
                              </span>
                            )}
                            {!commitment.isActive && (
                              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-cream-subtle border border-sand-strong text-stone-muted font-medium">
                                Archived
                              </span>
                            )}
                            {commitment.unpaidCount > 1 && (
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-terracotta-soft border border-terracotta-border text-terracotta">
                                {commitment.unpaidCount}x ·{" "}
                                {formatAmount(commitment.cumulativeAmountDue)}{" "}
                                due
                              </span>
                            )}
                            {commitment.unpaidCount === 1 &&
                              commitment.carriedArrearsAmount > 0 && (
                                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-terracotta-soft border border-terracotta-border text-terracotta">
                                  Arrears{" "}
                                  {formatAmount(
                                    commitment.carriedArrearsAmount,
                                  )}
                                </span>
                              )}
                          </div>

                          <div className="text-xs text-stone-muted flex items-center gap-2 flex-wrap">
                            <span>{formatAmount(commitment.amount)} scheduled</span>
                            <span>
                              · Starts {formatDateLabel(commitment.startDate)}
                            </span>
                            {commitment.endDate && (
                              <span>
                                · Ends {formatDateLabel(commitment.endDate)}
                              </span>
                            )}
                          </div>

                          {commitment.notes && (
                            <p className="text-xs text-stone-faint">
                              {commitment.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 self-start">
                          {confirmArchiveId === commitment.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleArchiveCommitment(commitment.id)
                                }
                                className="min-h-8 px-3 py-1 rounded-full bg-terracotta text-ivory text-xs font-medium cursor-pointer"
                              >
                                Confirm Archive
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmArchiveId(null)}
                                className="min-h-8 px-3 py-1 rounded-full border border-sand text-xs text-ink-soft cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommitment(commitment);
                                  setIsManualRecurringModalOpen(true);
                                }}
                                className="min-h-8 px-3 py-1 rounded-full border border-sand hover:border-sand-strong text-xs font-medium text-ink-soft cursor-pointer transition-colors"
                              >
                                Edit
                              </button>
                              {commitment.isActive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmArchiveId(commitment.id)
                                  }
                                  className="min-h-8 px-3 py-1 rounded-full border border-terracotta-border hover:bg-terracotta-soft text-xs font-medium text-terracotta cursor-pointer transition-colors"
                                >
                                  Archive
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {cardError && (
                        <div
                          role="alert"
                          className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-3 py-2 text-xs"
                        >
                          {cardError}
                        </div>
                      )}

                      {hasUnpaid && (
                        <label className="flex items-center gap-2 text-xs text-ink-soft cursor-pointer self-start">
                          <input
                            type="checkbox"
                            checked={isPostToBudget}
                            onChange={(e) =>
                              setPostToBudgetByCommitment((prev) => ({
                                ...prev,
                                [commitment.id]: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 accent-ink"
                          />
                          Also post to budget month when marking paid
                        </label>
                      )}

                      {commitment.currentMonthOccurrences.length === 0 ? (
                        <p className="text-xs text-stone-muted">
                          No occurrence scheduled in{" "}
                          {formatMonthLabel(monthKey)}.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {commitment.currentMonthOccurrences.map((occ) => {
                            const isBusy = Boolean(busyOccurrenceIds[occ.id]);
                            return (
                              <li
                                key={occ.id}
                                className="bg-ivory border border-sand rounded-lg px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                              >
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-medium text-ink">
                                    Due {formatDateLabel(occ.dueDate)}
                                  </span>
                                  <span className="text-xs text-stone-muted">
                                    {formatAmount(occ.amountDue)}
                                  </span>
                                  {occ.amountDue !== commitment.amount && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-cream-subtle border border-sand text-stone-muted">
                                      snapshotted
                                    </span>
                                  )}
                                  {occ.transactionId && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-olive-soft border border-olive-border text-olive">
                                      Posted to budget
                                    </span>
                                  )}
                                </div>

                                <div
                                  role="group"
                                  aria-label={`Status for ${commitment.name} ${occ.dueDate}`}
                                  className="flex items-center gap-1"
                                >
                                  {(
                                    [
                                      { value: "unpaid", label: "Unpaid" },
                                      { value: "paid", label: "Paid" },
                                      { value: "skipped", label: "Skipped" },
                                    ] as const
                                  ).map((option) => {
                                    const active = occ.status === option.value;
                                    const activeStyle =
                                      option.value === "paid"
                                        ? "bg-olive text-ivory border-olive"
                                        : option.value === "skipped"
                                          ? "bg-ink text-ivory border-ink"
                                          : "bg-terracotta-soft text-terracotta border-terracotta-border";
                                    return (
                                      <button
                                        key={option.value}
                                        type="button"
                                        disabled={isBusy}
                                        aria-pressed={active}
                                        onClick={() =>
                                          void handleOccurrenceStatusChange(
                                            commitment.id,
                                            occ.id,
                                            option.value,
                                          )
                                        }
                                        className={`min-h-8 px-2.5 py-1 rounded-full border text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 ${
                                          active
                                            ? activeStyle
                                            : "bg-cream/50 text-stone-muted border-sand hover:border-sand-strong"
                                        }`}
                                      >
                                        {option.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {/* IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
                          Show prior unpaid occurrences so users can retroactively mark missed
                          months paid or skipped and recalculate later arrears automatically. */}
                      {commitment.priorUnpaidOccurrences.length > 0 && (
                        <div className="flex flex-col gap-2 pt-1">
                          <button
                            type="button"
                            aria-expanded={isPriorExpanded}
                            onClick={() => togglePriorExpanded(commitment.id)}
                            className="self-start text-xs font-medium text-terracotta hover:underline cursor-pointer"
                          >
                            {isPriorExpanded ? "Hide" : "Show"} prior unpaid
                            months ({commitment.priorUnpaidOccurrences.length})
                          </button>

                          {isPriorExpanded && (
                            <ul className="flex flex-col gap-1.5">
                              {commitment.priorUnpaidOccurrences.map((occ) => {
                                const isBusy = Boolean(
                                  busyOccurrenceIds[occ.id],
                                );
                                return (
                                  <li
                                    key={occ.id}
                                    className="bg-terracotta-soft/50 border border-terracotta-border rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2 flex-wrap text-xs text-ink">
                                      <span className="font-medium">
                                        {formatDateLabel(occ.dueDate)}
                                      </span>
                                      <span className="text-terracotta font-medium">
                                        {formatAmount(occ.amountDue)}
                                      </span>
                                      {occ.amountDue !== commitment.amount && (
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-ivory border border-terracotta-border text-stone-muted">
                                          snapshotted
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleOccurrenceStatusChange(
                                            commitment.id,
                                            occ.id,
                                            "paid",
                                          )
                                        }
                                        className="min-h-7 px-2.5 py-1 rounded-full bg-olive text-ivory text-xs font-medium cursor-pointer disabled:opacity-50"
                                      >
                                        Mark Paid
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleOccurrenceStatusChange(
                                            commitment.id,
                                            occ.id,
                                            "skipped",
                                          )
                                        }
                                        className="min-h-7 px-2.5 py-1 rounded-full border border-sand bg-ivory text-ink-soft text-xs font-medium cursor-pointer disabled:opacity-50"
                                      >
                                        Skip
                                      </button>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </main>
      )}

      {isIncomeModalOpen && (
        // Key by record ID so modal form state resets cleanly between creates and edits.
        <IncomeStreamModal
          key={editingIncome?.id ?? "new-income"}
          initialStream={editingIncome}
          defaultStartDate={defaultStartDate}
          onClose={() => {
            setIsIncomeModalOpen(false);
            setEditingIncome(null);
          }}
          onSave={handleSaveIncome}
        />
      )}

      {isRecurringModalOpen && (
        <RecurringCommitmentModal
          key={editingCommitment?.id ?? "new-recurring"}
          initialCommitment={editingCommitment}
          categories={categories}
          savingsGoals={savingsGoals}
          defaultStartDate={defaultStartDate}
          onClose={closeRecurringModal}
          onSave={handleSaveCommitment}
        />
      )}
    </div>
  );
};

export default RecurringPage;
