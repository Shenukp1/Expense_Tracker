// The purpose of this file is to render the modal form for logging a manual deposit or withdrawal on a savings goal.

import { FormEvent, useEffect, useId, useState } from "react";
import { ApiError } from "../api/client";
import { createSavingsContribution } from "../api/savings";
import { useAuth } from "../context/AuthContext";
import type {
  SavingsContribution,
  SavingsContributionType,
  SavingsGoal,
} from "../types/savings";

interface SavingsContributionModalProps {
  isOpen: boolean;
  goal: SavingsGoal | null;
  onClose: () => void;
  onSaved: (goalId: string, contribution: SavingsContribution) => void;
}

// Use local calendar date so the date input defaults to the user's "today".
const getTodayIso = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
// This modal only logs manual entries (recurringOccurrenceId = null).
// Auto-logged deposits are created and removed from Recurring when a linked occurrence changes status.
export const SavingsContributionModal = ({
  isOpen,
  goal,
  onClose,
  onSaved,
}: SavingsContributionModalProps) => {
  const { formatAmount } = useAuth();
  const titleId = useId();
  const amountId = useId();
  const dateId = useId();
  const notesId = useId();

  const [type, setType] = useState<SavingsContributionType>("deposit");
  const [amount, setAmount] = useState("");
  const [contributedOn, setContributedOn] = useState(getTodayIso);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !goal) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsedAmount = Number(amount.trim());
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Amount must be greater than zero.");
      return;
    }

    // Guard against float noise while still rejecting more than 2 decimal places.
    const roundedAmount = Math.round(parsedAmount * 100) / 100;
    if (Math.abs(parsedAmount - roundedAmount) > 1e-6) {
      setError("Amount can have at most 2 decimal places.");
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(contributedOn)) {
      setError("Please choose a valid date.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createSavingsContribution(goal.id, {
        amount: roundedAmount,
        type,
        contributedOn,
        notes: notes.trim() ? notes.trim() : null,
      });
      onSaved(goal.id, created);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to log entry right now. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/35 backdrop-blur-[2px] sm:p-4"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-ivory w-full sm:max-w-md max-h-[90dvh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-sand shadow-xl flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-sand-strong" />
        </div>

        <div className="px-5 py-4 border-b border-sand flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 id={titleId} className="font-serif text-xl text-ink">
              Log Entry
            </h2>
            <p className="text-xs text-stone-muted truncate">
              {goal.name} · {formatAmount(goal.currentSaved)} of{" "}
              {formatAmount(goal.targetAmount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="min-w-10 min-h-10 flex items-center justify-center rounded-full text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-5 overflow-y-auto flex flex-col gap-4"
        >
          {error && (
            <div
              role="alert"
              className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-xs font-medium uppercase tracking-wider text-stone-muted pb-1.5">
              Entry Type
            </legend>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-cream-subtle border border-sand">
              <button
                type="button"
                aria-pressed={type === "deposit"}
                onClick={() => setType("deposit")}
                disabled={isSubmitting}
                className={`min-h-10 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  type === "deposit"
                    ? "bg-olive text-ivory"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                Deposit
              </button>
              <button
                type="button"
                aria-pressed={type === "withdrawal"}
                onClick={() => setType("withdrawal")}
                disabled={isSubmitting}
                className={`min-h-10 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  type === "withdrawal"
                    ? "bg-terracotta text-ivory"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                Withdrawal
              </button>
            </div>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={amountId}
                className="text-xs font-medium uppercase tracking-wider text-stone-muted"
              >
                Amount
              </label>
              <input
                id={amountId}
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                disabled={isSubmitting}
                placeholder="250"
                className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={dateId}
                className="text-xs font-medium uppercase tracking-wider text-stone-muted"
              >
                Date
              </label>
              <input
                id={dateId}
                type="date"
                value={contributedOn}
                onChange={(event) => setContributedOn(event.target.value)}
                disabled={isSubmitting}
                className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={notesId}
              className="text-xs font-medium uppercase tracking-wider text-stone-muted"
            >
              Notes (optional)
            </label>
            <input
              id={notesId}
              type="text"
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={isSubmitting}
              placeholder="Bonus transfer, refund, etc."
              className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-sand">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-11 px-5 py-2.5 rounded-full border border-sand text-sm font-medium text-ink-soft hover:bg-cream-subtle transition-colors cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft text-ivory text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {isSubmitting
                ? "Saving…"
                : type === "deposit"
                  ? "Log Deposit"
                  : "Log Withdrawal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
