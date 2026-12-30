// The purpose of this file is to define TypeScript types for savings goals, contributions, and API payloads.

export type SavingsContributionType = "deposit" | "withdrawal";

export interface SavingsContribution {
  id: string;
  savingsGoalId: string;
  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Non-null means this entry was auto-logged by a paid recurring savings occurrence
  // and must be changed from Recurring; null marks a manual entry that can be deleted here.
  recurringOccurrenceId: string | null;
  amount: number;
  type: SavingsContributionType;
  contributedOn: string;
  notes: string | null;
  createdAt: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetDate: string | null;
  notes: string | null;
  isArchived: boolean;
  currentSaved: number;
  percentComplete: number;
  linkedRecurringCount: number;
  linkedRecurringNames: string[];
  contributions: SavingsContribution[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateSavingsGoalPayload {
  name: string;
  targetAmount: number;
  targetDate: string | null;
  notes: string | null;
}

export interface UpdateSavingsGoalPayload {
  name: string;
  targetAmount: number;
  targetDate: string | null;
  notes: string | null;
  isArchived: boolean;
}

export interface CreateSavingsContributionPayload {
  amount: number;
  type: SavingsContributionType;
  contributedOn: string;
  notes: string | null;
}
