import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MonthlyBudgetTracker } from "../../types/monthlyBudgets";
import { MonthlyBudgetTrackerCard } from "./MonthlyBudgetTrackerCard";

const createMultiMonthTracker = (): MonthlyBudgetTracker => ({
  id: "tracker-1",
  startMonthKey: "2026-12",
  endMonthKey: "2027-02",
  months: [
    {
      monthKey: "2026-12",
      year: 2026,
      month: 11,
      budget: 1000,
      transactions: [
        { id: "t1", name: "Groceries", amount: 300, type: "expense" },
        { id: "t2", name: "Cashback", amount: 50, type: "deposit" },
      ],
    },
    {
      monthKey: "2027-01",
      year: 2027,
      month: 0,
      budget: 1500,
      transactions: [
        { id: "t3", name: "Utilities", amount: 250.5, type: "expense" },
      ],
    },
    {
      monthKey: "2027-02",
      year: 2027,
      month: 1,
      budget: 500,
      transactions: [
        { id: "t4", name: "Refund", amount: 100.5, type: "deposit" },
      ],
    },
  ],
});

describe("MonthlyBudgetTrackerCard", () => {
  it("displays multi-month range and month-count badge", () => {
    render(
      <MonthlyBudgetTrackerCard
        tracker={createMultiMonthTracker()}
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("Dec 2026 – Feb 2027")).toBeInTheDocument();
    expect(screen.getByText("3 months")).toBeInTheDocument();
  });

  it("displays single-month range and singular badge", () => {
    const tracker: MonthlyBudgetTracker = {
      id: "tracker-single",
      startMonthKey: "2026-12",
      endMonthKey: "2026-12",
      months: [
        {
          monthKey: "2026-12",
          year: 2026,
          month: 11,
          budget: 1200,
          transactions: [],
        },
      ],
    };

    render(
      <MonthlyBudgetTrackerCard
        tracker={tracker}
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("1 month")).toBeInTheDocument();
  });

  it("computes total budget, net used, remaining, and progress bar aria values", () => {
    // totalBudget = 3000, expenses = 550.5, deposits = 150.5
    // netUsed = 400, remaining = 2600, percentUsed = Math.round(400 / 3000 * 100) = 13
    render(
      <MonthlyBudgetTrackerCard
        tracker={createMultiMonthTracker()}
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("$3,000")).toBeInTheDocument();
    expect(screen.getByText("$400")).toBeInTheDocument();
    expect(screen.getByText("$2,600")).toBeInTheDocument();
    expect(screen.getByText("13%")).toBeInTheDocument();

    const progressBar = screen.getByRole("progressbar");
    expect(progressBar).toHaveAttribute("aria-valuenow", "13");
    expect(progressBar).toHaveAttribute("aria-valuemin", "0");
    expect(progressBar).toHaveAttribute("aria-valuemax", "100");
    expect(progressBar.className).toContain("bg-indigo-600");
    expect(progressBar.className).not.toContain("bg-rose-500");
  });

  it("handles over-budget state with rose progress bar and clamped percentage", () => {
    const tracker: MonthlyBudgetTracker = {
      id: "tracker-over",
      startMonthKey: "2026-12",
      endMonthKey: "2026-12",
      months: [
        {
          monthKey: "2026-12",
          year: 2026,
          month: 11,
          budget: 500,
          transactions: [
            { id: "t1", name: "Repair", amount: 750.25, type: "expense" },
            { id: "t2", name: "Rebate", amount: 50, type: "deposit" },
          ],
        },
      ],
    };

    render(
      <MonthlyBudgetTrackerCard
        tracker={tracker}
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("$500")).toBeInTheDocument();
    expect(screen.getByText("$700.25")).toBeInTheDocument();
    expect(screen.getByText("-$200.25")).toBeInTheDocument();

    const progressBar = screen.getByRole("progressbar");
    expect(progressBar).toHaveAttribute("aria-valuenow", "100");
    expect(progressBar.className).toContain("bg-rose-500");
  });

  it("clamps netUsed to 0 when deposits exceed expenses and handles zero budget", () => {
    const tracker: MonthlyBudgetTracker = {
      id: "tracker-zero",
      startMonthKey: "2026-12",
      endMonthKey: "2026-12",
      months: [
        {
          monthKey: "2026-12",
          year: 2026,
          month: 11,
          budget: 0,
          transactions: [
            { id: "t1", name: "Bonus", amount: 200, type: "deposit" },
            { id: "t2", name: "Coffee", amount: 10, type: "expense" },
          ],
        },
      ],
    };

    render(
      <MonthlyBudgetTrackerCard
        tracker={tracker}
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getAllByText("$0")).toHaveLength(2);
    expect(screen.getByText("$190")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
  });

  it("calls onEdit and onAddTransactions with the tracker", async () => {
    const user = userEvent.setup();
    const tracker = createMultiMonthTracker();
    const onEdit = vi.fn();
    const onAddTransactions = vi.fn();

    render(
      <MonthlyBudgetTrackerCard
        tracker={tracker}
        onEdit={onEdit}
        onAddTransactions={onAddTransactions}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(tracker);

    await user.click(screen.getByRole("button", { name: "Add transactions" }));
    expect(onAddTransactions).toHaveBeenCalledTimes(1);
    expect(onAddTransactions).toHaveBeenCalledWith(tracker);
  });
});
