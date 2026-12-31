// The purpose of this file is to test the user flows of MonthlyBudgetCreatorModal
// before wiring up editing and transaction views.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  MonthlyBudgetTracker,
  buildMonthRange,
  formatMonthKey,
  toMonthKey,
} from "../types/monthlyBudgets";
import { MonthlyBudgetCreatorModal } from "./MonthlyBudgetCreatorModal";

// IMPORTANT_NOTE(shenukp1) Dec 27, 2026:
// The modal builds its year dropdown starting from the current UTC year.
// Deriving currentYear/nextYear dynamically prevents tests from breaking
// when the calendar year rolls over.
const currentYear = new Date().getUTCFullYear();
const nextYear = currentYear + 1;

const selectOptionByLabel = async (
  user: ReturnType<typeof userEvent.setup>,
  triggerLabel: string,
  optionLabel: string,
): Promise<void> => {
  await user.click(screen.getByLabelText(triggerLabel));
  const listbox: HTMLElement = screen.getByRole("listbox");
  await user.click(within(listbox).getByRole("option", { name: optionLabel }));
};

describe("MonthlyBudgetCreatorModal", () => {
  it("hides month cards and Create button until both months are chosen", async () => {
    const user = userEvent.setup();
    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        onClose={vi.fn()}
        onCreate={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Create" })).toBeNull();

    // Pick only Start Month (January) -> still hidden
    await selectOptionByLabel(user, "Start Month", "Jan");
    expect(screen.queryByRole("button", { name: "Create" })).toBeNull();

    // Pick End Month (February) -> now revealed
    await selectOptionByLabel(user, "End Month", "Feb");
    expect(screen.getByRole("button", { name: "Create" })).toBeInTheDocument();
  });

  it("shows a warning if the end month is earlier than the start month", async () => {
    const user = userEvent.setup();
    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        onClose={vi.fn()}
        onCreate={vi.fn()}
      />,
    );

    // Start: May, End: Feb of the same year
    await selectOptionByLabel(user, "Start Month", "May");
    await selectOptionByLabel(user, "End Month", "Feb");

    expect(
      screen.getByText(
        "End month must be the same as or after the start month.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create" })).toBeNull();
  });

  it("copies the first month budget to all months and submits cleanly", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    const onClose = vi.fn();

    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        onClose={onClose}
        onCreate={onCreate}
      />,
    );

    // Range: Dec currentYear -> Feb nextYear
    await selectOptionByLabel(user, "Start Month", "Dec");
    await selectOptionByLabel(user, "End Month", "Feb");
    await selectOptionByLabel(user, "End Month year", String(nextYear));

    const decInput = screen.getByLabelText(`Budget for Dec ${currentYear}`);
    const janInput = screen.getByLabelText(`Budget for Jan ${nextYear}`);
    const febInput = screen.getByLabelText(`Budget for Feb ${nextYear}`);

    await user.type(decInput, "1200");
    await user.click(
      screen.getByLabelText("Copy first month's budget to all months"),
    );

    expect(janInput).toBeDisabled();
    expect(febInput).toBeDisabled();
    expect(janInput).toHaveValue(1200);
    expect(febInput).toHaveValue(1200);

    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(onCreate).toHaveBeenCalledTimes(1);
    const createdTracker = onCreate.mock.calls[0][0];
    expect(createdTracker.startMonthKey).toBe(`${currentYear}-12`);
    expect(createdTracker.endMonthKey).toBe(`${nextYear}-02`);
    expect(createdTracker.carryOverFromPrevious).toBe(true);
    expect(
      createdTracker.months.map((m: { budget: number }) => m.budget),
    ).toEqual([1200, 1200, 1200]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("allows unchecking carry over and keeps modal open on server overlap error", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onCreate = vi
      .fn()
      .mockRejectedValueOnce(
        new Error("August 2026 already exists in another budget tracker."),
      );

    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        onClose={onClose}
        onCreate={onCreate}
      />,
    );

    await selectOptionByLabel(user, "Start Month", "Aug");
    await selectOptionByLabel(user, "End Month", "Aug");
    const carryCheckbox = screen.getByLabelText(
      "Carry over balance from previous budget",
    );
    expect(carryCheckbox).toBeChecked();
    await user.click(carryCheckbox);
    expect(carryCheckbox).not.toBeChecked();

    await user.type(
      screen.getByLabelText(`Budget for Aug ${currentYear}`),
      "900",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      await screen.findByText(
        "August 2026 already exists in another budget tracker.",
      ),
    ).toBeInTheDocument();
    expect(onCreate.mock.calls[0][0].carryOverFromPrevious).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("blocks submit and shows an error when a month budget is left blank", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();

    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        onClose={vi.fn()}
        onCreate={onCreate}
      />,
    );

    // Range: Jan -> Feb
    await selectOptionByLabel(user, "Start Month", "Jan");
    await selectOptionByLabel(user, "End Month", "Feb");

    // Fill Jan, leave Feb empty
    await user.type(
      screen.getByLabelText(`Budget for Jan ${currentYear}`),
      "950",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      screen.getByText(
        `Enter a valid budget greater than $0 for Feb ${currentYear}.`,
      ),
    ).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("uses mobile-friendly inputMode, font sizing, and touch targets", async () => {
    const user = userEvent.setup();
    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        onClose={vi.fn()}
        onCreate={vi.fn()}
      />,
    );

    const startMonth = screen.getByLabelText("Start Month");
    const startYear = screen.getByLabelText("Start Month year");
    const endMonth = screen.getByLabelText("End Month");
    const endYear = screen.getByLabelText("End Month year");

    for (const select of [startMonth, startYear, endMonth, endYear]) {
      expect(select).toHaveClass("text-base", "min-h-11");
    }

    expect(screen.getByRole("button", { name: "Close modal" })).toHaveClass(
      "min-w-11",
      "min-h-11",
    );

    await selectOptionByLabel(user, "Start Month", "Jan");
    await selectOptionByLabel(user, "End Month", "Jan");

    const janInput = screen.getByLabelText(`Budget for Jan ${currentYear}`);
    expect(janInput).toHaveAttribute("inputmode", "decimal");
    expect(janInput).toHaveClass("text-base", "min-h-11");

    expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass(
      "min-h-11",
    );
    expect(screen.getByRole("button", { name: "Create" })).toHaveClass(
      "min-h-11",
    );
  });

  it("blocks submit and shows an error when the selected range overlaps an existing tracker", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    const febKey = toMonthKey(currentYear, 1);
    const marKey = toMonthKey(currentYear, 2);
    const existingTrackers: MonthlyBudgetTracker[] = [
      {
        id: "tracker-existing",
        startMonthKey: febKey,
        endMonthKey: marKey,
        months: buildMonthRange(febKey, marKey),
      },
    ];

    render(
      <MonthlyBudgetCreatorModal
        isOpen={true}
        existingTrackers={existingTrackers}
        onClose={vi.fn()}
        onCreate={onCreate}
      />,
    );

    // Select Jan -> Feb of currentYear (overlaps Feb)
    await selectOptionByLabel(user, "Start Month", "Jan");
    await selectOptionByLabel(user, "End Month", "Feb");

    expect(screen.getByRole("alert")).toHaveTextContent(
      `Cannot overlap existing budget months: ${formatMonthKey(febKey)} already exists in another tracker.`,
    );
    const createButton = screen.getByRole("button", { name: "Create" });
    expect(createButton).toBeDisabled();
    await user.click(createButton);
    expect(onCreate).not.toHaveBeenCalled();
  });
});
