// The purpose of this file is to provide typed API helpers for budget trackers
// and transaction search and CRUD endpoints.

import {
  BudgetTransaction,
  MonthlyBudgetTracker,
  TransactionType,
} from "../types/monthlyBudgets";
// The purpose of this file is to provide typed API helpers for budget trackers
// and transaction search and CRUD endpoints.

import { apiFetch } from "./client";

export interface MonthBudgetInput {
  monthKey: string;
  budget: number;
}

export interface SaveTrackerPayload {
  startMonthKey: string;
  endMonthKey: string;
  carryOverFromPrevious: boolean;
  months: MonthBudgetInput[];
}

export interface SaveTransactionPayload {
  monthAllocationId?: string;
  monthKey?: string;
  categoryId: string | null;
  name: string;
  amount: number;
  type: TransactionType;
  occurredOn: string;
  notes: string | null;
}

export interface TransactionSearchParams {
  q?: string;
  categoryId?: string;
  type?: TransactionType | "";
  from?: string;
  to?: string;
}

// Strip computed rollover and transaction fields so saves send only editable inputs.
export const toSaveTrackerPayload = (
  tracker: MonthlyBudgetTracker,
): SaveTrackerPayload => ({
  startMonthKey: tracker.startMonthKey,
  endMonthKey: tracker.endMonthKey,
  carryOverFromPrevious: tracker.carryOverFromPrevious ?? true,
  months: tracker.months.map((m) => ({
    monthKey: m.monthKey,
    budget: m.budget,
  })),
});

export const getTrackers = (): Promise<MonthlyBudgetTracker[]> =>
  apiFetch<MonthlyBudgetTracker[]>("/api/trackers");

export const createTracker = (
  payload: SaveTrackerPayload,
): Promise<MonthlyBudgetTracker> =>
  apiFetch<MonthlyBudgetTracker>("/api/trackers", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateTracker = (
  id: string,
  payload: SaveTrackerPayload,
): Promise<MonthlyBudgetTracker> =>
  apiFetch<MonthlyBudgetTracker>(`/api/trackers/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteTracker = (id: string): Promise<void> =>
  apiFetch<void>(`/api/trackers/${id}`, { method: "DELETE" });

// Accepts an AbortSignal so callers can cancel stale requests while typing filters.
export const searchTransactions = (
  params: TransactionSearchParams = {},
  signal?: AbortSignal,
): Promise<BudgetTransaction[]> => {
  const query = new URLSearchParams();
  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.categoryId) query.set("categoryId", params.categoryId);
  if (params.type) query.set("type", params.type);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);

  const qs = query.toString();
  return apiFetch<BudgetTransaction[]>(
    qs ? `/api/transactions?${qs}` : "/api/transactions",
    { signal },
  );
};

export const createTransaction = (
  payload: SaveTransactionPayload,
): Promise<BudgetTransaction> =>
  apiFetch<BudgetTransaction>("/api/transactions", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateTransaction = (
  id: string,
  payload: SaveTransactionPayload,
): Promise<BudgetTransaction> =>
  apiFetch<BudgetTransaction>(`/api/transactions/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteTransaction = (id: string): Promise<void> =>
  apiFetch<void>(`/api/transactions/${id}`, { method: "DELETE" });
