// The purpose of this file is to render the modal form for creating, editing, and archiving a savings goal.

import { FormEvent, useEffect, useId, useState } from "react";
import { ApiError } from "../api/client";
import { createSavingsGoal, updateSavingsGoal } from "../api/savings";
import type { SavingsGoal } from "../types/savings";

interface SavingsGoalModalProps {
  isOpen: boolean;
  goal: SavingsGoal | null;
  onClose: () => void;
  onSaved: (goal: SavingsGoal) => void;
}

export const SavingsGoalModal = ({
  isOpen,
  goal,
  onClose,
  onSaved,
}: SavingsGoalModalProps) => {
  const titleId = useId();
  const nameId = useId();
  const targetAmountId = useId();
  const targetDateId = useId();
  const notesId = useId();
  const archivedId = useId();

  const [name, setName] = useState(goal?.name ?? "");
  const [targetAmount, setTargetAmount] = useState(
    goal ? String(goal.targetAmount) : "",
  );
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? "");
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [isArchived, setIsArchived] = useState(goal?.isArchived ?? false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = goal !== null;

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

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Goal name is required.");
      return;
    }

    const parsedAmount = Number(targetAmount.trim());
    if (!targetAmount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Target amount must be greater than zero.");
      return;
    }

    // Guard against float noise while still rejecting more than 2 decimal places.
    const roundedAmount = Math.round(parsedAmount * 100) / 100;
    if (Math.abs(parsedAmount - roundedAmount) > 1e-6) {
      setError("Target amount can have at most 2 decimal places.");
      return;
    }

    const payload = {
      name: trimmedName,
      targetAmount: roundedAmount,
      targetDate: targetDate.trim() ? targetDate.trim() : null,
      notes: notes.trim() ? notes.trim() : null,
    };

    setIsSubmitting(true);
    try {
      const saved = isEditing
        ? await updateSavingsGoal(goal.id, { ...payload, isArchived })
        : await createSavingsGoal(payload);
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to save goal right now. Please try again.",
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
        className="bg-ivory w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-sand shadow-xl flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-sand-strong" />
        </div>

        <div className="px-5 py-4 border-b border-sand flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-serif text-xl text-ink">
            {isEditing ? "Edit Savings Goal" : "New Savings Goal"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="min-w-10 min-h-10 flex items-center justify-center rounded-full text-stone-muted hover:text-ink hover:bg-cream-subtle transition-colors cursor-pointer disabled:opacity-50"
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

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={nameId}
              className="text-xs font-medium uppercase tracking-wider text-stone-muted"
            >
              Goal Name
            </label>
            <input
              id={nameId}
              type="text"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={isSubmitting}
              placeholder="Emergency Fund"
              className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={targetAmountId}
                className="text-xs font-medium uppercase tracking-wider text-stone-muted"
              >
                Target Amount
              </label>
              <input
                id={targetAmountId}
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                value={targetAmount}
                onChange={(event) => setTargetAmount(event.target.value)}
                disabled={isSubmitting}
                placeholder="5000"
                className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={targetDateId}
                className="text-xs font-medium uppercase tracking-wider text-stone-muted"
              >
                Target Date (optional)
              </label>
              <input
                id={targetDateId}
                type="date"
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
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
            <textarea
              id={notesId}
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={isSubmitting}
              placeholder="What this goal covers or milestone reminders"
              className="w-full rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors resize-none disabled:opacity-60"
            />
          </div>

          {isEditing && (
            <label
              htmlFor={archivedId}
              className="flex items-center justify-between gap-3 rounded-xl border border-sand bg-cream-subtle/60 px-4 py-3 cursor-pointer"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-ink">
                  Archive goal
                </span>
                <span className="text-xs text-stone-muted">
                  Move this goal out of the active list while keeping its
                  history.
                </span>
              </div>
              <input
                id={archivedId}
                type="checkbox"
                checked={isArchived}
                onChange={(event) => setIsArchived(event.target.checked)}
                disabled={isSubmitting}
                className="w-4 h-4 accent-ink cursor-pointer"
              />
            </label>
          )}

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
                : isEditing
                  ? "Save Changes"
                  : "Create Goal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
