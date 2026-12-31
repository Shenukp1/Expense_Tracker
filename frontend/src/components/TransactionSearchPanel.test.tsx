// The purpose of this file is to test TransactionSearchPanel query filters,
// clear controls, empty/error states, and edit/delete callbacks.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getCurrentLocalDate } from "../types/monthlyBudgets";
import { TransactionSearchPanel } from "./TransactionSearchPanel";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const categories = [
  { id: "cat-groceries", name: "Groceries", createdAt: "" },
  { id: "cat-utilities", name: "Utilities", createdAt: "" },
];

describe("TransactionSearchPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("queries backend with keyword, category, type, and date filters and clears cleanly", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse([
          {
            id: "tx-1",
            monthAllocationId: "m-1",
            monthKey: "2026-08",
            categoryId: "cat-groceries",
            categoryName: "Groceries",
            name: "Farmers Market",
            amount: 45.5,
            type: "expense",
            occurredOn: "2026-08-12",
            notes: "Apples and greens",
          },
        ]),
      );

    render(
      <TransactionSearchPanel categories={categories} currencyCode="CAD" />,
    );

    expect(await screen.findByText("Farmers Market")).toBeInTheDocument();
    expect(screen.getByText("-CA$45.50")).toBeInTheDocument();
    expect(screen.getByText("Apples and greens")).toBeInTheDocument();
    expect(screen.getByText("Groceries", { selector: "span" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Category"));
    await user.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: "Groceries",
      }),
    );
    await user.click(screen.getByLabelText("Type"));
    await user.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: "Expense",
      }),
    );
    const today = getCurrentLocalDate();
    await user.click(screen.getByLabelText("From Date"));
    await user.click(
      within(screen.getByRole("dialog", { name: "From Date" })).getByRole(
        "button",
        { name: "Today" },
      ),
    );
    await user.type(screen.getByLabelText("Keyword"), "apple");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(
        urls.some(
          (u) =>
            u.includes("q=apple") &&
            u.includes("categoryId=cat-groceries") &&
            u.includes("type=expense") &&
            u.includes(`from=${today}`),
        ),
      ).toBe(true);
    });

    await user.click(screen.getByRole("button", { name: "Clear Filters" }));
    expect(screen.getByLabelText("Keyword")).toHaveValue("");
    expect(screen.getByLabelText("Category")).toHaveAttribute("data-value", "");
    expect(screen.getByLabelText("Type")).toHaveAttribute("data-value", "");
    expect(screen.getByLabelText("From Date")).toHaveAttribute(
      "data-value",
      "",
    );
    expect(screen.getByLabelText("To Date")).toHaveAttribute("data-value", "");
  });

  it("shows empty and error states and invokes edit/delete callbacks", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const tx = {
      id: "tx-9",
      monthAllocationId: "m-9",
      monthKey: "2026-09",
      categoryId: null,
      categoryName: null,
      name: "Refund",
      amount: 30,
      type: "deposit" as const,
      occurredOn: "2026-09-02",
      notes: null,
    };

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse([tx]))
      .mockResolvedValueOnce(jsonResponse([]));

    render(
      <TransactionSearchPanel
        categories={categories}
        onEditTransaction={onEdit}
        onDeleteTransaction={onDelete}
      />,
    );

    expect(await screen.findByText("Refund")).toBeInTheDocument();
    expect(screen.getByText("+$30")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith(tx);

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(tx);
    expect(
      await screen.findByText("No transactions recorded yet."),
    ).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: "Search failed." }, 500),
    );
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("Search failed.")).toBeInTheDocument();
  });
});
