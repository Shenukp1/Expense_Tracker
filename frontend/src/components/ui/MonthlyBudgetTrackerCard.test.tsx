// The purpose of this file is to test MonthlyBudgetTrackerCard budget math,
// rollover badges, currency formatting, over-budget states, and click/keyboard actions.

import { fireEvent, render, screen } from "@testing-library/react";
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
  it("displays multi-month range and month count", () => {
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

  it("displays single-month range and singular count", () => {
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

  it("computes total budget, net used, remaining, and decreasing olive progress bar aria values", () => {
    // totalBudget = 3000, expenses = 550.5, deposits = 150.5
    // netUsed = 400, remaining = 2600, percentRemaining = Math.round(2600 / 3000 * 100) = 87
    render(
      <MonthlyBudgetTrackerCard
        tracker={createMultiMonthTracker()}
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("$3,000")).toBeInTheDocument();
    expect(screen.getByText("total budget")).toBeInTheDocument();
    expect(screen.getByText("$400")).toBeInTheDocument();
    expect(screen.getByText("$2,600 left")).toBeInTheDocument();
    expect(screen.getByText("87%")).toBeInTheDocument();

    const progressBar = screen.getByRole("progressbar", {
      name: "Overall budget remaining",
    });
    expect(progressBar).toHaveAttribute("aria-valuenow", "87");
    expect(progressBar).toHaveAttribute("aria-valuemin", "0");
    expect(progressBar).toHaveAttribute("aria-valuemax", "100");
    expect(progressBar).toHaveStyle({ width: "87%" });
    expect(progressBar.className).toContain("bg-positive");
    expect(progressBar.className).not.toContain("bg-danger");
  });

  it("handles over-budget state with terracotta track, 0% remaining bar, and error text", () => {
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
    const remainingText = screen.getByText("-$200.25 left");
    expect(remainingText.parentElement?.className).toContain("text-danger");

    const progressBar = screen.getByRole("progressbar");
    expect(progressBar).toHaveAttribute("aria-valuenow", "0");
    expect(progressBar).toHaveStyle({ width: "0%" });
    expect(progressBar.className).toContain("bg-danger");
    expect(progressBar.parentElement?.className).toContain(
      "bg-danger-soft",
    );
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
    expect(screen.getByText("$190 left")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
  });

  it("clamps remaining bar to 100% when deposits exceed expenses on a positive budget", () => {
    const tracker: MonthlyBudgetTracker = {
      id: "tracker-surplus",
      startMonthKey: "2026-12",
      endMonthKey: "2026-12",
      months: [
        {
          monthKey: "2026-12",
          year: 2026,
          month: 11,
          budget: 500,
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

    expect(screen.getByText("$690 left")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    const progressBar = screen.getByRole("progressbar", {
      name: "Overall budget remaining",
    });
    expect(progressBar).toHaveAttribute("aria-valuenow", "100");
    expect(progressBar).toHaveStyle({ width: "100%" });
    expect(progressBar.className).toContain("bg-positive");
  });

  it("opens transactions on View button or card click/keyboard and isolates Edit button", async () => {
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

    const viewButton = screen.getByRole("button", { name: "View" });
    expect(viewButton).toHaveClass(
      "opacity-100",
      "sm:opacity-0",
      "sm:group-hover:opacity-100",
    );
    await user.click(viewButton);
    expect(onAddTransactions).toHaveBeenCalledTimes(1);
    expect(onAddTransactions).toHaveBeenCalledWith(tracker);
    expect(onEdit).not.toHaveBeenCalled();

    const editButton = screen.getByRole("button", { name: "Edit" });
    await user.click(editButton);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(tracker);
    expect(onAddTransactions).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(editButton, { key: "Enter" });
    expect(onAddTransactions).toHaveBeenCalledTimes(1);

    const card = screen.getByRole("article");
    await user.click(card);
    expect(onAddTransactions).toHaveBeenCalledTimes(2);
    expect(onAddTransactions).toHaveBeenCalledWith(tracker);

    card.focus();
    await user.keyboard("{Enter}");
    expect(onAddTransactions).toHaveBeenCalledTimes(3);

    await user.keyboard(" ");
    expect(onAddTransactions).toHaveBeenCalledTimes(4);
  });

  it("displays positive and negative rollover badges, effective budget, and CAD currency", () => {
    const surplusTracker: MonthlyBudgetTracker = {
      id: "tracker-surplus",
      startMonthKey: "2026-08",
      endMonthKey: "2026-08",
      carryOverFromPrevious: true,
      months: [
        {
          monthKey: "2026-08",
          year: 2026,
          month: 7,
          budget: 1000,
          rolloverIn: 250,
          effectiveBudget: 1250,
          totalExpenses: 200,
          totalDeposits: 0,
          endingBalance: 1050,
          transactions: [],
        },
      ],
    };

    const { rerender } = render(
      <MonthlyBudgetTrackerCard
        tracker={surplusTracker}
        currencyCode="CAD"
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("CA$1,250")).toBeInTheDocument();
    expect(screen.getByText("effective budget")).toBeInTheDocument();
    expect(screen.getByText("+CA$250 rollover")).toHaveClass("text-positive");
    expect(screen.getByText("CA$1,000 base")).toBeInTheDocument();
    expect(screen.getByText("CA$1,050 left")).toBeInTheDocument();
    expect(screen.getByText("84%")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Overall budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "84");

    const deficitTracker: MonthlyBudgetTracker = {
      id: "tracker-deficit",
      startMonthKey: "2026-09",
      endMonthKey: "2026-09",
      carryOverFromPrevious: true,
      months: [
        {
          monthKey: "2026-09",
          year: 2026,
          month: 8,
          budget: 800,
          rolloverIn: -300,
          effectiveBudget: 500,
          totalExpenses: 600,
          totalDeposits: 0,
          endingBalance: -100,
          transactions: [],
        },
      ],
    };

    rerender(
      <MonthlyBudgetTrackerCard
        tracker={deficitTracker}
        currencyCode="USD"
        onEdit={vi.fn()}
        onAddTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText("$500")).toBeInTheDocument();
    expect(screen.getByText("-$300 rollover")).toHaveClass("text-danger");
    expect(screen.getByText("$800 base")).toBeInTheDocument();
    expect(screen.getByText("-$100 left").parentElement).toHaveClass(
      "text-danger",
    );
    expect(screen.getByText("0%")).toBeInTheDocument();
    const deficitBar = screen.getByRole("progressbar", {
      name: "Overall budget remaining",
    });
    expect(deficitBar).toHaveAttribute("aria-valuenow", "0");
    expect(deficitBar.parentElement?.className).toContain("bg-danger-soft");
  });
});
