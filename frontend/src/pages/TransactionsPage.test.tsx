// The purpose of this file is to test TransactionsPage empty state, search panel rendering, add modal, edit, and delete syncing with AppShell.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../components/AppShell";
import { AuthProvider } from "../context/AuthContext";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";
import TransactionsPage from "./TransactionsPage";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const makeTracker = (): MonthlyBudgetTracker => ({
  id: "t-1",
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
      transactions: [],
    },
  ],
});

const renderTransactionsRoute = () =>
  render(
    <MemoryRouter initialEntries={["/transactions"]}>
      <AuthProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/budgets" element={<div>Budgets Route</div>} />
            <Route path="/transactions" element={<TransactionsPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

describe("TransactionsPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows empty state and navigates to /budgets when clicking + Add Budget Tracker", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/me") {
        return Promise.resolve(
          mockJsonResponse({ id: "u1", username: "alex", currencyCode: "USD" }),
        );
      }
      if (url === "/api/trackers" || url === "/api/categories") {
        return Promise.resolve(mockJsonResponse([]));
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    renderTransactionsRoute();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Transactions." }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        "No budget trackers yet. Create a budget tracker first to start recording transactions.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "+ Add Transaction" }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    expect(await screen.findByText("Budgets Route")).toBeInTheDocument();
  });

  it("renders search results and supports adding and deleting transactions synced with trackers", async () => {
    const user = userEvent.setup();
    let txs = [
      {
        id: "tx-1",
        monthAllocationId: "m-aug",
        monthKey: "2026-08",
        categoryId: "c-1",
        categoryName: "Groceries",
        name: "Farmers Market",
        amount: 40,
        type: "expense" as const,
        occurredOn: "2026-08-05",
        notes: null,
      },
    ];
    let trackerFetches = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/auth/me") {
        return Promise.resolve(
          mockJsonResponse({ id: "u1", username: "alex", currencyCode: "CAD" }),
        );
      }
      if (url === "/api/trackers" && method === "GET") {
        trackerFetches += 1;
        return Promise.resolve(mockJsonResponse([makeTracker()]));
      }
      if (url === "/api/categories" && method === "GET") {
        return Promise.resolve(
          mockJsonResponse([
            { id: "c-1", name: "Groceries", createdAt: "" },
          ]),
        );
      }
      if (url === "/api/transactions" && method === "GET") {
        return Promise.resolve(mockJsonResponse(txs));
      }
      if (url === "/api/transactions" && method === "POST") {
        const body = JSON.parse(String(init?.body));
        const created = {
          id: "tx-2",
          monthAllocationId: body.monthAllocationId,
          monthKey: body.monthKey,
          categoryId: body.categoryId,
          categoryName: "Groceries",
          name: body.name,
          amount: body.amount,
          type: body.type,
          occurredOn: body.occurredOn,
          notes: body.notes,
        };
        txs = [...txs, created];
        return Promise.resolve(mockJsonResponse(created, 201));
      }
      if (url === "/api/transactions/tx-1" && method === "DELETE") {
        txs = txs.filter((tx) => tx.id !== "tx-1");
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    renderTransactionsRoute();

    expect(await screen.findByText("Farmers Market")).toBeInTheDocument();
    expect(screen.getByText("-CA$40")).toBeInTheDocument();

    const fetchesBeforeAdd = trackerFetches;
    await user.click(screen.getByRole("button", { name: "+ Add Transaction" }));
    const dialog = screen.getByRole("dialog", { name: "Add Transaction" });
    await user.type(within(dialog).getByLabelText("Transaction Name"), "Coffee");
    await user.type(within(dialog).getByLabelText("Amount ($)"), "6.50");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));

    expect(await screen.findByText("Coffee")).toBeInTheDocument();
    expect(trackerFetches).toBeGreaterThan(fetchesBeforeAdd);

    const farmersItem = screen.getByText("Farmers Market").closest("li")!;
    await user.click(within(farmersItem).getByRole("button", { name: "Delete" }));
    expect(screen.queryByText("Farmers Market")).not.toBeInTheDocument();
  });
});
