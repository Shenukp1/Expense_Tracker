// The purpose of this file is to test OverviewPage cash-flow cards, month switching, charts, and error retry states.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { AuthProvider } from "../context/AuthContext";
import OverviewPage from "./OverviewPage";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const makeCashflow = (month: string, overrides: Record<string, unknown> = {}) => ({
  month,
  projectedIncome: 4500,
  recurringBillsTotal: 1200,
  recurringArrearsTotal: 250,
  recurringSavingsTotal: 300,
  freelySpendable: 3000,
  budgetBase: 1500,
  rolloverIn: 200,
  effectiveBudget: 1700,
  actualExpenses: 600,
  actualDeposits: 100,
  remainingBudget: 1200,
  hasBudgetTracker: true,
  totalSaved: 800,
  savingsGoalsCount: 2,
  ...overrides,
});

const makeAnalytics = (from: string, to: string) => ({
  from,
  to,
  monthlyTrend: [
    {
      monthKey: from,
      budget: 1400,
      effectiveBudget: 1400,
      expenses: 900,
      deposits: 0,
      netSpent: 900,
    },
    {
      monthKey: to,
      budget: 1500,
      effectiveBudget: 1700,
      expenses: 600,
      deposits: 100,
      netSpent: 500,
    },
  ],
  categoryBreakdown: [
    {
      categoryId: "c1",
      categoryName: "Groceries",
      totalSpent: 650,
      count: 4,
    },
    {
      categoryId: null,
      categoryName: "Uncategorized",
      totalSpent: 150,
      count: 2,
    },
  ],
});

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
});

describe("OverviewPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders cash-flow cards, arrears, signed rollover, and analytics charts", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "CAD",
        });
      }
      if (url.startsWith("/api/dashboard/cashflow")) {
        return mockJsonResponse(makeCashflow("2026-12"));
      }
      if (url.startsWith("/api/analytics/spending")) {
        return mockJsonResponse(makeAnalytics("2026-07", "2026-12"));
      }
      return mockJsonResponse({ error: "Not found" }, 404);
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <OverviewPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Projected Income")).toBeInTheDocument();
    expect(screen.getByText("CA$4,500")).toBeInTheDocument();
    expect(screen.getByText("Recurring Bills & Savings")).toBeInTheDocument();
    expect(
      screen.getByText(/Includes CA\$250 in prior unpaid arrears/),
    ).toBeInTheDocument();
    expect(screen.getByText("CA$3,000")).toBeInTheDocument();
    expect(screen.getByText("Rollover +CA$200")).toBeInTheDocument();
    expect(screen.getByText("CA$800")).toBeInTheDocument();
    expect(screen.getByText("2 active goals")).toBeInTheDocument();
    expect(screen.getByText("Monthly Trend")).toBeInTheDocument();
    expect(screen.getByText("Category Breakdown")).toBeInTheDocument();
    expect(screen.getByText("Groceries")).toBeInTheDocument();
  });

  it("switches months with Prev/Next and handles missing budget tracker state", async () => {
    const user = userEvent.setup();
    const cashflowCalls: string[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "USD",
        });
      }
      if (url.startsWith("/api/dashboard/cashflow")) {
        cashflowCalls.push(url);
        return mockJsonResponse(
          makeCashflow("2026-11", {
            hasBudgetTracker: false,
            effectiveBudget: 0,
            rolloverIn: 0,
          }),
        );
      }
      if (url.startsWith("/api/analytics/spending")) {
        return mockJsonResponse(makeAnalytics("2026-06", "2026-11"));
      }
      return mockJsonResponse({ error: "Not found" }, 404);
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <OverviewPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/No budget tracker covers/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Set up budget" }),
    ).toHaveAttribute("href", "/budgets");

    const initialLabel = screen.getByTestId("active-month-label").textContent;
    await user.click(screen.getByRole("button", { name: "Prev" }));

    await waitFor(() => {
      expect(cashflowCalls.length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByTestId("active-month-label").textContent).not.toBe(
      initialLabel,
    );

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(screen.getByTestId("active-month-label").textContent).toBe(
        initialLabel,
      );
    });
  });

  it("shows an error banner and retries loading", async () => {
    const user = userEvent.setup();
    let shouldFail = true;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "USD",
        });
      }
      if (shouldFail) {
        return mockJsonResponse({ error: "Database unavailable." }, 500);
      }
      if (url.startsWith("/api/dashboard/cashflow")) {
        return mockJsonResponse(makeCashflow("2026-12"));
      }
      return mockJsonResponse(makeAnalytics("2026-07", "2026-12"));
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <OverviewPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database unavailable.",
    );

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Projected Income")).toBeInTheDocument();
  });
});
