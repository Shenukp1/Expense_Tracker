// The purpose of this file is to fetch monthly cash-flow overview and spending analytics data from the backend API.
import { apiFetch } from "./client";

export interface CashflowOverviewResponse {
  month: string;
  projectedIncome: number;
  recurringBillsTotal: number;
  recurringArrearsTotal: number;
  recurringSavingsTotal: number;
  freelySpendable: number;
  budgetBase: number;
  rolloverIn: number;
  effectiveBudget: number;
  actualExpenses: number;
  actualDeposits: number;
  remainingBudget: number;
  hasBudgetTracker: boolean;
  totalSaved: number;
  savingsGoalsCount: number;
}

export interface MonthlySpendingTrendPoint {
  monthKey: string;
  budget: number;
  effectiveBudget: number;
  expenses: number;
  deposits: number;
  netSpent: number;
}

export interface CategorySpendingBreakdownItem {
  categoryId: string | null;
  categoryName: string;
  totalSpent: number;
  count: number;
}

export interface SpendingAnalyticsResponse {
  from: string;
  to: string;
  monthlyTrend: MonthlySpendingTrendPoint[];
  categoryBreakdown: CategorySpendingBreakdownItem[];
}

export const getCashflowOverview = (
  monthKey: string,
): Promise<CashflowOverviewResponse> =>
  apiFetch<CashflowOverviewResponse>(
    `/api/dashboard/cashflow?month=${encodeURIComponent(monthKey)}`,
  );

export const getSpendingAnalytics = (
  from: string,
  to: string,
): Promise<SpendingAnalyticsResponse> =>
  apiFetch<SpendingAnalyticsResponse>(
    `/api/analytics/spending?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
