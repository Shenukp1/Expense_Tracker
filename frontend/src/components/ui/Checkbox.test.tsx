// The purpose of this file is to test Checkbox toggling, accessible labeling, and disabled state.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";

describe("Checkbox", (): void => {
  it("renders with an accessible label and toggles checked state", async (): Promise<void> => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <Checkbox
        id="carry-over"
        label="Carry over balance"
        checked={false}
        onChange={onChange}
      />,
    );

    const input: HTMLElement = screen.getByRole("checkbox", {
      name: "Carry over balance",
    });
    expect(input).not.toBeChecked();

    await user.click(input);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(
      <Checkbox
        id="carry-over"
        label="Carry over balance"
        checked
        onChange={onChange}
      />,
    );
    expect(input).toBeChecked();

    await user.click(screen.getByText("Carry over balance"));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("ignores interaction when disabled", async (): Promise<void> => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Checkbox
        label="Locked option"
        checked={false}
        disabled
        onChange={onChange}
      />,
    );

    const input: HTMLElement = screen.getByRole("checkbox", {
      name: "Locked option",
    });
    expect(input).toBeDisabled();

    await user.click(input);
    expect(onChange).not.toHaveBeenCalled();
  });
});
