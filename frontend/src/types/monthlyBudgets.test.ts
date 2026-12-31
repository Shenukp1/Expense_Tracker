// The purpose of this file is to test the date-range and data-preservation
// helpers used by the Monthly Budget Tracker modals.

import { describe, expect, it } from "vitest";
import {
  MonthAllocation,
  MonthlyBudgetTracker,
  buildMonthRange,
  formatMonthKey,
  formatOverlapError,
  getCurrentLocalDate,
  getOverlappingMonthKeys,
  getRemovedMonthsWithTransactions,
  sortTrackersChronologically,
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

  it("detects overlapping months across trackers and excludes the edited tracker", () => {
    const existingTrackers: MonthlyBudgetTracker[] = [
      {
        id: "tracker-1",
        startMonthKey: "2026-12",
        endMonthKey: "2027-02",
        months: buildMonthRange("2026-12", "2027-02"),
      },
      {
        id: "tracker-2",
        startMonthKey: "2027-04",
        endMonthKey: "2027-05",
        months: buildMonthRange("2027-04", "2027-05"),
      },
    ];

    expect(
      getOverlappingMonthKeys("2027-02", "2027-03", existingTrackers),
    ).toEqual(["2027-02"]);
    expect(
      getOverlappingMonthKeys("2027-01", "2027-04", existingTrackers),
    ).toEqual(["2027-01", "2027-02", "2027-04"]);
    expect(
      getOverlappingMonthKeys("2027-03", "2027-03", existingTrackers),
    ).toEqual([]);
    expect(
      getOverlappingMonthKeys(
        "2026-12",
        "2027-02",
        existingTrackers,
        "tracker-1",
      ),
    ).toEqual([]);
    expect(
      getOverlappingMonthKeys("2027-05", "2027-01", existingTrackers),
    ).toEqual([]);
  });

  it("formats singular and plural overlap error messages", () => {
    expect(formatOverlapError([])).toBeNull();
    expect(formatOverlapError(["2027-02"])).toBe(
      "Cannot overlap existing budget months: Feb 2027 already exists in another tracker.",
    );
    expect(formatOverlapError(["2027-01", "2027-02"])).toBe(
      "Cannot overlap existing budget months: Jan 2027, Feb 2027 already exist in another tracker.",
    );
  });

  it("sorts trackers chronologically across year boundaries without mutating input", () => {
    const janNextYear: MonthlyBudgetTracker = {
      id: "jan-2027",
      startMonthKey: "2027-01",
      endMonthKey: "2027-01",
      months: buildMonthRange("2027-01", "2027-01"),
    };
    const febThisYear: MonthlyBudgetTracker = {
      id: "feb-2026",
      startMonthKey: "2026-02",
      endMonthKey: "2026-02",
      months: buildMonthRange("2026-02", "2026-02"),
    };
    const decThisYear: MonthlyBudgetTracker = {
      id: "dec-2026",
      startMonthKey: "2026-12",
      endMonthKey: "2026-12",
      months: buildMonthRange("2026-12", "2026-12"),
    };
    const janThisYear: MonthlyBudgetTracker = {
      id: "jan-2026",
      startMonthKey: "2026-01",
      endMonthKey: "2026-01",
      months: buildMonthRange("2026-01", "2026-01"),
    };

    const input = [janNextYear, febThisYear, decThisYear, janThisYear];
    const sorted = sortTrackersChronologically(input);

    expect(sorted.map((t) => t.id)).toEqual([
      "jan-2026",
      "feb-2026",
      "dec-2026",
      "jan-2027",
    ]);
    // Verify input array order was not mutated
    expect(input.map((t) => t.id)).toEqual([
      "jan-2027",
      "feb-2026",
      "dec-2026",
      "jan-2026",
    ]);
  });

  it("formats the current local date with zero-padded month and day", () => {
    expect(getCurrentLocalDate(new Date(2026, 3, 5))).toBe("2026-04-05");
    expect(getCurrentLocalDate(new Date(2026, 11, 30))).toBe("2026-12-30");
  });
});
