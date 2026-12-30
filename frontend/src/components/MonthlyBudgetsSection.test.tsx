import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MonthlyBudgetsSection } from "./MonthlyBudgetsSection";
import { formatMonthKey, toMonthKey } from "../types/monthlyBudgets";

describe("MonthlyBudgetsSection integration", () => {
  it("supports creating a tracker, adding transactions, blocking shrink with transactions, moving a transaction, and shrinking safely", async () => {
    const user = userEvent.setup();
    const startYear = new Date().getUTCFullYear();
    const endYear = startYear + 1;

    const decKey = toMonthKey(startYear, 11);
    const janKey = toMonthKey(endYear, 0);
    const febKey = toMonthKey(endYear, 1);

    const decLabel = formatMonthKey(decKey);
    const janLabel = formatMonthKey(janKey);
    const febLabel = formatMonthKey(febKey);

    render(<MonthlyBudgetsSection />);

    // Empty state shown initially
    expect(
      screen.getByText(
        "No monthly budget trackers yet. Create one to plan your spending horizon across one or more months.",
      ),
    ).toBeInTheDocument();

    // 1. Create a 3-month tracker (Dec startYear -> Feb endYear)
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "11");
    await user.selectOptions(
      screen.getByLabelText("Start Month year"),
      String(startYear),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "1");
    await user.selectOptions(
      screen.getByLabelText("End Month year"),
      String(endYear),
    );

    await user.type(screen.getByLabelText(`Budget for ${decLabel}`), "1000");
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "1200");
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "800");

    await user.click(screen.getByRole("button", { name: "Create" }));

    // Summary card renders with range and combined total ($1000 + $1200 + $800 = $3,000)
    const trackerCard = screen.getByRole("article");
    expect(
      within(trackerCard).getByText(`${decLabel} – ${febLabel}`),
    ).toBeInTheDocument();
    expect(within(trackerCard).getByText("3 months")).toBeInTheDocument();
    expect(within(trackerCard).getByText("$3,000")).toBeInTheDocument();
    expect(within(trackerCard).getByText("$3,000 left")).toBeInTheDocument();

    // 2. Tap tracker card to open Monthly Transactions and add an expense to Feb
    await user.click(trackerCard);
    await user.click(
      screen.getByRole("button", { name: `Add transactions for ${febLabel}` }),
    );

    await user.type(screen.getByLabelText("Transaction Name"), "Winter Coat");
    await user.type(screen.getByLabelText("Amount ($)"), "200");
    await user.click(screen.getByRole("button", { name: "Expense" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    // Feb month card remaining progress bar and collapsible dropdown update
    const febProgress = screen.getByRole("progressbar", {
      name: `${febLabel} budget remaining`,
    });
    expect(febProgress).toHaveAttribute("aria-valuenow", "75");
    expect(screen.getByText("Winter Coat")).toBeInTheDocument();
    expect(screen.getByText("-$200")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Hide transactions \(1\)/ }),
    ).toBeInTheDocument();

    // Close transactions modal and verify summary card reflects remaining budget
    await user.click(screen.getByRole("button", { name: "Close modal" }));
    const updatedCardAfterTx = screen.getByRole("article");
    expect(within(updatedCardAfterTx).getByText("$200")).toBeInTheDocument();
    expect(
      within(updatedCardAfterTx).getByText("$2,800 left"),
    ).toBeInTheDocument();
    expect(
      within(updatedCardAfterTx).getByRole("progressbar", {
        name: "Overall budget remaining",
      }),
    ).toHaveAttribute("aria-valuenow", "93");

    // 3. Open Edit modal and try shrinking range over Feb (which has a transaction)
    await user.click(
      within(updatedCardAfterTx).getByRole("button", { name: "Edit" }),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "0");
    expect(
      screen.getByText(
        `Cannot remove ${febLabel} because it has existing transactions. Move or delete those transactions first.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();

    // Close editor modal without saving
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // 4. Tap tracker card and tap the transaction row to move it from Feb to Jan
    await user.click(screen.getByRole("article"));
    await user.click(screen.getByRole("button", { name: "Edit Winter Coat" }));
    await user.selectOptions(screen.getByLabelText("Month"), janKey);
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Verify transaction moved to Jan (1000 / 1200 = 83% remaining) and Feb is back to 100%
    expect(
      screen.getByRole("progressbar", { name: `${janLabel} budget remaining` }),
    ).toHaveAttribute("aria-valuenow", "83");
    expect(
      screen.getByRole("progressbar", { name: `${febLabel} budget remaining` }),
    ).toHaveAttribute("aria-valuenow", "100");

    await user.click(screen.getByRole("button", { name: "Close modal" }));

    // 5. Shrink range in MonthlyBudgetEditorModal (Dec -> Jan) now succeeds
    await user.click(
      within(screen.getByRole("article")).getByRole("button", { name: "Edit" }),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "0");
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    // Summary card now shows 2 months, $2,200 total, $200 net used, $2,000 left
    const finalCard = screen.getByRole("article");
    expect(
      within(finalCard).getByText(`${decLabel} – ${janLabel}`),
    ).toBeInTheDocument();
    expect(within(finalCard).getByText("2 months")).toBeInTheDocument();
    expect(within(finalCard).getByText("$2,200")).toBeInTheDocument();
    expect(within(finalCard).getByText("$200")).toBeInTheDocument();
    expect(within(finalCard).getByText("$2,000 left")).toBeInTheDocument();

    // Tap tracker card again to confirm moved transaction is preserved
    await user.click(finalCard);
    expect(screen.getByText("Winter Coat")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: `${janLabel} budget remaining` }),
    ).toHaveAttribute("aria-valuenow", "83");
  });

  it("prevents creating or editing trackers with overlapping months", async () => {
    const user = userEvent.setup();
    const year = new Date().getUTCFullYear();
    const janLabel = formatMonthKey(toMonthKey(year, 0));
    const febLabel = formatMonthKey(toMonthKey(year, 1));
    const marLabel = formatMonthKey(toMonthKey(year, 2));

    render(<MonthlyBudgetsSection />);

    // Create first tracker: Jan - Feb
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "0");
    await user.selectOptions(screen.getByLabelText("End Month"), "1");
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "1000");
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "1000");
    await user.click(screen.getByRole("button", { name: "Create" }));

    // Try creating an overlapping tracker: Feb - Mar
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "1");
    await user.selectOptions(screen.getByLabelText("End Month"), "2");
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Cannot overlap existing budget months: ${febLabel} already exists in another tracker.`,
    );
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();

    // Fix range to non-overlapping Mar and create successfully
    await user.selectOptions(screen.getByLabelText("Start Month"), "2");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(screen.getByLabelText(`Budget for ${marLabel}`), "900");
    await user.click(screen.getByRole("button", { name: "Create" }));

    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(2);

    // Edit second tracker (Mar) and try expanding back into Feb
    await user.click(within(cards[1]).getByRole("button", { name: "Edit" }));
    await user.selectOptions(screen.getByLabelText("Start Month"), "1");
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Cannot overlap existing budget months: ${febLabel} already exists in another tracker.`,
    );
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
  });

  it("orders budget tracker cards chronologically regardless of creation or edit order", async () => {
    const user = userEvent.setup();
    const year = new Date().getUTCFullYear();
    const janLabel = formatMonthKey(toMonthKey(year, 0));
    const febLabel = formatMonthKey(toMonthKey(year, 1));
    const marLabel = formatMonthKey(toMonthKey(year, 2));

    render(<MonthlyBudgetsSection />);

    // Create Feb first
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "1");
    await user.selectOptions(screen.getByLabelText("End Month"), "1");
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "1000");
    await user.click(screen.getByRole("button", { name: "Create" }));

    // Create Jan second -> cards must still appear as [Jan, Feb]
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "0");
    await user.selectOptions(screen.getByLabelText("End Month"), "0");
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "800");
    await user.click(screen.getByRole("button", { name: "Create" }));

    const cardsAfterCreate = screen.getAllByRole("article");
    expect(cardsAfterCreate).toHaveLength(2);
    expect(within(cardsAfterCreate[0]).getByText(janLabel)).toBeInTheDocument();
    expect(within(cardsAfterCreate[1]).getByText(febLabel)).toBeInTheDocument();

    // Edit Jan to Mar -> cards must re-order to [Feb, Mar]
    await user.click(
      within(cardsAfterCreate[0]).getByRole("button", { name: "Edit" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "2");
    await user.selectOptions(screen.getByLabelText("End Month"), "2");
    await user.type(screen.getByLabelText(`Budget for ${marLabel}`), "1200");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    const cardsAfterEdit = screen.getAllByRole("article");
    expect(cardsAfterEdit).toHaveLength(2);
    expect(within(cardsAfterEdit[0]).getByText(febLabel)).toBeInTheDocument();
    expect(within(cardsAfterEdit[1]).getByText(marLabel)).toBeInTheDocument();
  });
});
