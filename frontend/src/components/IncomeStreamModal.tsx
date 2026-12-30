// The purpose of this file is to render the modal form for creating and
// editing income streams.

import { FormEvent, useEffect, useState } from "react";
import type {
  IncomeCadence,
  IncomeStream,
  IncomeStreamPayload,
} from "../types/recurring";

interface IncomeStreamModalProps {
  initialStream: IncomeStream | null;
  defaultStartDate: string;
  onClose: () => void;
  onSave: (payload: IncomeStreamPayload) => Promise<void>;
}

const CADENCE_OPTIONS: { value: IncomeCadence; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Biweekly" },
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
  { value: "one_time", label: "One-time" },
];

export const IncomeStreamModal = ({
  initialStream,
  defaultStartDate,
  onClose,
  onSave,
}: IncomeStreamModalProps) => {
  const [name, setName] = useState(initialStream?.name ?? "");
  const [amount, setAmount] = useState(
    initialStream ? String(initialStream.amount) : "",
  );
  const [cadence, setCadence] = useState<IncomeCadence>(
    initialStream?.cadence ?? "biweekly",
  );
  const [startDate, setStartDate] = useState(
    initialStream?.startDate ?? defaultStartDate,
  );
  const [endDate, setEndDate] = useState(initialStream?.endDate ?? "");
  const [isActive, setIsActive] = useState(initialStream?.isActive ?? true);
  const [notes, setNotes] = useState(initialStream?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const parsedAmount = Number(amount);

    if (!trimmedName) {
      setError("Name is required.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Amount must be greater than zero.");
      return;
    }
    if (!startDate) {
      setError("Start date is required.");
      return;
    }
    if (endDate && endDate < startDate) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        name: trimmedName,
        amount: Math.round(parsedAmount * 100) / 100,
        cadence,
        startDate,
        endDate: endDate || null,
        isActive,
        notes: notes.trim() || null,
      });
    } catch (err) {
      // Keep the modal open on failure so the user does not lose their entries.
      setError(
        err instanceof Error ? err.message : "Failed to save income stream.",
      );
      setIsSubmitting(false);
    }
  };

  const title = initialStream ? "Edit Income Stream" : "Add Income Stream";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="income-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-md bg-ivory border border-sand rounded-2xl shadow-xl p-6 flex flex-col gap-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2
              id="income-modal-title"
              className="font-serif text-2xl text-ink tracking-tight"
            >
              {title}
            </h2>
            <p className="text-xs text-stone-muted">
              Track regular paychecks, side income, or one-time inflows.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full border border-sand hover:border-sand-strong text-stone-muted hover:text-ink flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-3.5 py-2.5 text-xs"
            >
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
            Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder="e.g. Primary Paycheck"
              className="w-full rounded-xl border border-sand bg-cream/60 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
              Amount
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-sand bg-cream/60 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
                required
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
              Cadence
              <select
                value={cadence}
                onChange={(e) => setCadence(e.target.value as IncomeCadence)}
                className="w-full rounded-xl border border-sand bg-cream/60 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
              >
                {CADENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
              Start date
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-sand bg-cream/60 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
                required
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
              End date (optional)
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-sand bg-cream/60 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
            Notes (optional)
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Optional details…"
              className="w-full rounded-xl border border-sand bg-cream/60 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink resize-none"
            />
          </label>

          <label className="flex items-center gap-2.5 text-xs text-ink-soft cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-ink"
            />
            Active (include in monthly projection)
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 px-4 py-2 rounded-full border border-sand hover:border-sand-strong text-xs font-medium text-ink-soft cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-10 px-5 py-2 rounded-full bg-ink hover:bg-ink-soft text-ivory text-xs font-medium cursor-pointer transition-colors disabled:opacity-60"
            >
              {isSubmitting
                ? "Saving…"
                : initialStream
                  ? "Save Changes"
                  : "Add Income"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
