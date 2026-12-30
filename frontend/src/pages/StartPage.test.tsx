import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import StartPage from "./StartPage";
import { formatMonthKey, toMonthKey } from "../types/monthlyBudgets";

describe("StartPage", () => {
  it("renders editorial header, switches to Recurring coming-soon tab and back", async () => {
    const user = userEvent.setup();
    render(<StartPage />);

    expect(screen.getByText("budget tracker")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Monthly Budgets." }),
    ).toBeInTheDocument();
    expect(screen.getByText("No active trackers yet")).toBeInTheDocument();

    const budgetsTab = screen.getByRole("button", { name: "Budgets" });
    const recurringTab = screen.getByRole("button", { name: "Recurring" });
    expect(budgetsTab).toHaveAttribute("aria-current", "page");
    expect(recurringTab).not.toHaveAttribute("aria-current");

    await user.click(recurringTab);
    expect(
      screen.getByRole("heading", { level: 1, name: "Recurring." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Fixed commitments across your monthly horizon"),
    ).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Recurring Commitments" }),
    ).toBeInTheDocument();
    expect(recurringTab).toHaveAttribute("aria-current", "page");

    await user.click(budgetsTab);
    expect(
      screen.getByRole("heading", { level: 1, name: "Monthly Budgets." }),
    ).toBeInTheDocument();
    expect(budgetsTab).toHaveAttribute("aria-current", "page");
  });

  it("shows muted quick-add pill states when empty and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<StartPage />);

    const trigger = screen.getByRole("button", { name: "Open quick add menu" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(
      screen.getByRole("button", { name: "Close quick add menu" }),
    ).toHaveAttribute("aria-expanded", "true");

    expect(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    ).toBeEnabled();

    const addTxPill = screen.getByRole("button", { name: /Add Transaction/i });
    expect(addTxPill).toBeDisabled();
    expect(within(addTxPill).getByText("Create a budget first")).toBeVisible();

    const addRecurringPill = screen.getByRole("button", {
      name: /Add Recurring Payment/i,
    });
    expect(addRecurringPill).toBeDisabled();
    expect(within(addRecurringPill).getByText("Soon")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("button", { name: "Open quick add menu" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Add Monthly Budget" }),
    ).not.toBeInTheDocument();
  });

  it("updates live summary on budget creation and quick-adds a transaction to a selected tracker", async () => {
    const user = userEvent.setup();
    const year = new Date().getUTCFullYear() + 1;

    const janKey = toMonthKey(year, 0);
    const febKey = toMonthKey(year, 1);
    const marKey = toMonthKey(year, 2);

    const janLabel = formatMonthKey(janKey);
    const febLabel = formatMonthKey(febKey);
    const marLabel = formatMonthKey(marKey);

    render(<StartPage />);

    // Create first tracker (Jan year: $2,000) via the '+' pill menu
    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "0");
    await user.selectOptions(
      screen.getByLabelText("Start Month year"),
      String(year),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "0");
    await user.selectOptions(
      screen.getByLabelText("End Month year"),
      String(year),
    );
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "2000");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      screen.getByText("1 active tracker · $2,000 budgeted"),
    ).toBeInTheDocument();

    // Create second tracker (Feb–Mar year: $1,500 + $1,700 = $3,200) via the '+' pill menu
    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "1");
    await user.selectOptions(
      screen.getByLabelText("Start Month year"),
      String(year),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "2");
    await user.selectOptions(
      screen.getByLabelText("End Month year"),
      String(year),
    );
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "1500");
    await user.type(screen.getByLabelText(`Budget for ${marLabel}`), "1700");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      screen.getByText("2 active trackers · $5,200 budgeted"),
    ).toBeInTheDocument();

    // Quick-add a transaction targeting the second tracker's second month
    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    const addTxPill = screen.getByRole("button", { name: "Add Transaction" });
    expect(addTxPill).toBeEnabled();
    await user.click(addTxPill);

    const trackerSelect = screen.getByLabelText("Budget Tracker");
    await user.selectOptions(
      trackerSelect,
      within(trackerSelect).getByRole("option", {
        name: `${febLabel} – ${marLabel}`,
      }),
    );
    await user.selectOptions(screen.getByLabelText("Month"), marKey);
    await user.type(screen.getByLabelText("Transaction Name"), "Train Ticket");
    await user.type(screen.getByLabelText("Amount ($)"), "500");
    await user.click(screen.getByRole("button", { name: "Expense" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    const [firstCard, secondCard] = screen.getAllByRole("article");
    expect(within(firstCard).getByText("$0")).toBeInTheDocument();
    expect(within(firstCard).getByText("$2,000 left")).toBeInTheDocument();
    expect(within(secondCard).getByText("$500")).toBeInTheDocument();
    expect(within(secondCard).getByText("$2,700 left")).toBeInTheDocument();
  });
});
