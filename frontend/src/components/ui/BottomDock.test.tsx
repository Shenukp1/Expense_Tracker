// The purpose of this file is to test BottomDock tab selection, active state, and quick-add menu behavior.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BottomDock } from "./BottomDock";

describe("BottomDock", () => {
  it("renders 4 navigation tabs (Budgets, Transactions, Recurring, Savings) and marks only the active tab as current", async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();

    const { rerender } = render(
      <BottomDock
        activeTab="budgets"
        onTabChange={onTabChange}
        hasTrackers={false}
        onAddMonthlyBudget={vi.fn()}
        onAddTransaction={vi.fn()}
      />,
    );

    const budgets = screen.getByRole("button", { name: "Budgets" });
    const transactions = screen.getByRole("button", { name: "Transactions" });
    const recurring = screen.getByRole("button", { name: "Recurring" });
    const savings = screen.getByRole("button", { name: "Savings" });

    expect(budgets).toHaveAttribute("aria-current", "page");
    expect(transactions).not.toHaveAttribute("aria-current");
    expect(recurring).not.toHaveAttribute("aria-current");
    expect(savings).not.toHaveAttribute("aria-current");

    await user.click(transactions);
    await user.click(recurring);
    await user.click(savings);
    expect(onTabChange.mock.calls).toEqual([
      ["transactions"],
      ["recurring"],
      ["savings"],
    ]);

    rerender(
      <BottomDock
        activeTab={null}
        onTabChange={onTabChange}
        hasTrackers={false}
        onAddMonthlyBudget={vi.fn()}
        onAddTransaction={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Budgets" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("handles quick-add pill states, optional recurring callback, and Escape dismissal", async () => {
    const user = userEvent.setup();
    const onAddMonthlyBudget = vi.fn();
    const onAddTransaction = vi.fn();
    const onAddRecurring = vi.fn();

    const { rerender } = render(
      <BottomDock
        activeTab="budgets"
        onTabChange={vi.fn()}
        hasTrackers={false}
        onAddMonthlyBudget={onAddMonthlyBudget}
        onAddTransaction={onAddTransaction}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    expect(
      screen.getByRole("button", { name: /Add Transaction/i }),
    ).toBeDisabled();
    const soonRecurring = screen.getByRole("button", {
      name: /Add Recurring Payment/i,
    });
    expect(soonRecurring).toBeDisabled();
    expect(within(soonRecurring).getByText("Soon")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("button", { name: "Add Monthly Budget" }),
    ).not.toBeInTheDocument();

    rerender(
      <BottomDock
        activeTab="budgets"
        onTabChange={vi.fn()}
        hasTrackers
        onAddMonthlyBudget={onAddMonthlyBudget}
        onAddTransaction={onAddTransaction}
        onAddRecurring={onAddRecurring}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    );
    expect(onAddMonthlyBudget).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(screen.getByRole("button", { name: "Add Transaction" }));
    expect(onAddTransaction).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Recurring Payment" }),
    );
    expect(onAddRecurring).toHaveBeenCalledTimes(1);
  });
});
