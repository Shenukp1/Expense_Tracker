// The purpose of this file is to wrap API calls for recurring commitments,
// monthly views, archiving, occurrence status updates, and categories.

import type {
  CategoryOption,
  RecurringCommitment,
  RecurringCommitmentPayload,
  RecurringMonthResponse,
  RecurringOccurrence,
  UpdateOccurrencePayload,
} from "../types/recurring";
import { apiFetch } from "./client";

export const getRecurringMonth = (
  month: string,
): Promise<RecurringMonthResponse> =>
  apiFetch<RecurringMonthResponse>(
    `/api/recurring?month=${encodeURIComponent(month)}`,
  );

export const createRecurringCommitment = (
  payload: RecurringCommitmentPayload,
): Promise<RecurringCommitment> =>
  apiFetch<RecurringCommitment>("/api/recurring", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateRecurringCommitment = (
  id: string,
  payload: RecurringCommitmentPayload,
): Promise<RecurringCommitment> =>
  apiFetch<RecurringCommitment>(`/api/recurring/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const archiveRecurringCommitment = (
  id: string,
): Promise<RecurringCommitment> =>
  apiFetch<RecurringCommitment>(`/api/recurring/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

export const updateOccurrenceStatus = (
  id: string,
  payload: UpdateOccurrencePayload,
): Promise<RecurringOccurrence> =>
  apiFetch<RecurringOccurrence>(
    `/api/recurring/occurrences/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );

export const getRecurringCategories = (): Promise<CategoryOption[]> =>
  apiFetch<CategoryOption[]>("/api/categories");
