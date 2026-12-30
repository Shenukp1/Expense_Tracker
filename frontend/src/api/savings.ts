// The purpose of this file is to wrap the backend HTTP endpoints for savings goals and contributions.

import { apiFetch } from "./client";
import type {
  CreateSavingsContributionPayload,
  CreateSavingsGoalPayload,
  SavingsContribution,
  SavingsGoal,
  UpdateSavingsGoalPayload,
} from "../types/savings";

export const getSavingsGoals = (): Promise<SavingsGoal[]> =>
  apiFetch<SavingsGoal[]>("/api/savings-goals");

export const getSavingsGoal = (id: string): Promise<SavingsGoal> =>
  apiFetch<SavingsGoal>(`/api/savings-goals/${id}`);

export const createSavingsGoal = (
  payload: CreateSavingsGoalPayload,
): Promise<SavingsGoal> =>
  apiFetch<SavingsGoal>("/api/savings-goals", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateSavingsGoal = (
  id: string,
  payload: UpdateSavingsGoalPayload,
): Promise<SavingsGoal> =>
  apiFetch<SavingsGoal>(`/api/savings-goals/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteSavingsGoal = (id: string): Promise<void> =>
  apiFetch<void>(`/api/savings-goals/${id}`, {
    method: "DELETE",
  });

export const createSavingsContribution = (
  goalId: string,
  payload: CreateSavingsContributionPayload,
): Promise<SavingsContribution> =>
  apiFetch<SavingsContribution>(`/api/savings-goals/${goalId}/contributions`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const deleteSavingsContribution = (
  goalId: string,
  contributionId: string,
): Promise<void> =>
  apiFetch<void>(
    `/api/savings-goals/${goalId}/contributions/${contributionId}`,
    {
      method: "DELETE",
    },
  );
