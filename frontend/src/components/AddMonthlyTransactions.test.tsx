import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";
import { AddMonthlyTransactions } from "./AddMonthlyTransactions";

const createSampleTracker = (): MonthlyBudgetTracker => ({
  id: "tracker-1",
  startMonthKey: "2026-12",
  endMonthKey: "2027-02",
  months: [
    {
      monthKey: "2026-12",
      year: 2026,
      month: 11,
      budget: 1000,
      transactions: [],
    },
    {
      monthKey: "2027-01",
      year: 2027,
      month: 0,
      budget: 1200,
      transactions: [
        { id: "tx-1", name: "Rent", amount: 800, type: "expense" },
      ],
    },
    {
      monthKey: "2027-02",
      year: 2027,
      month: 1,
      budget: 500,
      transactions: [
        { id: "tx-2", name: "Car Repair", amount: 650, type: "expense" },
      ],
    },
  ],
});

const StatefulWrapper = ({
  initialTracker,
  onUpdateSpy,
  onClose = vi.fn(),
}: {
  initialTracker: MonthlyBudgetTracker;
  onUpdateSpy?: (t: MonthlyBudgetTracker) => void;
  onClose?: () => void;
}) => {
  const [tracker, setTracker] = useState(initialTracker);

  return (
    <AddMonthlyTransactions
      isOpen={true}
      tracker={tracker}
      onClose={onClose}
      onUpdateTracker={(updated) => {
        onUpdateSpy?.(updated);
        setTracker(updated);
      }}
    />
  );
};

describe("AddMonthlyTransactions", () => {
  it("renders nothing when closed or tracker is null", () => {
    const { container: closedContainer } = render(
      <AddMonthlyTransactions
        isOpen={false}
        tracker={createSampleTracker()}
        onClose={vi.fn()}
        onUpdateTracker={vi.fn()}
      />,
    );
    expect(closedContainer).toBeEmptyDOMElement();

    const { container: nullContainer } = render(
      <AddMonthlyTransactions
        isOpen={true}
        tracker={null}
        onClose={vi.fn()}
        onUpdateTracker={vi.fn()}
      />,
    );
    expect(nullContainer).toBeEmptyDOMElement();
  });

  it("displays month cards with total budget and progress bar", () => {
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    expect(screen.getByText("Dec 2026 – Feb 2027")).toBeInTheDocument();
    expect(screen.getByText("$1,000")).toBeInTheDocument();
    expect(screen.getByText("$1,200")).toBeInTheDocument();
    expect(screen.getByText("$500")).toBeInTheDocument();

    const decBar = screen.getByRole("progressbar", {
      name: "Dec 2026 budget usage",
    });
    expect(decBar).toHaveAttribute("aria-valuenow", "0");

    const janBar = screen.getByRole("progressbar", {
      name: "Jan 2027 budget usage",
    });
    expect(janBar).toHaveAttribute("aria-valuenow", "67");

    const febBar = screen.getByRole("progressbar", {
      name: "Feb 2027 budget usage",
    });
    expect(febBar).toHaveAttribute("aria-valuenow", "100");
    expect(febBar.firstChild).toHaveClass("bg-rose-500");

    // Dec 2026 has no transactions so only Jan 2027 and Feb 2027 render toggles
    expect(
      screen.getAllByRole("button", { name: /Show transactions \(\d+\)/i }),
    ).toHaveLength(2);
  });

  it("creates an expense and a deposit transaction and updates the progress bar", async () => {
    const user = userEvent.setup();
    const onUpdateSpy = vi.fn();

    render(
      <StatefulWrapper
        initialTracker={createSampleTracker()}
        onUpdateSpy={onUpdateSpy}
      />,
    );

    // Add expense to Dec 2026 ($1000 budget)
    await user.click(
      screen.getByRole("button", { name: "Add transactions for Dec 2026" }),
    );
    await user.type(screen.getByLabelText("Transaction Name"), "Groceries");
    await user.type(screen.getByLabelText("Amount ($)"), "250");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(onUpdateSpy).toHaveBeenCalledTimes(1);
    // Automatically expanded
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    expect(screen.getByText("-$250")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Dec 2026 budget usage" }),
    ).toHaveAttribute("aria-valuenow", "25");

    // Add deposit to Dec 2026
    await user.click(
      screen.getByRole("button", { name: "Add transactions for Dec 2026" }),
    );
    await user.type(screen.getByLabelText("Transaction Name"), "Cashback");
    await user.type(screen.getByLabelText("Amount ($)"), "50");
    await user.selectOptions(
      screen.getByLabelText("Transaction Type"),
      "deposit",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(screen.getByText("Cashback")).toBeInTheDocument();
    const depositAmount = screen.getByText("+$50");
    expect(depositAmount).toHaveClass("text-emerald-600");
    expect(
      screen.getByRole("progressbar", { name: "Dec 2026 budget usage" }),
    ).toHaveAttribute("aria-valuenow", "20");
    expect(screen.getByText("$800 remaining")).toBeInTheDocument();
  });

  it("toggles the transaction dropdown open and closed", async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    const showButtons = screen.getAllByRole("button", {
      name: "Show transactions (1)",
    });
    const janToggle = showButtons[0];

    expect(janToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Rent")).toBeNull();

    await user.click(janToggle);
    expect(janToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Hide transactions (1)" }),
    ).toBeInTheDocument();

    await user.click(janToggle);
    expect(janToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Rent")).toBeNull();
  });

  it("edits an existing transaction name, amount, and type", async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    // Expand Jan 2027
    await user.click(
      screen.getAllByRole("button", { name: "Show transactions (1)" })[0],
    );
    await user.click(screen.getByRole("button", { name: "Edit Rent" }));

    const nameInput = screen.getByLabelText("Transaction Name");
    const amountInput = screen.getByLabelText("Amount ($)");
    const typeSelect = screen.getByLabelText("Transaction Type");

    expect(nameInput).toHaveValue("Rent");
    expect(amountInput).toHaveValue(800);
    expect(typeSelect).toHaveValue("expense");

    await user.clear(nameInput);
    await user.type(nameInput, "Rent Refund");
    await user.clear(amountInput);
    await user.type(amountInput, "150");
    await user.selectOptions(typeSelect, "deposit");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Rent Refund")).toBeInTheDocument();
    expect(screen.getByText("+$150")).toHaveClass("text-emerald-600");
    expect(
      screen.getByRole("progressbar", { name: "Jan 2027 budget usage" }),
    ).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("$1,350 remaining")).toBeInTheDocument();
  });

  it("moves an existing transaction to another month", async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    // Expand Jan 2027 and edit Rent
    await user.click(
      screen.getAllByRole("button", { name: "Show transactions (1)" })[0],
    );
    await user.click(screen.getByRole("button", { name: "Edit Rent" }));

    // Move Rent from Jan 2027 to Dec 2026
    await user.selectOptions(screen.getByLabelText("Month"), "2026-12");
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Dec 2026 is auto-expanded and shows Rent
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Dec 2026 budget usage" }),
    ).toHaveAttribute("aria-valuenow", "80");

    // Jan 2027 is now at 0%
    expect(
      screen.getByRole("progressbar", { name: "Jan 2027 budget usage" }),
    ).toHaveAttribute("aria-valuenow", "0");
  });

  it("deletes a transaction", async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    // Expand Jan 2027 and edit Rent
    await user.click(
      screen.getAllByRole("button", { name: "Show transactions (1)" })[0],
    );
    await user.click(screen.getByRole("button", { name: "Edit Rent" }));

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.queryByText("Rent")).toBeNull();
    expect(
      screen.getByRole("progressbar", { name: "Jan 2027 budget usage" }),
    ).toHaveAttribute("aria-valuenow", "0");
  });

  it("blocks submit and shows inline validation errors for invalid inputs", async () => {
    const user = userEvent.setup();
    const onUpdateSpy = vi.fn();

    render(
      <StatefulWrapper
        initialTracker={createSampleTracker()}
        onUpdateSpy={onUpdateSpy}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Add transactions for Dec 2026" }),
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      within(screen.getByRole("alert")).getByText("Enter a transaction name."),
    ).toBeInTheDocument();
    expect(onUpdateSpy).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Transaction Name"), "Coffee");
    await user.type(screen.getByLabelText("Amount ($)"), "0");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      within(screen.getByRole("alert")).getByText(
        "Enter a valid amount greater than $0.",
      ),
    ).toBeInTheDocument();
    expect(onUpdateSpy).not.toHaveBeenCalled();
  });
});
