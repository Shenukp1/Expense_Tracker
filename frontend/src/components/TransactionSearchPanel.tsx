// The purpose of this file is to render keyword, category, type, and date-range
// search controls and results for a user's transactions.

import { useEffect, useId, useState } from "react";
import type { CurrencyCode } from "../api/auth";
import type { CategoryDto } from "../api/categories";
import { searchTransactions } from "../api/trackers";
import {
  BudgetTransaction,
  TransactionType,
  formatMonthKey,
} from "../types/monthlyBudgets";
import { formatCurrency } from "../utils/currency";

export interface TransactionSearchPanelProps {
  categories: CategoryDto[];
  currencyCode?: CurrencyCode;
  refreshKey?: number;
  onEditTransaction?: (transaction: BudgetTransaction) => void;
  onDeleteTransaction?: (transaction: BudgetTransaction) => Promise<void> | void;
}

export const TransactionSearchPanel = ({
  categories,
  currencyCode = "USD",
  refreshKey = 0,
  onEditTransaction,
  onDeleteTransaction,
}: TransactionSearchPanelProps) => {
  const queryId = useId();
  const categoryIdField = useId();
  const typeId = useId();
  const fromId = useId();
  const toId = useId();

  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [type, setType] = useState<TransactionType | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [searchVersion, setSearchVersion] = useState(0);

  const [results, setResults] = useState<BudgetTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const hasActiveFilters = Boolean(
    q.trim() || categoryId || type || from || to,
  );

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Debounce keyword typing (150ms) and abort stale requests with AbortController
  // so slower earlier responses can never overwrite newer filter results.
  useEffect(() => {
    const controller = new AbortController();
    const delay = q.trim().length > 0 ? 150 : 0;

    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError(null);

      void searchTransactions(
        {
          q,
          categoryId: categoryId || undefined,
          type: type || undefined,
          from: from || undefined,
          to: to || undefined,
        },
        controller.signal,
      )
        .then((data) => {
          if (!controller.signal.aborted) {
            setResults(data);
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setError(
            err instanceof Error
              ? err.message
              : "Failed to search transactions.",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsLoading(false);
          }
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q, categoryId, type, from, to, refreshKey, searchVersion]);

  const handleClear = () => {
    setQ("");
    setCategoryId("");
    setType("");
    setFrom("");
    setTo("");
  };

  const handleDelete = async (tx: BudgetTransaction) => {
    if (!onDeleteTransaction || deletingId !== null) return;
    setError(null);
    setDeletingId(tx.id);
    try {
      await onDeleteTransaction(tx);
      setSearchVersion((v) => v + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete transaction.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const fieldClasses =
    "w-full text-base sm:text-sm min-h-11 px-3 py-2.5 rounded-xl border border-sand bg-white text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors";

  return (
    <section
      aria-label="Search transactions"
      className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
            Search & Filter
          </span>
          <h2 className="font-serif text-xl text-ink tracking-tight">
            Transactions
          </h2>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-10 px-3.5 py-1.5 text-xs font-medium text-ink-soft bg-cream hover:bg-cream-subtle border border-sand rounded-full transition-colors cursor-pointer shrink-0"
          >
            Clear Filters
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearchVersion((v) => v + 1);
        }}
        className="flex flex-col gap-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
            <label
              htmlFor={queryId}
              className="text-xs font-medium text-stone-muted"
            >
              Keyword
            </label>
            <input
              id={queryId}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or notes…"
              className={fieldClasses}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={categoryIdField}
              className="text-xs font-medium text-stone-muted"
            >
              Category
            </label>
            <select
              id={categoryIdField}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={fieldClasses}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={typeId}
              className="text-xs font-medium text-stone-muted"
            >
              Type
            </label>
            <select
              id={typeId}
              value={type}
              onChange={(e) => setType(e.target.value as TransactionType | "")}
              className={fieldClasses}
            >
              <option value="">All types</option>
              <option value="expense">Expense</option>
              <option value="deposit">Deposit</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={fromId}
              className="text-xs font-medium text-stone-muted"
            >
              From Date
            </label>
            <input
              id={fromId}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={fieldClasses}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={toId}
              className="text-xs font-medium text-stone-muted"
            >
              To Date
            </label>
            <input
              id={toId}
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={fieldClasses}
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full min-h-11 px-4 py-2.5 text-sm font-medium text-ivory bg-ink hover:bg-ink-soft rounded-full transition-colors cursor-pointer"
            >
              Search
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-terracotta-soft border border-terracotta-border text-terracotta text-xs sm:text-sm"
        >
          {error}
        </div>
      )}

      {isLoading ? (
        <p role="status" className="text-xs sm:text-sm text-stone-muted py-2">
          Searching transactions…
        </p>
      ) : results.length === 0 ? (
        <p className="text-xs sm:text-sm text-stone-muted py-2">
          {hasActiveFilters
            ? "No transactions match these filters."
            : "No transactions recorded yet."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-stone-muted">
            {results.length === 1
              ? "1 transaction"
              : `${results.length} transactions`}
          </span>
          <ul className="rounded-xl border border-sand bg-white divide-y divide-sand overflow-hidden">
            {results.map((tx) => {
              const isDeposit = tx.type === "deposit";
              return (
                <li
                  key={tx.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isDeposit ? "bg-olive" : "bg-terracotta"
                        }`}
                      />
                      <span className="text-sm font-medium text-ink truncate">
                        {tx.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-muted pl-4">
                      {tx.occurredOn && <span>{tx.occurredOn}</span>}
                      {tx.monthKey && (
                        <span>{formatMonthKey(tx.monthKey)}</span>
                      )}
                      {tx.categoryName && (
                        <span className="rounded-full bg-cream-subtle border border-sand px-2 py-0.5 text-ink-soft">
                          {tx.categoryName}
                        </span>
                      )}
                      {tx.notes && (
                        <span className="truncate max-w-64">{tx.notes}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 pl-4 sm:pl-0 shrink-0">
                    <span
                      className={`font-serif text-base ${
                        isDeposit ? "text-olive" : "text-terracotta"
                      }`}
                    >
                      {isDeposit
                        ? `+${formatCurrency(tx.amount, currencyCode)}`
                        : `-${formatCurrency(tx.amount, currencyCode)}`}
                    </span>
                    {onEditTransaction && (
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="min-h-9 px-3 py-1 text-xs font-medium text-ink-soft bg-cream hover:bg-cream-subtle border border-sand rounded-full transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                    {onDeleteTransaction && (
                      <button
                        type="button"
                        disabled={deletingId === tx.id}
                        onClick={() => void handleDelete(tx)}
                        className="min-h-9 px-3 py-1 text-xs font-medium text-terracotta hover:bg-terracotta-soft border border-transparent hover:border-terracotta-border rounded-full transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
