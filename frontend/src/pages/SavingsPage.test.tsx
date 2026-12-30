// The purpose of this file is to test creating goals, logging deposits/withdrawals, archive toggling, and manual-only entry deletion on SavingsPage.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { SavingsGoal } from "../types/savings";
import SavingsPage from "./SavingsPage";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers:
      status === 204 ? undefined : { "Content-Type": "application/json" },
  });

const makeGoal = (overrides: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: "g-1",
  name: "Emergency Fund",
  targetAmount: 1000,
  targetDate: "2028-06-30",
  notes: "Six months of expenses",
  isArchived: false,
  currentSaved: 400,
  percentComplete: 40,
  linkedRecurringCount: 1,
  linkedRecurringNames: ["Monthly Auto Save"],
  contributions: [
    {
      id: "c-auto",
      savingsGoalId: "g-1",
      recurringOccurrenceId: "occ-1",
      amount: 250,
      type: "deposit",
      contributedOn: "2026-12-15",
      notes: "Recurring transfer",
      createdAt: "2026-12-15T12:00:00Z",
    },
    {
      id: "c-manual",
      savingsGoalId: "g-1",
      recurringOccurrenceId: null,
      amount: 150,
      type: "deposit",
      contributedOn: "2026-12-01",
      notes: "Opening transfer",
      createdAt: "2026-12-01T12:00:00Z",
    },
  ],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-15T12:00:00Z",
  ...overrides,
});

const renderSavingsPage = () =>
  render(
    <AuthProvider>
      <SavingsPage />
    </AuthProvider>,
  );

describe("SavingsPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders empty state and creates a new goal", async () => {
    const user = userEvent.setup();
    const createdGoal = makeGoal({
      id: "g-new",
      name: "Japan Trip",
      targetAmount: 3000,
      currentSaved: 0,
      percentComplete: 0,
      linkedRecurringCount: 0,
      linkedRecurringNames: [],
      contributions: [],
      notes: "Autumn flights",
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        if (url === "/api/auth/me") {
          return mockJsonResponse({
            id: "u1",
            username: "alex",
            currencyCode: "USD",
          });
        }
        if (url === "/api/savings-goals" && method === "GET") {
          const postCalled = fetchMock.mock.calls.some(
            ([u, opts]) =>
              String(u) === "/api/savings-goals" && opts?.method === "POST",
          );
          return mockJsonResponse(postCalled ? [createdGoal] : []);
        }
        if (url === "/api/savings-goals" && method === "POST") {
          return mockJsonResponse(createdGoal, 201);
        }
        return mockJsonResponse({ error: "Not found" }, 404);
      },
    );

    renderSavingsPage();

    expect(
      await screen.findByText("Start your first savings goal"),
    ).toBeInTheDocument();
    expect(screen.getByText("0 active goals")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "+ New Goal" })[0]);
    const dialog = screen.getByRole("dialog", { name: "New Savings Goal" });

    await user.type(within(dialog).getByLabelText("Goal Name"), "Japan Trip");
    await user.type(within(dialog).getByLabelText("Target Amount"), "3000");
    await user.type(
      within(dialog).getByLabelText("Notes (optional)"),
      "Autumn flights",
    );
    await user.click(within(dialog).getByRole("button", { name: "Create Goal" }));

    expect(await screen.findByText("Japan Trip")).toBeInTheDocument();
    expect(screen.getByText("1 active goal")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Progress for Japan Trip" }),
    ).toHaveAttribute("aria-valuenow", "0");
  });

  it("logs a deposit and a withdrawal and updates progress", async () => {
    const user = userEvent.setup();
    let currentGoal = makeGoal({
      currentSaved: 400,
      percentComplete: 40,
      contributions: [],
    });

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "CAD",
        });
      }
      if (url === "/api/savings-goals" && method === "GET") {
        return mockJsonResponse([currentGoal]);
      }
      if (url === "/api/savings-goals/g-1/contributions" && method === "POST") {
        const body = JSON.parse(String(init?.body)) as {
          amount: number;
          type: "deposit" | "withdrawal";
          contributedOn: string;
          notes: string | null;
        };
        const delta = body.type === "deposit" ? body.amount : -body.amount;
        const nextSaved = currentGoal.currentSaved + delta;
        currentGoal = {
          ...currentGoal,
          currentSaved: nextSaved,
          percentComplete: Math.max(
            0,
            Math.min(100, (nextSaved / currentGoal.targetAmount) * 100),
          ),
          contributions: [
            {
              id: `c-${currentGoal.contributions.length + 1}`,
              savingsGoalId: "g-1",
              recurringOccurrenceId: null,
              amount: body.amount,
              type: body.type,
              contributedOn: body.contributedOn,
              notes: body.notes,
              createdAt: "2026-12-20T12:00:00Z",
            },
            ...currentGoal.contributions,
          ],
        };
        return mockJsonResponse(currentGoal.contributions[0], 201);
      }
      return mockJsonResponse({ error: "Not found" }, 404);
    });

    renderSavingsPage();

    expect(await screen.findByText("Emergency Fund")).toBeInTheDocument();
    expect(screen.getByText("Monthly Auto Save")).toBeInTheDocument();

    // Log deposit of 700 (clamped to 100%)
    await user.click(screen.getByRole("button", { name: "+ Log Entry" }));
    let dialog = screen.getByRole("dialog", { name: "Log Entry" });
    await user.type(within(dialog).getByLabelText("Amount"), "700");
    await user.click(
      within(dialog).getByRole("button", { name: "Log Deposit" }),
    );

    const progress = await screen.findByRole("progressbar", {
      name: "Progress for Emergency Fund",
    });
    expect(progress).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText("Complete")).toBeInTheDocument();

    // Log withdrawal of 300 (drops to 80%)
    await user.click(screen.getByRole("button", { name: "+ Log Entry" }));
    dialog = screen.getByRole("dialog", { name: "Log Entry" });
    await user.click(within(dialog).getByRole("button", { name: "Withdrawal" }));
    await user.type(within(dialog).getByLabelText("Amount"), "300");
    await user.click(
      within(dialog).getByRole("button", { name: "Log Withdrawal" }),
    );

    expect(
      await screen.findByRole("progressbar", {
        name: "Progress for Emergency Fund",
      }),
    ).toHaveAttribute("aria-valuenow", "80");
  });

  it("edits a goal, toggles archived goals, expands history, deletes manual entries and goals", async () => {
    const user = userEvent.setup();
    let goalsState: SavingsGoal[] = [
      makeGoal(),
      makeGoal({
        id: "g-arch",
        name: "Old Laptop",
        targetAmount: 1500,
        currentSaved: 1500,
        percentComplete: 100,
        isArchived: true,
        linkedRecurringCount: 0,
        linkedRecurringNames: [],
        contributions: [],
      }),
    ];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "USD",
        });
      }
      if (url === "/api/savings-goals" && method === "GET") {
        return mockJsonResponse(goalsState);
      }
      if (url === "/api/savings-goals/g-1" && method === "PUT") {
        const body = JSON.parse(String(init?.body)) as {
          name: string;
          targetAmount: number;
          isArchived: boolean;
        };
        goalsState = goalsState.map((g) =>
          g.id === "g-1" ? { ...g, ...body } : g,
        );
        return mockJsonResponse(goalsState.find((g) => g.id === "g-1"));
      }
      if (
        url === "/api/savings-goals/g-1/contributions/c-manual" &&
        method === "DELETE"
      ) {
        goalsState = goalsState.map((g) =>
          g.id === "g-1"
            ? {
                ...g,
                currentSaved: 250,
                percentComplete: 25,
                contributions: g.contributions.filter(
                  (c) => c.id !== "c-manual",
                ),
              }
            : g,
        );
        return mockJsonResponse(null, 204);
      }
      if (url === "/api/savings-goals/g-1" && method === "DELETE") {
        goalsState = goalsState.filter((g) => g.id !== "g-1");
        return mockJsonResponse(null, 204);
      }
      return mockJsonResponse({ error: "Not found" }, 404);
    });

    renderSavingsPage();

    expect(await screen.findByText("Emergency Fund")).toBeInTheDocument();
    expect(screen.queryByText("Old Laptop")).not.toBeInTheDocument();

    // Toggle archived section
    await user.click(
      screen.getByRole("button", { name: "Show archived goals (1)" }),
    );
    expect(screen.getByText("Old Laptop")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Hide archived goals (1)" }),
    );
    expect(screen.queryByText("Old Laptop")).not.toBeInTheDocument();

    // Expand history: auto-logged has no delete button, manual has delete button
    await user.click(screen.getByRole("button", { name: "History (2)" }));
    expect(screen.getByText("Auto-logged")).toBeInTheDocument();
    expect(screen.getByText("Manual")).toBeInTheDocument();

    const manualDeleteBtn = screen.getByRole("button", {
      name: "Delete entry of $150 on Dec 1, 2026",
    });
    expect(
      screen.queryByRole("button", {
        name: "Delete entry of $250 on Dec 15, 2026",
      }),
    ).not.toBeInTheDocument();

    await user.click(manualDeleteBtn);
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText("Hide History (1)")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Progress for Emergency Fund" }),
    ).toHaveAttribute("aria-valuenow", "25");

    // Edit goal
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const editDialog = screen.getByRole("dialog", {
      name: "Edit Savings Goal",
    });
    const nameInput = within(editDialog).getByLabelText("Goal Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Core Reserve");
    await user.click(
      within(editDialog).getByRole("button", { name: "Save Changes" }),
    );
    expect(await screen.findByText("Core Reserve")).toBeInTheDocument();

    // Inline delete confirmation: cancel keeps it, confirm deletes it
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Core Reserve")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(await screen.findByText("No active goals")).toBeInTheDocument();
  });
});
