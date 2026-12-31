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
import { DatePicker } from "./ui/DatePicker";
import { Select } from "./ui/Select";
import type { SelectOption } from "./ui/Select";

const TYPE_OPTIONS: readonly SelectOption[] = [
  { value: "", label: "All types" },
  { value: "expense", label: "Expense" },
  { value: "deposit", label: "Deposit" },
];

const parseTransactionTypeFilter = (value: string): TransactionType | "" =>
  value === "expense" || value === "deposit" ? value : "";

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

  const categoryOptions: SelectOption[] = [
    { value: "", label: "All categories" },
    ...categories.map(
      (cat): SelectOption => ({
        value: cat.id,
        label: cat.name,
      }),
    ),
  ];

  const fieldClasses =
    "w-full text-base sm:text-sm min-h-11 px-3.5 py-2.5 rounded-lg border border-border-strong bg-field text-text placeholder:text-text-faint focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors";

  return (
    <section
      aria-label="Search transactions"
      className="bg-surface border border-border rounded-xl p-5 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h2 className="text-lg font-semibold text-text tracking-tight">
              Transactions
            </h2>
            {!isLoading && results.length > 0 && (
              <span className="font-mono text-xs text-text-muted tabular-nums">
                {results.length === 1
                  ? "1 transaction"
                  : `${results.length} transactions`}
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted">
            Filter by keyword, category, type, or date
          </p>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-10 px-3.5 py-1.5 text-xs font-medium text-text-soft bg-surface-subtle hover:bg-border/60 border border-border-strong rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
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
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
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
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              Category
            </label>
            <Select
              id={categoryIdField}
              sheetTitle="Category"
              value={categoryId}
              options={categoryOptions}
              onChange={setCategoryId}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={typeId}
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              Type
            </label>
            <Select
              id={typeId}
              sheetTitle="Type"
              value={type}
              options={TYPE_OPTIONS}
              onChange={(nextValue: string): void =>
                setType(parseTransactionTypeFilter(nextValue))
              }
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={fromId}
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              From Date
            </label>
            <DatePicker
              id={fromId}
              sheetTitle="From Date"
              value={from}
              onChange={setFrom}
              allowClear
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={toId}
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              To Date
            </label>
            <DatePicker
              id={toId}
              sheetTitle="To Date"
              value={to}
              onChange={setTo}
              allowClear
            />
          </div>

          <div className="flex items-end sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="w-full min-h-11 px-4 py-2.5 text-sm font-semibold text-accent-fg bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text rounded-lg transition-colors cursor-pointer"
            >
              Search
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-danger-soft border border-danger-border text-danger text-xs sm:text-sm"
        >
          {error}
        </div>
      )}

      {isLoading ? (
        <p role="status" className="text-xs sm:text-sm text-text-muted py-2">
          Searching transactions…
        </p>
      ) : results.length === 0 ? (
        <p className="text-xs sm:text-sm text-text-muted py-2">
          {hasActiveFilters
            ? "No transactions match these filters."
            : "No transactions recorded yet."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <ul className="rounded-xl border border-border bg-surface-row divide-y divide-border overflow-hidden">
            {results.map((tx) => {
              const isDeposit = tx.type === "deposit";
              return (
                <li
                  key={tx.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-surface-subtle/50 transition-colors"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isDeposit ? "bg-positive" : "bg-danger"
                        }`}
                      />
                      <span className="text-sm font-medium text-text truncate">
                        {tx.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-text-muted pl-4 tabular-nums">
                      {tx.occurredOn && <span>{tx.occurredOn}</span>}
                      {tx.monthKey && (
                        <span>{formatMonthKey(tx.monthKey)}</span>
                      )}
                      {tx.categoryName && (
                        <span className="font-sans rounded-md bg-surface-subtle border border-border px-2 py-0.5 text-accent-text">
                          {tx.categoryName}
                        </span>
                      )}
                      {tx.notes && (
                        <span className="font-sans truncate max-w-64">
                          {tx.notes}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 pl-4 sm:pl-0 shrink-0">
                    <span
                      className={`font-mono text-sm font-medium tabular-nums pr-1 ${
                        isDeposit ? "text-positive" : "text-danger"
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
                        className="min-h-11 sm:min-h-10 px-3.5 py-1.5 text-xs font-medium text-text-soft bg-surface-subtle hover:bg-border/60 border border-border-strong rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
                      >
                        Edit
                      </button>
                    )}
                    {onDeleteTransaction && (
                      <button
                        type="button"
                        disabled={deletingId === tx.id}
                        onClick={() => void handleDelete(tx)}
                        className="min-h-11 sm:min-h-10 px-3.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft border border-transparent hover:border-danger-border rounded-lg transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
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
