// The purpose of this file is to test AppShell auth redirects, offline banner updates, top-header Overview and username chip, centered dock navigation, in-place quick-add transaction modal, and Settings logout actions.

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import OverviewPage from "../pages/OverviewPage";
import RecurringPage from "../pages/RecurringPage";
import SavingsPage from "../pages/SavingsPage";
import SettingsPage from "../pages/SettingsPage";
import { AppShell } from "./AppShell";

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
            <Route path="/transactions" element={<div>Transactions Route</div>} />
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
    if (url === "/api/trackers" || url === "/api/categories") {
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

  it("navigates via top-header Overview and 4-tab bottom dock, displays username and currency in header, and logs out from Settings", async () => {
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
    const overviewLink = screen.getByRole("link", { name: "Overview" });
    expect(overviewLink).toHaveAttribute("aria-current", "page");

    const accountLink = screen.getByRole("link", { name: "Account settings" });
    expect(within(accountLink).getByText("alex")).toBeInTheDocument();
    expect(within(accountLink).getByText("CAD")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Budgets" }));
    expect(screen.getByText("Budgets Route")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Budgets" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(overviewLink).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("button", { name: "Transactions" }));
    expect(screen.getByText("Transactions Route")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Transactions" }),
    ).toHaveAttribute("aria-current", "page");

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

    await user.click(overviewLink);
    expect(
      screen.getByRole("heading", { level: 1, name: "Overview." }),
    ).toBeInTheDocument();

    await user.click(accountLink);
    expect(
      screen.getByRole("heading", { level: 1, name: "Settings." }),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByText("alex")).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByText("CAD")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Budgets" }),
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

  it("opens Add Transaction modal in place from the quick-add dock without changing routes", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/auth/me") {
        return Promise.resolve(
          mockJsonResponse({ id: "u1", username: "alex", currencyCode: "USD" }),
        );
      }
      if (url === "/api/trackers" && method === "GET") {
        return Promise.resolve(
          mockJsonResponse([
            {
              id: "t1",
              startMonthKey: "2026-08",
              endMonthKey: "2026-08",
              carryOverFromPrevious: true,
              months: [
                {
                  id: "m1",
                  monthKey: "2026-08",
                  year: 2026,
                  month: 7,
                  budget: 1000,
                  transactions: [],
                },
              ],
            },
          ]),
        );
      }
      if (url === "/api/categories") {
        return Promise.resolve(mockJsonResponse([]));
      }
      if (url === "/api/transactions" && method === "POST") {
        return Promise.resolve(
          mockJsonResponse({ id: "tx-new", name: "Snack" }, 201),
        );
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    renderShell("/savings");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Savings." }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(screen.getByRole("button", { name: "Add Transaction" }));

    const dialog = await screen.findByRole("dialog", { name: "Add Transaction" });
    await user.type(within(dialog).getByLabelText("Transaction Name"), "Snack");
    await user.type(within(dialog).getByLabelText("Amount ($)"), "5");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Add Transaction" }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("heading", { level: 1, name: "Savings." }),
    ).toBeInTheDocument();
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
