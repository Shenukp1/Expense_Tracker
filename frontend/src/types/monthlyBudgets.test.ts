// The purpose of this file is to test the date-range and data-preservation
// helpers used by the Monthly Budget Tracker modals.

import { describe, expect, it } from "vitest";
import {
  MonthAllocation,
  buildMonthRange,
  formatMonthKey,
  getRemovedMonthsWithTransactions,
  toMonthKey,
} from "./monthlyBudgets";

describe("monthlyBudgets helpers", () => {
  it("formats month keys and display labels consistently", () => {
    expect(toMonthKey(2026, 0)).toBe("2026-01");
    expect(toMonthKey(2026, 11)).toBe("2026-12");
    expect(formatMonthKey("2026-12")).toBe("Dec 2026");
  });

  it("generates all months inclusively across a year boundary", () => {
    const months = buildMonthRange("2026-12", "2027-02");

    expect(months.map((m) => m.monthKey)).toEqual([
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(buildMonthRange("2027-03", "2027-01")).toEqual([]);
  });

  it("preserves existing budgets and transactions when expanding a range", () => {
    const existingMonths: MonthAllocation[] = [
      {
        monthKey: "2027-01",
        year: 2027,
        month: 0,
        budget: 1500,
        transactions: [
          { id: "tx-1", name: "Groceries", amount: 120, type: "expense" },
        ],
      },
    ];

    const resized = buildMonthRange("2026-12", "2027-02", existingMonths);

    expect(resized[0].budget).toBe(0);
    expect(resized[1].budget).toBe(1500);
    expect(resized[1].transactions).toHaveLength(1);
    expect(resized[2].budget).toBe(0);
  });

  it("flags removed months only when they contain transactions", () => {
    const existingMonths: MonthAllocation[] = [
      {
        monthKey: "2026-12",
        year: 2026,
        month: 11,
        budget: 1000,
        transactions: [], // empty: safe to remove
      },
      {
        monthKey: "2027-01",
        year: 2027,
        month: 0,
        budget: 1000,
        transactions: [
          { id: "tx-1", name: "Rent", amount: 900, type: "expense" },
        ], // still inside new range: safe
      },
      {
        monthKey: "2027-02",
        year: 2027,
        month: 1,
        budget: 1000,
        transactions: [
          { id: "tx-2", name: "Electric", amount: 80, type: "expense" },
        ], // removed AND has transaction: must block
      },
    ];

    const blocked = getRemovedMonthsWithTransactions(
      "2027-01",
      "2027-01",
      existingMonths,
    );

    expect(blocked.map((m) => m.monthKey)).toEqual(["2027-02"]);
  });
});
