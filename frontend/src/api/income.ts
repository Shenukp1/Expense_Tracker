// The purpose of this file is to wrap API calls for listing, creating,
// updating, and deleting income streams.

import type {
  IncomeStream,
  IncomeStreamPayload,
  IncomeStreamsResponse,
} from "../types/recurring";
import { apiFetch } from "./client";

export const getIncomeStreams = (
  month?: string,
): Promise<IncomeStreamsResponse> => {
  const query = month ? `?month=${encodeURIComponent(month)}` : "";
  return apiFetch<IncomeStreamsResponse>(`/api/income-streams${query}`);
};

export const createIncomeStream = (
  payload: IncomeStreamPayload,
): Promise<IncomeStream> =>
  apiFetch<IncomeStream>("/api/income-streams", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateIncomeStream = (
  id: string,
  payload: IncomeStreamPayload,
): Promise<IncomeStream> =>
  apiFetch<IncomeStream>(`/api/income-streams/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteIncomeStream = (id: string): Promise<void> =>
  apiFetch<void>(`/api/income-streams/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
