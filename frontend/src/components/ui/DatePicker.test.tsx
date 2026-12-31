// The purpose of this file is to test DatePicker calendar interactions,
// keyboard navigation, Escape capture, Clear/Today actions, and mobile sheets.

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatePicker } from "./DatePicker";
import {
  buildCalendarGrid,
  formatIsoDate,
  formatReadableDate,
  parseIsoDate,
  shiftIsoDate,
  shiftMonth,
} from "./dateUtils";

function mockMatchMedia(matchesMobile: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn((query: string): MediaQueryList => ({
      matches: query === "(max-width: 639px)" ? matchesMobile : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn((): boolean => false),
    })),
  });
}

describe("dateUtils", () => {
  it("validates, formats, shifts dates, and builds a 42-cell Sunday-first grid", () => {
    expect(parseIsoDate("2026-12-30")).toEqual({
      year: 2026,
      monthIndex: 11,
      day: 30,
    });
    expect(parseIsoDate("2026-02-29")).toBeNull();
    expect(parseIsoDate("2026-13-01")).toBeNull();
    expect(parseIsoDate("2026-4-1")).toBeNull();
    expect(formatIsoDate(2026, 11, 5)).toBe("2026-12-05");
    expect(formatReadableDate("2026-12-30")).toBe("Dec 30, 2026");
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 });

    const grid = buildCalendarGrid(2026, 11, "2026-12-30");
    expect(grid).toHaveLength(42);
    expect(grid[0].isoDate).toBe("2026-11-29");
    expect(grid[0].inCurrentMonth).toBe(false);
    expect(grid.find((cell) => cell.isoDate === "2026-12-30")?.isToday).toBe(
      true,
    );
  });
});

describe("DatePicker", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 30, 12, 0, 0));
    mockMatchMedia(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("opens on desktop, navigates months, selects a day, and closes on outside click", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onChange = vi.fn();

    render(
      <div>
        <button type="button">Outside control</button>
        <DatePicker
          id="expense-date"
          ariaLabel="Expense date"
          value="2026-12-15"
          onChange={onChange}
        />
      </div>,
    );

    const trigger = screen.getByRole("button", { name: "Expense date" });
    expect(trigger).toHaveAttribute("data-value", "2026-12-15");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const dialog = screen.getByRole("dialog", { name: "Expense date" });
    expect(within(dialog).getByText("December 2026")).toBeInTheDocument();

    const selectedDay = within(dialog).getByRole("button", {
      name: "Dec 15, 2026",
    });
    expect(selectedDay).toHaveAttribute("aria-pressed", "true");

    await user.click(
      within(dialog).getByRole("button", { name: "Next month" }),
    );
    expect(within(dialog).getByText("January 2027")).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Previous month" }),
    );
    expect(within(dialog).getByText("December 2026")).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Dec 20, 2026" }),
    );
    expect(onChange).toHaveBeenCalledWith("2026-12-20");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Outside control" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("supports Today and conditional Clear buttons", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onChange = vi.fn();

    const { rerender } = render(
      <DatePicker
        ariaLabel="Filter date"
        value=""
        allowClear
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Filter date" }));
    expect(
      screen.queryByRole("button", { name: "Clear" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-12-30");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(
      <DatePicker
        ariaLabel="Filter date"
        value="2026-12-10"
        allowClear
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Filter date" }));
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(
      <DatePicker
        ariaLabel="Filter date"
        value="2026-12-10"
        allowClear={false}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Filter date" }));
    expect(
      screen.queryByRole("button", { name: "Clear" }),
    ).not.toBeInTheDocument();
  });

  it("supports Arrow keys, PageUp/PageDown, and Enter selection", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onChange = vi.fn();

    render(
      <DatePicker
        ariaLabel="Transaction date"
        value="2026-12-15"
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Transaction date" }));
    const dialog = screen.getByRole("dialog");

    expect(
      within(dialog).getByRole("button", { name: "Dec 15, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    expect(
      within(dialog).getByRole("button", { name: "Dec 16, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{ArrowLeft}");
    expect(
      within(dialog).getByRole("button", { name: "Dec 15, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    expect(
      within(dialog).getByRole("button", { name: "Dec 22, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{ArrowUp}");
    expect(
      within(dialog).getByRole("button", { name: "Dec 15, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{PageUp}");
    expect(within(dialog).getByText("November 2026")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Nov 15, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{PageDown}");
    expect(within(dialog).getByText("December 2026")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Dec 15, 2026" }),
    ).toHaveFocus();

    await user.keyboard("{ArrowRight}{Enter}");
    expect(onChange).toHaveBeenCalledWith("2026-12-16");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("captures Escape so parent bubble listeners do not close outer modals", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const parentKeyDown = vi.fn();
    window.addEventListener("keydown", parentKeyDown);

    try {
      render(
        <DatePicker
          ariaLabel="Nested date"
          value="2026-12-15"
          onChange={vi.fn()}
        />,
      );

      await user.click(screen.getByRole("button", { name: "Nested date" }));
      expect(screen.getByRole("dialog")).toBeInTheDocument();

      fireEvent.keyDown(document.activeElement ?? document.body, {
        key: "Escape",
      });

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(parentKeyDown).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", parentKeyDown);
    }
  });

  it("renders a mobile bottom sheet with drag handle, sheetTitle header, and close button", async () => {
    mockMatchMedia(true);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(
      <DatePicker
        ariaLabel="Occurred on"
        sheetTitle="Pick transaction date"
        value="2026-12-15"
        onChange={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Occurred on" }));
    const dialog = screen.getByRole("dialog", {
      name: "Pick transaction date",
    });

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      dialog.querySelector('[data-drag-handle="true"]'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("heading", { name: "Pick transaction date" }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Close date picker" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
