// The purpose of this file is to test AppShell auth redirects, offline banner updates, dock navigation, and Settings logout actions.

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import OverviewPage from "../pages/OverviewPage";
import RecurringPage from "../pages/RecurringPage";
import SavingsPage from "../pages/SavingsPage";
import SettingsPage from "../pages/SettingsPage";
import { AppShell } from "./AppShell";

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
});

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const renderShell = (initialPath = "/") =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<AppShell />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/budgets" element={<div>Budgets Route</div>} />
            <Route path="/recurring" element={<RecurringPage />} />
            <Route path="/savings" element={<SavingsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

const mockFetchByUrl = (
  handlers: Record<string, () => Response | Promise<Response>>,
) =>
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = typeof input === "string" ? input : input.toString();
    const handler = handlers[url];
    if (handler) {
      return Promise.resolve(handler());
    }
    if (
      url === "/api/trackers" ||
      url === "/api/categories" ||
      url === "/api/savings-goals"
    ) {
      return Promise.resolve(mockJsonResponse([]));
    }
    if (url.startsWith("/api/income-streams")) {
      return Promise.resolve(
        mockJsonResponse({
          streams: [],
          month: "2026-12",
          projectedMonthlyTotal: 0,
        }),
      );
    }
    if (url.startsWith("/api/recurring?month=")) {
      return Promise.resolve(
        mockJsonResponse({
          month: "2026-12",
          summary: { dueThisMonth: 0, carriedArrears: 0, paid: 0 },
          commitments: [],
        }),
      );
    }
    if (url.startsWith("/api/dashboard/cashflow")) {
      return Promise.resolve(
        mockJsonResponse({
          month: "2026-12",
          projectedIncome: 0,
          recurringBillsTotal: 0,
          recurringArrearsTotal: 0,
          recurringSavingsTotal: 0,
          freelySpendable: 0,
          budgetBase: 0,
          rolloverIn: 0,
          effectiveBudget: 0,
          actualExpenses: 0,
          actualDeposits: 0,
          remainingBudget: 0,
          hasBudgetTracker: false,
          totalSaved: 0,
          savingsGoalsCount: 0,
        }),
      );
    }
    if (url.startsWith("/api/analytics/spending")) {
      return Promise.resolve(
        mockJsonResponse({
          from: "2026-07",
          to: "2026-12",
          monthlyTrend: [],
          categoryBreakdown: [],
        }),
      );
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  });

describe("AppShell", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window.navigator, "onLine", {
      value: true,
      configurable: true,
    });
  });

  it("redirects unauthenticated users to /login after loading", async () => {
    let resolveFetch!: (response: Response) => void;
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    renderShell("/savings");
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");

    resolveFetch(mockJsonResponse({ error: "Unauthorized" }, 401));
    expect(await screen.findByText("Login Screen")).toBeInTheDocument();
  });

  it("shows and clears offline banner on browser online/offline events", async () => {
    Object.defineProperty(window.navigator, "onLine", {
      value: true,
      configurable: true,
    });
    mockFetchByUrl({
      "/api/auth/me": () =>
        mockJsonResponse({ id: "u1", username: "alex", currencyCode: "CAD" }),
    });

    renderShell("/");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Overview." }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Offline — reconnect to Tailscale to sync changes."),
    ).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });

    expect(
      screen.getByText("Offline — reconnect to Tailscale to sync changes."),
    ).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(
      screen.queryByText("Offline — reconnect to Tailscale to sync changes."),
    ).not.toBeInTheDocument();
  });

  it("navigates across routes, highlights active dock tab, and logs out from Settings", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetchByUrl({
      "/api/auth/me": () =>
        mockJsonResponse({ id: "u1", username: "alex", currencyCode: "CAD" }),
      "/api/auth/logout": () => new Response(null, { status: 204 }),
    });

    renderShell("/");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Overview." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.click(screen.getByRole("button", { name: "Recurring" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Recurring." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recurring" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.click(screen.getByRole("button", { name: "Savings" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Savings." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Savings" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.click(screen.getByRole("link", { name: "Account settings" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Settings." }),
    ).toBeInTheDocument();
    expect(screen.getByText("alex", { selector: "span.font-serif" })).toBeInTheDocument();
    expect(screen.getByText("CAD", { selector: "span" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("button", { name: "Log Out" }));
    expect(await screen.findByText("Login Screen")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/auth/logout",
        expect.objectContaining({ method: "POST", credentials: "include" }),
      );
    });
  });

  it("supports Log Out All Devices from Settings", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetchByUrl({
      "/api/auth/me": () =>
        mockJsonResponse({ id: "u1", username: "alex", currencyCode: "USD" }),
      "/api/auth/logout-all": () => new Response(null, { status: 204 }),
    });

    renderShell("/settings");

    await screen.findByRole("heading", { level: 1, name: "Settings." });
    await user.click(
      screen.getByRole("button", { name: "Log Out All Devices" }),
    );

    expect(await screen.findByText("Login Screen")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout-all",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });
});
