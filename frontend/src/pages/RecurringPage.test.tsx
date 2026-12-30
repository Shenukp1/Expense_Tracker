// The purpose of this file is to test RecurringPage month switching, income CRUD,
// arrears settling, postToBudget 409 handling, archiving, optional savings goal linking, and ?new=1 modal open.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type {
  IncomeStreamsResponse,
  RecurringMonthResponse,
} from "../types/recurring";
import RecurringPage from "./RecurringPage";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const getCurrentMonthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const shiftMonthKey = (monthKey: string, delta: number) => {
  const [y, m] = monthKey.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};

const renderPage = (initialPath = "/recurring") =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/recurring" element={<RecurringPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

describe("RecurringPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("switches months and manages income streams CRUD", async () => {
    const user = userEvent.setup();
    const currentMonth = getCurrentMonthKey();
    const prevMonth = shiftMonthKey(currentMonth, -1);

    let streams = [
      {
        id: "inc-1",
        name: "Primary Paycheck",
        amount: 2000,
        cadence: "monthly" as const,
        startDate: "2026-01-01",
        endDate: null,
        isActive: true,
        notes: "Salary",
        projectedMonthlyAmount: 2000,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url === "/api/auth/me") {
          return jsonResponse({
            id: "u1",
            username: "alex",
            currencyCode: "USD",
          });
        }
        if (url === "/api/categories") {
          return jsonResponse([
            { id: "cat-1", name: "Bills", createdAt: "2026-01-01T00:00:00Z" },
          ]);
        }
        if (url === "/api/savings-goals") {
          return jsonResponse([]);
        }
        if (url.startsWith("/api/income-streams?month=") && method === "GET") {
          const month = new URL(url, "http://localhost").searchParams.get(
            "month",
          );
          const total = streams.reduce(
            (acc, s) => acc + (s.isActive ? s.amount : 0),
            0,
          );
          const payload: IncomeStreamsResponse = {
            streams: streams.map((s) => ({
              ...s,
              projectedMonthlyAmount: s.isActive ? s.amount : 0,
            })),
            month,
            projectedMonthlyTotal: total,
          };
          return jsonResponse(payload);
        }
        if (url === "/api/income-streams" && method === "POST") {
          const body = JSON.parse(String(init?.body));
          const created = {
            id: "inc-2",
            ...body,
            projectedMonthlyAmount: body.amount,
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          };
          streams = [...streams, created];
          return jsonResponse(created, 201);
        }
        if (url === "/api/income-streams/inc-1" && method === "PUT") {
          const body = JSON.parse(String(init?.body));
          streams = streams.map((s) =>
            s.id === "inc-1" ? { ...s, ...body } : s,
          );
          return jsonResponse(streams[0]);
        }
        if (url === "/api/income-streams/inc-2" && method === "DELETE") {
          streams = streams.filter((s) => s.id !== "inc-2");
          return new Response(null, { status: 204 });
        }
        if (url.startsWith("/api/recurring?month=") && method === "GET") {
          const month = new URL(url, "http://localhost").searchParams.get(
            "month",
          )!;
          const payload: RecurringMonthResponse = {
            month,
            summary: { dueThisMonth: 0, carriedArrears: 0, paid: 0 },
            commitments: [],
          };
          return jsonResponse(payload);
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      });

    renderPage();

    expect(await screen.findByText("Primary Paycheck")).toBeInTheDocument();
    expect(screen.getAllByText("$2,000").length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/recurring?month=${encodeURIComponent(prevMonth)}`,
        expect.anything(),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/income-streams?month=${encodeURIComponent(prevMonth)}`,
        expect.anything(),
      );
    });

    await user.click(screen.getByRole("button", { name: "+ Add Income" }));
    const addDialog = screen.getByRole("dialog", {
      name: "Add Income Stream",
    });
    await user.type(within(addDialog).getByLabelText("Name"), "Freelance");
    await user.type(within(addDialog).getByLabelText("Amount"), "500");
    await user.click(
      within(addDialog).getByRole("button", { name: "Add Income" }),
    );

    expect(await screen.findByText("Freelance")).toBeInTheDocument();
    expect(screen.getByText("$2,500")).toBeInTheDocument();

    const paycheckRow = screen.getByText("Primary Paycheck").closest("li")!;
    await user.click(within(paycheckRow).getByRole("button", { name: "Edit" }));
    const editDialog = screen.getByRole("dialog", {
      name: "Edit Income Stream",
    });
    const amountInput = within(editDialog).getByLabelText("Amount");
    await user.clear(amountInput);
    await user.type(amountInput, "2200");
    await user.click(
      within(editDialog).getByRole("button", { name: "Save Changes" }),
    );

    expect(await screen.findByText("$2,700")).toBeInTheDocument();

    const freelanceRow = screen.getByText("Freelance").closest("li")!;
    await user.click(
      within(freelanceRow).getByRole("button", { name: "Delete" }),
    );
    await user.click(
      within(freelanceRow).getByRole("button", { name: "Confirm" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Freelance")).not.toBeInTheDocument();
    });
  });

  it("renders 2x arrears pill, retroactively settles prior month, handles postToBudget 409, and archives", async () => {
    const user = userEvent.setup();
    const currentMonth = getCurrentMonthKey();

    let priorStatus: "unpaid" | "paid" | "skipped" = "unpaid";
    let currentStatus: "unpaid" | "paid" | "skipped" = "unpaid";
    let isActive = true;
    const patchCalls: Array<{ url: string; body: unknown }> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/auth/me") {
        return jsonResponse({ id: "u1", username: "alex", currencyCode: "USD" });
      }
      if (url === "/api/categories") {
        return jsonResponse([]);
      }
      if (url === "/api/savings-goals") {
        return jsonResponse([]);
      }
      if (url.startsWith("/api/income-streams")) {
        return jsonResponse({
          streams: [],
          month: currentMonth,
          projectedMonthlyTotal: 0,
        });
      }
      if (url.startsWith("/api/recurring?month=") && method === "GET") {
        const priorUnpaid =
          priorStatus === "unpaid"
            ? [
                {
                  id: "occ-prior",
                  recurringCommitmentId: "rec-1",
                  dueDate: "2026-11-15",
                  amountDue: 100,
                  status: "unpaid" as const,
                  paidAt: null,
                  transactionId: null,
                },
              ]
            : [];
        const currentOcc = {
          id: "occ-curr",
          recurringCommitmentId: "rec-1",
          dueDate: `${currentMonth}-15`,
          amountDue: 125,
          status: currentStatus,
          paidAt: currentStatus === "paid" ? "2026-12-15T10:00:00Z" : null,
          transactionId: null,
        };
        const unpaidCount =
          priorUnpaid.length + (currentStatus === "unpaid" ? 1 : 0);
        const carried = priorUnpaid.reduce((sum, o) => sum + o.amountDue, 0);
        const cumulative =
          carried + (currentStatus === "unpaid" ? currentOcc.amountDue : 0);

        const payload: RecurringMonthResponse = {
          month: currentMonth,
          summary: {
            dueThisMonth: currentStatus === "skipped" ? 0 : 125,
            carriedArrears: carried,
            paid: currentStatus === "paid" ? 125 : 0,
          },
          commitments: [
            {
              id: "rec-1",
              name: "Internet",
              amount: 125,
              commitmentType: "bill",
              cadence: "monthly",
              startDate: "2026-11-15",
              endDate: isActive ? null : "2026-12-30",
              categoryId: null,
              categoryName: null,
              savingsGoalId: null,
              savingsGoalName: null,
              isActive,
              notes: null,
              currentMonthOccurrences: [currentOcc],
              priorUnpaidOccurrences: priorUnpaid,
              unpaidCount,
              unpaidMultiplier: unpaidCount,
              cumulativeAmountDue: cumulative,
              carriedArrearsAmount: carried,
              dueThisMonthAmount: currentStatus === "skipped" ? 0 : 125,
              paidThisMonthAmount: currentStatus === "paid" ? 125 : 0,
            },
          ],
        };
        return jsonResponse(payload);
      }
      if (url === "/api/recurring/occurrences/occ-prior" && method === "PATCH") {
        const body = JSON.parse(String(init?.body));
        patchCalls.push({ url, body });
        priorStatus = body.status;
        return jsonResponse({
          id: "occ-prior",
          recurringCommitmentId: "rec-1",
          dueDate: "2026-11-15",
          amountDue: 100,
          status: priorStatus,
          paidAt: priorStatus === "paid" ? "2026-12-20T00:00:00Z" : null,
          transactionId: null,
        });
      }
      if (url === "/api/recurring/occurrences/occ-curr" && method === "PATCH") {
        const body = JSON.parse(String(init?.body));
        patchCalls.push({ url, body });
        if (body.postToBudget) {
          // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
          // Return 409 when postToBudget is checked without a budget tracker so we verify
          // the page shows the error inline without changing the mocked occurrence status.
          return jsonResponse(
            {
              error:
                "No budget tracker exists for December 2026. Create a budget tracker for that month first.",
            },
            409,
          );
        }
        currentStatus = body.status;
        return jsonResponse({
          id: "occ-curr",
          recurringCommitmentId: "rec-1",
          dueDate: `${currentMonth}-15`,
          amountDue: 125,
          status: currentStatus,
          paidAt: null,
          transactionId: null,
        });
      }
      if (url === "/api/recurring/rec-1" && method === "DELETE") {
        isActive = false;
        return jsonResponse({
          id: "rec-1",
          name: "Internet",
          amount: 125,
          commitmentType: "bill",
          cadence: "monthly",
          startDate: "2026-11-15",
          endDate: "2026-12-30",
          categoryId: null,
          categoryName: null,
          savingsGoalId: null,
          savingsGoalName: null,
          isActive: false,
          notes: null,
          createdAt: "2026-11-01T00:00:00Z",
          updatedAt: "2026-12-30T00:00:00Z",
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    renderPage();

    expect(await screen.findByText("Internet")).toBeInTheDocument();
    expect(screen.getByText("2x · $225 due")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Show prior unpaid months \(1\)/i }),
    );
    expect(screen.getByText("Nov 15, 2026")).toBeInTheDocument();
    expect(screen.getByText("snapshotted")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Skip" }));
    await waitFor(() => {
      expect(screen.queryByText("2x · $225 due")).not.toBeInTheDocument();
    });
    expect(patchCalls[0]).toEqual({
      url: "/api/recurring/occurrences/occ-prior",
      body: { status: "skipped", postToBudget: false },
    });

    await user.click(
      screen.getByLabelText("Also post to budget month when marking paid"),
    );
    await user.click(screen.getByRole("button", { name: "Paid" }));

    expect(
      await screen.findByText(
        "No budget tracker exists for December 2026. Create a budget tracker for that month first.",
      ),
    ).toBeInTheDocument();
    expect(patchCalls[1]).toEqual({
      url: "/api/recurring/occurrences/occ-curr",
      body: { status: "paid", postToBudget: true },
    });

    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.click(screen.getByRole("button", { name: "Confirm Archive" }));
    expect(await screen.findByText("Archived")).toBeInTheDocument();
  });

  it("auto-opens Add Recurring modal when navigated with ?new=1", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/auth/me") {
        return jsonResponse({ id: "u1", username: "alex", currencyCode: "USD" });
      }
      if (url === "/api/categories") {
        return jsonResponse([]);
      }
      if (url === "/api/savings-goals") {
        return jsonResponse([]);
      }
      if (url.startsWith("/api/income-streams")) {
        return jsonResponse({
          streams: [],
          month: getCurrentMonthKey(),
          projectedMonthlyTotal: 0,
        });
      }
      if (url.startsWith("/api/recurring?month=")) {
        return jsonResponse({
          month: getCurrentMonthKey(),
          summary: { dueThisMonth: 0, carriedArrears: 0, paid: 0 },
          commitments: [],
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderPage("/recurring?new=1");

    expect(
      await screen.findByRole("dialog", { name: "Add Recurring Commitment" }),
    ).toBeInTheDocument();
  });

  it("links a recurring savings commitment to a savings goal", async () => {
    const user = userEvent.setup();
    const currentMonth = getCurrentMonthKey();
    let submittedPayload: unknown = null;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/auth/me") {
        return jsonResponse({ id: "u1", username: "alex", currencyCode: "USD" });
      }
      if (url === "/api/categories") {
        return jsonResponse([]);
      }
      if (url === "/api/savings-goals") {
        return jsonResponse([
          {
            id: "g-1",
            name: "Emergency Fund",
            targetAmount: 5000,
            targetDate: null,
            notes: null,
            isArchived: false,
            currentSaved: 1000,
            percentComplete: 20,
            linkedRecurringCount: 0,
            linkedRecurringNames: [],
            contributions: [],
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
          {
            id: "g-arch",
            name: "Old Trip",
            targetAmount: 1000,
            targetDate: null,
            notes: null,
            isArchived: true,
            currentSaved: 1000,
            percentComplete: 100,
            linkedRecurringCount: 0,
            linkedRecurringNames: [],
            contributions: [],
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        ]);
      }
      if (url.startsWith("/api/income-streams")) {
        return jsonResponse({
          streams: [],
          month: currentMonth,
          projectedMonthlyTotal: 0,
        });
      }
      if (url.startsWith("/api/recurring?month=") && method === "GET") {
        return jsonResponse({
          month: currentMonth,
          summary: { dueThisMonth: 0, carriedArrears: 0, paid: 0 },
          commitments: [],
        });
      }
      if (url === "/api/recurring" && method === "POST") {
        submittedPayload = JSON.parse(String(init?.body));
        return jsonResponse(
          {
            id: "rec-save",
            ...(submittedPayload as Record<string, unknown>),
            categoryName: null,
            savingsGoalName: "Emergency Fund",
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
          },
          201,
        );
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    renderPage();
    await screen.findByRole("button", { name: "+ Add Recurring" });
    await user.click(screen.getByRole("button", { name: "+ Add Recurring" }));

    const dialog = screen.getByRole("dialog", {
      name: "Add Recurring Commitment",
    });

    // Hidden for bills
    expect(
      within(dialog).queryByLabelText("Savings Goal (optional)"),
    ).not.toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Name"), "Auto Save");
    await user.type(within(dialog).getByLabelText("Amount"), "250");
    await user.selectOptions(within(dialog).getByLabelText("Type"), "savings");

    const goalSelect = within(dialog).getByLabelText("Savings Goal (optional)");
    expect(goalSelect).toBeInTheDocument();
    expect(
      within(goalSelect).queryByRole("option", { name: /Old Trip/ }),
    ).not.toBeInTheDocument();
    await user.selectOptions(goalSelect, "g-1");

    await user.click(
      within(dialog).getByRole("button", { name: "Add Commitment" }),
    );

    await waitFor(() => {
      expect(submittedPayload).toMatchObject({
        name: "Auto Save",
        amount: 250,
        commitmentType: "savings",
        savingsGoalId: "g-1",
      });
    });
  });
});
