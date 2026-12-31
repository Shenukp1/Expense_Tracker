// The purpose of this file is to test Select popover positioning, keyboard navigation,
// Escape capture isolation, disabled options, and mobile bottom-sheet rendering.

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computePopoverPosition } from "./dropdownUtils";
import type { PopoverCoordinates } from "./dropdownUtils";
import { Select } from "./Select";
import type { SelectOption } from "./Select";

const SAMPLE_OPTIONS: readonly SelectOption[] = [
  { value: "jan", label: "January" },
  { value: "feb", label: "February", disabled: true },
  { value: "mar", label: "March" },
  { value: "may", label: "May" },
  { value: "dec", label: "December" },
];

const ORIGINAL_MATCH_MEDIA: typeof window.matchMedia | undefined =
  window.matchMedia;

function mockMatchMedia(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn((query: string): MediaQueryList => ({
      matches,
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

afterEach((): void => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: ORIGINAL_MATCH_MEDIA,
  });
});

describe("computePopoverPosition", (): void => {
  it("prefers below with a 6px gap and caps maxHeight at 280px", (): void => {
    const triggerRect = {
      top: 100,
      bottom: 144,
      left: 40,
      right: 240,
      width: 200,
      height: 44,
      x: 40,
      y: 100,
      toJSON: (): object => ({}),
    } as DOMRect;

    const coords: PopoverCoordinates = computePopoverPosition(
      triggerRect,
      400,
      1024,
      768,
    );

    expect(coords.placement).toBe("bottom");
    expect(coords.top).toBe(150);
    expect(coords.left).toBe(40);
    expect(coords.minWidth).toBe(200);
    expect(coords.maxHeight).toBe(280);
  });

  it("flips above when below lacks space and clamps horizontally with a 12px gutter", (): void => {
    const triggerRect = {
      top: 520,
      bottom: 564,
      left: 310,
      right: 510,
      width: 200,
      height: 44,
      x: 310,
      y: 520,
      toJSON: (): object => ({}),
    } as DOMRect;

    const coords: PopoverCoordinates = computePopoverPosition(
      triggerRect,
      200,
      400,
      600,
    );

    expect(coords.placement).toBe("top");
    expect(coords.top).toBe(314);
    expect(coords.left).toBe(188);
    expect(coords.minWidth).toBe(200);
    expect(coords.maxHeight).toBe(280);
  });
});

describe("Select", (): void => {
  it("opens desktop popover, selects an enabled option, ignores disabled options, and closes on outside click without submitting parent form", async (): Promise<void> => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>): void => {
      event.preventDefault();
    });

    render(
      <form onSubmit={onSubmit}>
        <Select
          ariaLabel="Budget month"
          value="jan"
          options={SAMPLE_OPTIONS}
          onChange={onChange}
        />
        <button type="button">Outside target</button>
      </form>,
    );

    const trigger: HTMLElement = screen.getByRole("combobox", {
      name: "Budget month",
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("data-value", "jan");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const listbox: HTMLElement = screen.getByRole("listbox", {
      name: "Budget month",
    });
    expect(listbox.parentElement).toBe(document.body);

    const disabledOption: HTMLElement = within(listbox).getByRole("option", {
      name: "February",
    });
    expect(disabledOption).toHaveAttribute("aria-disabled", "true");
    await user.click(disabledOption);
    expect(onChange).not.toHaveBeenCalled();

    const outsideButton: HTMLElement = screen.getByRole("button", {
      name: "Outside target",
    });
    fireEvent.mouseDown(outsideButton);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "March" }));
    expect(onChange).toHaveBeenCalledWith("mar");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("supports keyboard navigation with Arrow keys, Home/End, Enter, Space, type-ahead, and Tab", async (): Promise<void> => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Select
        ariaLabel="Category"
        value="jan"
        options={SAMPLE_OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger: HTMLElement = screen.getByRole("combobox", {
      name: "Category",
    });
    trigger.focus();

    await user.keyboard("{ArrowDown}");
    const listbox: HTMLElement = screen.getByRole("listbox", {
      name: "Category",
    });
    const januaryOption: HTMLElement = within(listbox).getByRole("option", {
      name: "January",
    });
    expect(trigger).toHaveAttribute("aria-activedescendant", januaryOption.id);

    // ArrowDown skips disabled "February" and lands on "March".
    await user.keyboard("{ArrowDown}");
    const marchOption: HTMLElement = within(listbox).getByRole("option", {
      name: "March",
    });
    expect(trigger).toHaveAttribute("aria-activedescendant", marchOption.id);

    await user.keyboard("{End}");
    const decemberOption: HTMLElement = within(listbox).getByRole("option", {
      name: "December",
    });
    expect(trigger).toHaveAttribute("aria-activedescendant", decemberOption.id);

    await user.keyboard("{Home}");
    expect(trigger).toHaveAttribute("aria-activedescendant", januaryOption.id);

    await user.keyboard("{ArrowUp}");
    expect(trigger).toHaveAttribute("aria-activedescendant", decemberOption.id);

    // Pressing "m" cycles to March, then pressing "m" again cycles to May.
    await user.keyboard("m");
    expect(trigger).toHaveAttribute("aria-activedescendant", marchOption.id);
    await user.keyboard("m");
    const mayOption: HTMLElement = within(listbox).getByRole("option", {
      name: "May",
    });
    expect(trigger).toHaveAttribute("aria-activedescendant", mayOption.id);

    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("may");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // Space opens the listbox and Enter/Space selects active option.
    await user.keyboard(" ");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes only the Select on Escape and blocks parent window bubble listeners", async (): Promise<void> => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    const parentEscapeSpy = vi.fn();
    window.addEventListener("keydown", parentEscapeSpy);

    try {
      render(
        <Select
          ariaLabel="Month"
          value="jan"
          options={SAMPLE_OPTIONS}
          onChange={vi.fn()}
        />,
      );

      const trigger: HTMLElement = screen.getByRole("combobox", {
        name: "Month",
      });
      await user.click(trigger);
      expect(screen.getByRole("listbox")).toBeInTheDocument();

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(parentEscapeSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", parentEscapeSpy);
    }
  });

  it("renders a mobile bottom sheet with drag handle, sheetTitle header, and close button", async (): Promise<void> => {
    mockMatchMedia(true);
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Select
        ariaLabel="Account month"
        sheetTitle="Choose billing month"
        value=""
        placeholder="Pick month"
        options={SAMPLE_OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger: HTMLElement = screen.getByRole("combobox", {
      name: "Account month",
    });
    expect(trigger).toHaveTextContent("Pick month");

    await user.click(trigger);
    expect(screen.getByTestId("select-sheet-handle")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Choose billing month" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close options" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "December" }));
    expect(onChange).toHaveBeenCalledWith("dec");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
