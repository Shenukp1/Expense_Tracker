// The purpose of this file is to define TypeScript types for income streams,
// recurring commitments, occurrences, and API payloads.

export type IncomeCadence =
  | "weekly"
  | "biweekly"
  | "monthly"
  | "annual"
  | "one_time";

export type RecurringCadence = "weekly" | "biweekly" | "monthly" | "annual";

export type CommitmentType = "bill" | "savings";

export type OccurrenceStatus = "unpaid" | "paid" | "skipped";

export interface IncomeStream {
  id: string;
  name: string;
  amount: number;
  cadence: IncomeCadence;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  notes: string | null;
  projectedMonthlyAmount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncomeStreamsResponse {
  streams: IncomeStream[];
  month: string | null;
  projectedMonthlyTotal: number | null;
}

export interface IncomeStreamPayload {
  name: string;
  amount: number;
  cadence: IncomeCadence;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  notes: string | null;
}

// IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
// Occurrences keep their snapshotted amountDue from generation time, so the arrears
// totals on RecurringCommitmentMonth are computed dynamically from those rows.
export interface RecurringOccurrence {
  id: string;
  recurringCommitmentId: string;
  dueDate: string;
  amountDue: number;
  status: OccurrenceStatus;
  paidAt: string | null;
  transactionId: string | null;
}

export interface RecurringCommitment {
  id: string;
  name: string;
  amount: number;
  commitmentType: CommitmentType;
  cadence: RecurringCadence;
  startDate: string;
  endDate: string | null;
  categoryId: string | null;
  categoryName: string | null;
  savingsGoalId: string | null;
  savingsGoalName: string | null;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringCommitmentMonth {
  id: string;
  name: string;
  amount: number;
  commitmentType: CommitmentType;
  cadence: RecurringCadence;
  startDate: string;
  endDate: string | null;
  categoryId: string | null;
  categoryName: string | null;
  savingsGoalId: string | null;
  savingsGoalName: string | null;
  isActive: boolean;
  notes: string | null;
  currentMonthOccurrences: RecurringOccurrence[];
  priorUnpaidOccurrences: RecurringOccurrence[];
  unpaidCount: number;
  unpaidMultiplier: number;
  cumulativeAmountDue: number;
  carriedArrearsAmount: number;
  dueThisMonthAmount: number;
  paidThisMonthAmount: number;
}

export interface RecurringMonthSummary {
  dueThisMonth: number;
  carriedArrears: number;
  paid: number;
}

export interface RecurringMonthResponse {
  month: string;
  summary: RecurringMonthSummary;
  commitments: RecurringCommitmentMonth[];
}

export interface RecurringCommitmentPayload {
  name: string;
  amount: number;
  commitmentType: CommitmentType;
  cadence: RecurringCadence;
  startDate: string;
  endDate: string | null;
  categoryId: string | null;
  savingsGoalId: string | null;
  isActive: boolean;
  notes: string | null;
}

export interface UpdateOccurrencePayload {
  status: OccurrenceStatus;
  postToBudget?: boolean;
  categoryId?: string | null;
}

export interface CategoryOption {
  id: string;
  name: string;
  createdAt: string;
}
