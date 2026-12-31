// The purpose of this file is to test MonthlyBudgetEditorModal flows, including
// range edits, removal guardrails, carry-over toggles, and delete error handling.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";
import { MonthlyBudgetEditorModal } from "./MonthlyBudgetEditorModal";

const selectOptionByLabel = async (
  user: ReturnType<typeof userEvent.setup>,
  triggerLabel: string,
  optionLabel: string,
): Promise<void> => {
  await user.click(screen.getByLabelText(triggerLabel));
  const listbox: HTMLElement = screen.getByRole("listbox");
  await user.click(within(listbox).getByRole("option", { name: optionLabel }));
};

const makeTracker = (
  overrides?: Partial<MonthlyBudgetTracker>,
): MonthlyBudgetTracker => ({
  id: "tracker-1",
  startMonthKey: "2026-12",
  endMonthKey: "2027-02",
  months: [
    {
      monthKey: "2026-12",
      year: 2026,
      month: 11,
      budget: 1200,
      transactions: [
        { id: "tx-1", name: "Groceries", amount: 150, type: "expense" },
      ],
    },
    {
      monthKey: "2027-01",
      year: 2027,
      month: 0,
      budget: 1000,
      transactions: [],
    },
    {
      monthKey: "2027-02",
      year: 2027,
      month: 1,
      budget: 1100,
      transactions: [
        { id: "tx-2", name: "Rent", amount: 800, type: "expense" },
        { id: "tx-3", name: "Refund", amount: 50, type: "deposit" },
      ],
    },
  ],
  ...overrides,
});

describe("MonthlyBudgetEditorModal", () => {
  it("renders nothing when closed or tracker is null", () => {
    const { rerender } = render(
      <MonthlyBudgetEditorModal
        isOpen={false}
        tracker={makeTracker()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.queryByText("Edit Monthly Budget Tracker")).toBeNull();

    rerender(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={null}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.queryByText("Edit Monthly Budget Tracker")).toBeNull();
  });

  it("pre-populates range, budgets, and transaction badges from existing tracker", () => {
    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={makeTracker()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Start Month")).toHaveAttribute(
      "data-value",
      "11",
    );
    expect(screen.getByLabelText("Start Month year")).toHaveAttribute(
      "data-value",
      "2026",
    );
    expect(screen.getByLabelText("End Month")).toHaveAttribute(
      "data-value",
      "1",
    );
    expect(screen.getByLabelText("End Month year")).toHaveAttribute(
      "data-value",
      "2027",
    );

    expect(screen.getByLabelText("Budget for Dec 2026")).toHaveValue(1200);
    expect(screen.getByLabelText("Budget for Jan 2027")).toHaveValue(1000);
    expect(screen.getByLabelText("Budget for Feb 2027")).toHaveValue(1100);

    expect(screen.getByText("1 transaction")).toBeInTheDocument();
    expect(screen.getByText("2 transactions")).toBeInTheDocument();
  });

  it("expands the range while preserving existing budgets and transactions", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();
    const tracker = makeTracker();

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={tracker}
        onClose={onClose}
        onSave={onSave}
      />,
    );

    // Extend end month from Feb 2027 -> Mar 2027
    await selectOptionByLabel(user, "End Month", "Mar");
    await user.type(screen.getByLabelText("Budget for Mar 2027"), "1300");

    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const updated = onSave.mock.calls[0][0] as MonthlyBudgetTracker;
    expect(updated.startMonthKey).toBe("2026-12");
    expect(updated.endMonthKey).toBe("2027-03");
    expect(updated.months.map((m) => m.monthKey)).toEqual([
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
    ]);
    expect(updated.months.map((m) => m.budget)).toEqual([
      1200, 1000, 1100, 1300,
    ]);
    expect(updated.months[0].transactions).toEqual(
      tracker.months[0].transactions,
    );
    expect(updated.months[2].transactions).toEqual(
      tracker.months[2].transactions,
    );
    expect(updated.months[3].transactions).toEqual([]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("allows shrinking the range when removed months have no transactions", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();
    const tracker = makeTracker({
      months: [
        {
          monthKey: "2026-12",
          year: 2026,
          month: 11,
          budget: 1200,
          transactions: [
            { id: "tx-1", name: "Groceries", amount: 150, type: "expense" },
          ],
        },
        {
          monthKey: "2027-01",
          year: 2027,
          month: 0,
          budget: 1000,
          transactions: [],
        },
        {
          monthKey: "2027-02",
          year: 2027,
          month: 1,
          budget: 1100,
          transactions: [],
        },
      ],
    });

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={tracker}
        onClose={onClose}
        onSave={onSave}
      />,
    );

    // Shrink end month from Feb 2027 -> Jan 2027
    await selectOptionByLabel(user, "End Month", "Jan");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const updated = onSave.mock.calls[0][0] as MonthlyBudgetTracker;
    expect(updated.endMonthKey).toBe("2027-01");
    expect(updated.months.map((m) => m.monthKey)).toEqual([
      "2026-12",
      "2027-01",
    ]);
    expect(updated.months[0].transactions).toEqual(
      tracker.months[0].transactions,
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("blocks shrinking when removed months have existing transactions", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const tracker = makeTracker();

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={tracker}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    // Shrink end month from Feb 2027 -> Jan 2027; Feb 2027 has 2 txs
    await selectOptionByLabel(user, "End Month", "Jan");

    expect(
      screen.getByText(
        "Cannot remove Feb 2027 because it has existing transactions. Move or delete those transactions first.",
      ),
    ).toBeInTheDocument();

    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    expect(saveButton).toBeDisabled();
    await user.click(saveButton);
    expect(onSave).not.toHaveBeenCalled();

    // Also test multiple removed months with transactions (Dec 2026 and Feb 2027)
    await selectOptionByLabel(user, "Start Month", "Jan");
    await selectOptionByLabel(user, "Start Month year", "2027");
    expect(
      screen.getByText(
        "Cannot remove Dec 2026, Feb 2027 because they have existing transactions. Move or delete those transactions first.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
  });

  it("edits month budgets without losing existing transactions", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const tracker = makeTracker();

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={tracker}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    const febInput = screen.getByLabelText("Budget for Feb 2027");
    await user.clear(febInput);
    await user.type(febInput, "1500.5");

    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const updated = onSave.mock.calls[0][0] as MonthlyBudgetTracker;
    expect(updated.months[2].budget).toBe(1500.5);
    expect(updated.months[2].transactions).toEqual(
      tracker.months[2].transactions,
    );
  });

  it("shows warning and hides Save Changes when end month is before start month", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={makeTracker()}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    // Move End Month year back to 2026 (Feb 2026 < Dec 2026)
    await selectOptionByLabel(user, "End Month year", "2026");

    expect(
      screen.getByText(
        "End month must be the same as or after the start month.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Changes" })).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("blocks saving and shows validation error for blank or non-positive budgets", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={makeTracker()}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    const janInput = screen.getByLabelText("Budget for Jan 2027");
    await user.clear(janInput);
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(
      screen.getByText("Enter a valid budget greater than $0 for Jan 2027."),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    await user.type(janInput, "0");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(
      screen.getByText("Enter a valid budget greater than $0 for Jan 2027."),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("uses mobile-friendly inputMode, font sizing, olive badges, and touch targets", () => {
    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={makeTracker()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    for (const label of [
      "Start Month",
      "Start Month year",
      "End Month",
      "End Month year",
    ]) {
      expect(screen.getByLabelText(label)).toHaveClass("text-base", "min-h-11");
    }

    for (const label of [
      "Budget for Dec 2026",
      "Budget for Jan 2027",
      "Budget for Feb 2027",
    ]) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute("inputmode", "decimal");
      expect(input).toHaveClass("text-base", "min-h-11");
    }

    expect(screen.getByText("1 transaction")).toHaveClass(
      "bg-positive-soft",
      "text-positive",
      "border-positive-border",
    );
    expect(screen.getByText("2 transactions")).toHaveClass(
      "bg-positive-soft",
      "text-positive",
      "border-positive-border",
    );

    expect(screen.getByRole("button", { name: "Close modal" })).toHaveClass(
      "min-w-11",
      "min-h-11",
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass(
      "min-h-11",
    );
    expect(screen.getByRole("button", { name: "Save Changes" })).toHaveClass(
      "min-h-11",
    );
  });

  it("blocks saving when expanding into another tracker's months without flagging its own months", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const tracker = makeTracker();
    const otherTracker: MonthlyBudgetTracker = {
      id: "tracker-2",
      startMonthKey: "2027-03",
      endMonthKey: "2027-04",
      months: [
        {
          monthKey: "2027-03",
          year: 2027,
          month: 2,
          budget: 900,
          transactions: [],
        },
        {
          monthKey: "2027-04",
          year: 2027,
          month: 3,
          budget: 950,
          transactions: [],
        },
      ],
    };

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={tracker}
        existingTrackers={[tracker, otherTracker]}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    // Own months (Dec 2026 - Feb 2027) must not trigger an overlap warning
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();

    // Expand end month into Mar 2027 (owned by tracker-2)
    await selectOptionByLabel(user, "End Month", "Mar");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Cannot overlap existing budget months: Mar 2027 already exists in another tracker.",
    );
    const saveButton = screen.getByRole("button", { name: "Save Changes" });
    expect(saveButton).toBeDisabled();
    await user.click(saveButton);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("edits carryOverFromPrevious and confirms tracker deletion with server guardrail error display", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();
    const onDelete = vi
      .fn()
      .mockRejectedValueOnce(
        new Error(
          "Cannot delete this tracker because December 2026 has existing transactions. Move or delete those transactions first.",
        ),
      )
      .mockResolvedValueOnce(undefined);

    render(
      <MonthlyBudgetEditorModal
        isOpen={true}
        tracker={makeTracker({ carryOverFromPrevious: true })}
        onClose={onClose}
        onSave={onSave}
        onDelete={onDelete}
      />,
    );

    const carryCheckbox = screen.getByLabelText(
      "Carry over balance from previous budget",
    );
    expect(carryCheckbox).toBeChecked();
    await user.click(carryCheckbox);
    expect(carryCheckbox).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "Delete Tracker" }));
    expect(
      screen.getByRole("region", { name: "Confirm delete tracker" }),
    ).toBeInTheDocument();

    // First delete attempt fails with 409 message and keeps modal open
    await user.click(screen.getByRole("button", { name: "Confirm Delete" }));
    expect(
      await screen.findByText(
        "Cannot delete this tracker because December 2026 has existing transactions. Move or delete those transactions first.",
      ),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Second delete attempt succeeds and closes modal
    await user.click(screen.getByRole("button", { name: "Delete Tracker" }));
    await user.click(screen.getByRole("button", { name: "Confirm Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(2);
    expect(onDelete).toHaveBeenCalledWith("tracker-1");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
