// The purpose of this file is to test AddMonthlyTransactions and AddTransactionModal
// flows, including CRUD, month moves, validation, rollover display, and multi-tracker switching.

import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  MonthlyBudgetTracker,
  getCurrentLocalDate,
} from "../types/monthlyBudgets";
import { AddMonthlyTransactions } from "./AddMonthlyTransactions";
import { AddTransactionModal } from "./AddTransactionModal";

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

const createSecondTracker = (): MonthlyBudgetTracker => ({
  id: "tracker-2",
  startMonthKey: "2027-03",
  endMonthKey: "2027-03",
  months: [
    {
      monthKey: "2027-03",
      year: 2027,
      month: 2,
      budget: 900,
      transactions: [],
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

  it("displays month cards with total budget and editorial progress bars", () => {
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    expect(screen.getByText("Dec 2026 – Feb 2027")).toBeInTheDocument();
    expect(screen.getByText("$1,000")).toBeInTheDocument();
    expect(screen.getByText("$1,200")).toBeInTheDocument();
    expect(screen.getByText("$500")).toBeInTheDocument();

    const decBar = screen.getByRole("progressbar", {
      name: "Dec 2026 budget remaining",
    });
    expect(decBar).toHaveAttribute("aria-valuenow", "100");

    const janBar = screen.getByRole("progressbar", {
      name: "Jan 2027 budget remaining",
    });
    expect(janBar).toHaveAttribute("aria-valuenow", "33");
    expect(janBar.firstChild).toHaveClass("bg-positive");

    const febBar = screen.getByRole("progressbar", {
      name: "Feb 2027 budget remaining",
    });
    expect(febBar).toHaveAttribute("aria-valuenow", "0");
    expect(febBar).toHaveClass("bg-danger-soft");
    expect(febBar.firstChild).toHaveClass("bg-danger");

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
    expect(screen.getByText("-$250")).toHaveClass("text-danger");
    expect(
      screen.getByRole("progressbar", { name: "Dec 2026 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "75");

    // Add deposit to Dec 2026 via segmented toggle
    await user.click(
      screen.getByRole("button", { name: "Add transactions for Dec 2026" }),
    );
    await user.type(screen.getByLabelText("Transaction Name"), "Cashback");
    await user.type(screen.getByLabelText("Amount ($)"), "50");

    const typeGroup = screen.getByRole("group", { name: "Transaction Type" });
    const expenseButton = within(typeGroup).getByRole("button", {
      name: "Expense",
    });
    const depositButton = within(typeGroup).getByRole("button", {
      name: "Deposit",
    });
    expect(expenseButton).toHaveAttribute("aria-pressed", "true");
    expect(depositButton).toHaveAttribute("aria-pressed", "false");

    await user.click(depositButton);
    expect(expenseButton).toHaveAttribute("aria-pressed", "false");
    expect(depositButton).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(screen.getByText("Cashback")).toBeInTheDocument();
    const depositAmount = screen.getByText("+$50");
    expect(depositAmount).toHaveClass("text-positive");
    expect(
      screen.getByRole("progressbar", { name: "Dec 2026 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "80");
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

  it("opens editing when tapping a transaction row", async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    await user.click(
      screen.getAllByRole("button", { name: "Show transactions (1)" })[0],
    );

    const rowButton = screen.getByRole("button", { name: "Edit Rent" });
    expect(rowButton).toHaveClass("min-h-12");

    // Clicking the transaction label inside the row button opens edit modal
    await user.click(within(rowButton).getByText("Rent"));

    expect(screen.getByText("Edit Transaction")).toBeInTheDocument();
    expect(screen.getByLabelText("Transaction Name")).toHaveValue("Rent");
    expect(screen.getByLabelText("Amount ($)")).toHaveValue(800);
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
    const expenseButton = screen.getByRole("button", { name: "Expense" });
    const depositButton = screen.getByRole("button", { name: "Deposit" });

    expect(nameInput).toHaveValue("Rent");
    expect(amountInput).toHaveValue(800);
    expect(expenseButton).toHaveAttribute("aria-pressed", "true");
    expect(depositButton).toHaveAttribute("aria-pressed", "false");

    await user.clear(nameInput);
    await user.type(nameInput, "Rent Refund");
    await user.clear(amountInput);
    await user.type(amountInput, "150");
    await user.click(depositButton);
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Rent Refund")).toBeInTheDocument();
    expect(screen.getByText("+$150")).toHaveClass("text-positive");
    expect(
      screen.getByRole("progressbar", { name: "Jan 2027 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "100");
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
    await user.click(screen.getByLabelText("Month"));
    await user.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: "Dec 2026",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Dec 2026 is auto-expanded and shows Rent (20% remaining)
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Dec 2026 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "20");

    // Jan 2027 is now back to 100% remaining
    expect(
      screen.getByRole("progressbar", { name: "Jan 2027 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "100");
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
      screen.getByRole("progressbar", { name: "Jan 2027 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "100");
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

  it("uses mobile-friendly input ergonomics in AddTransactionModal", async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper initialTracker={createSampleTracker()} />);

    await user.click(
      screen.getByRole("button", { name: "Add transactions for Dec 2026" }),
    );

    const nameInput = screen.getByLabelText("Transaction Name");
    const amountInput = screen.getByLabelText("Amount ($)");
    const monthSelect = screen.getByLabelText("Month");

    expect(nameInput).toHaveClass("text-base");
    expect(amountInput).toHaveAttribute("inputmode", "decimal");
    expect(amountInput).toHaveClass("text-base");
    expect(monthSelect).toHaveClass("text-base");
  });
});

describe("AddTransactionModal multi-tracker support", () => {
  it("switches trackers and updates available months cleanly", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const trackers = [createSampleTracker(), createSecondTracker()];

    render(
      <AddTransactionModal
        isOpen={true}
        trackers={trackers}
        selectedTrackerId={trackers[0].id}
        months={trackers[0].months}
        defaultMonthKey={trackers[0].startMonthKey}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const trackerSelect = screen.getByLabelText("Budget Tracker");
    const monthSelect = screen.getByLabelText("Month");
    const nameInput = screen.getByLabelText("Transaction Name");
    const categorySelect = screen.getByLabelText("Category");
    const dateInput = screen.getByLabelText("Date");
    const amountInput = screen.getByLabelText("Amount ($)");

    // Field order: Budget Tracker -> Month -> Transaction Name -> Category -> Date -> Amount ($)
    expect(
      trackerSelect.compareDocumentPosition(monthSelect) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      monthSelect.compareDocumentPosition(nameInput) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      nameInput.compareDocumentPosition(categorySelect) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      categorySelect.compareDocumentPosition(dateInput) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      dateInput.compareDocumentPosition(amountInput) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(trackerSelect).toHaveAttribute("data-value", "tracker-1");

    const today = getCurrentLocalDate();
    expect(monthSelect).toHaveAttribute("data-value", "2026-12");
    expect(dateInput).toHaveAttribute("data-value", today);

    await user.click(trackerSelect);
    const trackerListbox = screen.getByRole("listbox");
    expect(
      within(trackerListbox).getByRole("option", {
        name: "Dec 2026 – Feb 2027",
      }),
    ).toBeInTheDocument();
    const secondTrackerOption = within(trackerListbox).getByRole("option", {
      name: "Mar 2027",
    });
    expect(secondTrackerOption).toBeInTheDocument();

    await user.click(secondTrackerOption);
    expect(trackerSelect).toHaveAttribute("data-value", "tracker-2");
    expect(monthSelect).toHaveAttribute("data-value", "2027-03");
    expect(dateInput).toHaveAttribute("data-value", today);

    await user.click(monthSelect);
    const monthListbox = screen.getByRole("listbox");
    expect(within(monthListbox).getAllByRole("option")).toHaveLength(1);
    const marchOption = within(monthListbox).getByRole("option", {
      name: "Mar 2027",
    });
    expect(marchOption).toBeInTheDocument();
    await user.click(marchOption);

    await user.type(screen.getByLabelText("Transaction Name"), "Bonus");
    await user.type(screen.getByLabelText("Amount ($)"), "120");
    await user.click(screen.getByRole("button", { name: "Deposit" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(onSubmit).toHaveBeenCalledWith(
      {
        name: "Bonus",
        amount: 120,
        type: "deposit",
        targetMonthKey: "2027-03",
        targetMonthAllocationId: undefined,
        targetTrackerId: "tracker-2",
        occurredOn: today,
        categoryId: null,
        notes: null,
      },
      undefined,
    );
  });

  it("displays rollover details and transaction date, category, and notes", async () => {
    const user = userEvent.setup();
    const tracker: MonthlyBudgetTracker = {
      id: "tracker-roll",
      startMonthKey: "2026-08",
      endMonthKey: "2026-08",
      carryOverFromPrevious: true,
      months: [
        {
          id: "m-aug",
          monthKey: "2026-08",
          year: 2026,
          month: 7,
          budget: 1000,
          rolloverIn: 200,
          effectiveBudget: 1200,
          totalExpenses: 150,
          totalDeposits: 0,
          endingBalance: 1050,
          transactions: [
            {
              id: "tx-aug-1",
              monthAllocationId: "m-aug",
              monthKey: "2026-08",
              categoryId: "cat-1",
              categoryName: "Groceries",
              name: "Market Run",
              amount: 150,
              type: "expense",
              occurredOn: "2026-08-04",
              notes: "Weekly produce",
            },
          ],
        },
      ],
    };

    render(
      <AddMonthlyTransactions
        isOpen={true}
        tracker={tracker}
        categories={[{ id: "cat-1", name: "Groceries", createdAt: "" }]}
        currencyCode="CAD"
        onClose={vi.fn()}
        onUpdateTracker={vi.fn()}
      />,
    );

    expect(screen.getByText("+CA$200 rollover")).toBeInTheDocument();
    expect(screen.getByText("CA$1,200")).toBeInTheDocument();
    expect(screen.getByText("CA$1,050 remaining")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Aug 2026 budget remaining" }),
    ).toHaveAttribute("aria-valuenow", "88");

    await user.click(
      screen.getByRole("button", { name: "Show transactions (1)" }),
    );
    expect(screen.getByText("2026-08-04")).toBeInTheDocument();
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    expect(screen.getByText("Weekly produce")).toBeInTheDocument();
  });

  it("hides the Budget Tracker selector when only one tracker is provided", () => {
    const tracker = createSampleTracker();

    render(
      <AddTransactionModal
        isOpen={true}
        trackers={[tracker]}
        selectedTrackerId={tracker.id}
        months={tracker.months}
        defaultMonthKey={tracker.startMonthKey}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText("Budget Tracker")).toBeNull();
  });

  it("dismisses the inner transaction modal on Escape before closing Monthly Transactions", async () => {
    const user = userEvent.setup();
    const onCloseOuter = vi.fn();

    render(
      <StatefulWrapper
        initialTracker={createSampleTracker()}
        onClose={onCloseOuter}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Add transactions for Dec 2026" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Add Transaction" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "Add Transaction" }),
    ).toBeNull();
    expect(onCloseOuter).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onCloseOuter).toHaveBeenCalledTimes(1);
  });
});
