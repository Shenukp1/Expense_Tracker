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
        "No monthly budget trackers yet. Click + Add Budget Tracker to plan a multi-month horizon.",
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
    const totalBudgetBlock =
      within(trackerCard).getByText("Total Budget").parentElement!;
    expect(within(totalBudgetBlock).getByText("$3,000")).toBeInTheDocument();
    const remainingBlock =
      within(trackerCard).getByText("Remaining").parentElement!;
    expect(within(remainingBlock).getByText("$3,000")).toBeInTheDocument();

    // 2. Open Add transactions from the tracker card and add an expense to Feb
    await user.click(
      within(trackerCard).getByRole("button", { name: "Add transactions" }),
    );
    await user.click(
      screen.getByRole("button", { name: `Add transactions for ${febLabel}` }),
    );

    await user.type(screen.getByLabelText("Transaction Name"), "Winter Coat");
    await user.type(screen.getByLabelText("Amount ($)"), "200");
    await user.click(screen.getByRole("button", { name: "Create" }));

    // Feb month card progress bar and collapsible dropdown update
    const febProgress = screen.getByRole("progressbar", {
      name: `${febLabel} budget usage`,
    });
    expect(febProgress).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByText("Winter Coat")).toBeInTheDocument();
    expect(screen.getByText("-$200")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Hide transactions \(1\)/ }),
    ).toBeInTheDocument();

    // Close transactions modal and verify summary card reflects usage
    await user.click(screen.getByRole("button", { name: "Close modal" }));
    const updatedCardAfterTx = screen.getByRole("article");
    expect(within(updatedCardAfterTx).getByText("$200")).toBeInTheDocument();
    expect(within(updatedCardAfterTx).getByText("$2,800")).toBeInTheDocument();
    expect(
      within(updatedCardAfterTx).getByRole("progressbar", {
        name: "Overall budget used",
      }),
    ).toHaveAttribute("aria-valuenow", "7");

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

    // 4. Move the transaction from Feb to Jan in AddMonthlyTransactions
    await user.click(
      within(screen.getByRole("article")).getByRole("button", {
        name: "Add transactions",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Edit Winter Coat" }));
    await user.selectOptions(screen.getByLabelText("Month"), janKey);
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Verify transaction moved to Jan (200 / 1200 = 17%) and Feb is back to 0%
    expect(
      screen.getByRole("progressbar", { name: `${janLabel} budget usage` }),
    ).toHaveAttribute("aria-valuenow", "17");
    expect(
      screen.getByRole("progressbar", { name: `${febLabel} budget usage` }),
    ).toHaveAttribute("aria-valuenow", "0");

    await user.click(screen.getByRole("button", { name: "Close modal" }));

    // 5. Shrink range in MonthlyBudgetEditorModal (Dec -> Jan) now succeeds
    await user.click(
      within(screen.getByRole("article")).getByRole("button", { name: "Edit" }),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "0");
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    // Summary card now shows 2 months, $2,200 total, $200 net used, $2,000 remaining
    const finalCard = screen.getByRole("article");
    expect(
      within(finalCard).getByText(`${decLabel} – ${janLabel}`),
    ).toBeInTheDocument();
    expect(within(finalCard).getByText("2 months")).toBeInTheDocument();
    expect(within(finalCard).getByText("$2,200")).toBeInTheDocument();
    expect(within(finalCard).getByText("$200")).toBeInTheDocument();
    expect(within(finalCard).getByText("$2,000")).toBeInTheDocument();

    // Open transactions modal again to confirm moved transaction is preserved
    await user.click(
      within(finalCard).getByRole("button", { name: "Add transactions" }),
    );
    expect(screen.getByText("Winter Coat")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: `${janLabel} budget usage` }),
    ).toHaveAttribute("aria-valuenow", "17");
  });
});
