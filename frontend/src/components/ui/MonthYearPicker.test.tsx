// The purpose of this file is to test MonthYearPicker in required and optional (allowEmpty) modes.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MonthYearPicker } from "./MonthYearPicker";

const YEARS: readonly number[] = [2025, 2026, 2027];

describe("MonthYearPicker", (): void => {
  it("supports required mode with 3-letter month labels and numeric callbacks", async (): Promise<void> => {
    const user = userEvent.setup();
    const onMonthChange = vi.fn();
    const onYearChange = vi.fn();

    render(
      <MonthYearPicker
        label="Start month"
        month={0}
        year={2026}
        years={YEARS}
        onMonthChange={onMonthChange}
        onYearChange={onYearChange}
      />,
    );

    const monthTrigger: HTMLElement = screen.getByRole("combobox", {
      name: "Start month",
    });
    const yearTrigger: HTMLElement = screen.getByRole("combobox", {
      name: "Start month year",
    });

    expect(monthTrigger).toHaveTextContent("Jan");
    expect(yearTrigger).toHaveTextContent("2026");

    await user.click(monthTrigger);
    const monthListbox: HTMLElement = screen.getByRole("listbox", {
      name: "Start month",
    });
    expect(
      within(monthListbox).queryByRole("option", { name: "Month..." }),
    ).not.toBeInTheDocument();
    expect(
      within(monthListbox).getByRole("option", { name: "Dec" }),
    ).toBeInTheDocument();

    await user.click(within(monthListbox).getByRole("option", { name: "Nov" }));
    expect(onMonthChange).toHaveBeenCalledWith(10);

    await user.click(yearTrigger);
    await user.click(screen.getByRole("option", { name: "2027" }));
    expect(onYearChange).toHaveBeenCalledWith(2027);
  });

  it("supports allowEmpty mode with optional Month... option and empty string callback", async (): Promise<void> => {
    const user = userEvent.setup();
    const onMonthChange = vi.fn();
    const onYearChange = vi.fn();

    render(
      <MonthYearPicker
        label="End month"
        allowEmpty
        month=""
        year={2026}
        years={YEARS}
        onMonthChange={onMonthChange}
        onYearChange={onYearChange}
      />,
    );

    const monthTrigger: HTMLElement = screen.getByRole("combobox", {
      name: "End month",
    });
    expect(monthTrigger).toHaveTextContent("Month...");

    await user.click(monthTrigger);
    await user.click(screen.getByRole("option", { name: "Mar" }));
    expect(onMonthChange).toHaveBeenCalledWith(2);

    await user.click(monthTrigger);
    await user.click(screen.getByRole("option", { name: "Month..." }));
    expect(onMonthChange).toHaveBeenCalledWith("");
  });
});
