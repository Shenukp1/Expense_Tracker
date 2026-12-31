// The purpose of this file is to integration test MonthlyBudgetsSection end to end
// with an in-memory API covering rollover, blocked shrinks, moving transactions, and shrinking safely.

import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MonthlyBudgetsSection } from "./MonthlyBudgetsSection";
import {
  BudgetTransaction,
  MonthlyBudgetTracker,
  formatMonthKey,
  toMonthKey,
} from "../types/monthlyBudgets";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const selectOptionByLabel = async (
  user: ReturnType<typeof userEvent.setup>,
  triggerLabel: string,
  optionLabel: string,
): Promise<void> => {
  await user.click(screen.getByLabelText(triggerLabel));
  const listbox: HTMLElement = screen.getByRole("listbox");
  await user.click(within(listbox).getByRole("option", { name: optionLabel }));
};

const createInMemoryBudgetFetch = () => {
  let trackers: MonthlyBudgetTracker[] = [];
  let nextTrackerNum = 1;
  let nextAllocNum = 1;
  let nextTxNum = 1;

  const recompute = (): MonthlyBudgetTracker[] => {
    const allMonths = trackers
      .flatMap((t) => t.months.map((m) => ({ tracker: t, month: m })))
      .sort((a, b) => a.month.monthKey.localeCompare(b.month.monthKey));

    let prevEnding: number | null = null;
    let prevTrackerId: string | null = null;
    const computedMonths = new Map<
      string,
      MonthlyBudgetTracker["months"][number]
    >();

    for (const { tracker, month } of allMonths) {
      const rolloverIn: number =
        prevEnding === null
          ? 0
          : prevTrackerId === tracker.id
            ? prevEnding
            : (tracker.carryOverFromPrevious ?? true)
              ? prevEnding
              : 0;
      const totalExpenses = month.transactions
        .filter((tx) => tx.type === "expense")
        .reduce((s, tx) => s + tx.amount, 0);
      const totalDeposits = month.transactions
        .filter((tx) => tx.type === "deposit")
        .reduce((s, tx) => s + tx.amount, 0);
      const effectiveBudget = month.budget + rolloverIn;
      const endingBalance = effectiveBudget - totalExpenses + totalDeposits;

      computedMonths.set(month.id!, {
        ...month,
        rolloverIn,
        effectiveBudget,
        totalExpenses,
        totalDeposits,
        endingBalance,
      });

      prevEnding = endingBalance;
      prevTrackerId = tracker.id;
    }

    return trackers.map((t) => ({
      ...t,
      months: t.months.map((m) => computedMonths.get(m.id!)!),
    }));
  };

  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;

    if (url === "/api/trackers" && method === "GET") {
      return Promise.resolve(jsonResponse(recompute()));
    }

    if (url === "/api/trackers" && method === "POST") {
      const trackerId = `t-${nextTrackerNum++}`;
      const months = body.months.map(
        (m: { monthKey: string; budget: number }) => {
          const [y, mm] = m.monthKey.split("-").map(Number);
          return {
            id: `a-${nextAllocNum++}`,
            trackerId,
            monthKey: m.monthKey,
            year: y,
            month: mm - 1,
            budget: m.budget,
            transactions: [] as BudgetTransaction[],
          };
        },
      );
      const created: MonthlyBudgetTracker = {
        id: trackerId,
        startMonthKey: body.startMonthKey,
        endMonthKey: body.endMonthKey,
        carryOverFromPrevious: body.carryOverFromPrevious ?? true,
        months,
      };
      trackers.push(created);
      return Promise.resolve(
        jsonResponse(
          recompute().find((t) => t.id === trackerId),
          201,
        ),
      );
    }

    if (url.startsWith("/api/trackers/") && method === "PUT") {
      const id = url.replace("/api/trackers/", "");
      const existing = trackers.find((t) => t.id === id);
      if (!existing) {
        return Promise.resolve(jsonResponse({ error: "Not found" }, 404));
      }
      const existingByKey = new Map(existing.months.map((m) => [m.monthKey, m]));
      const nextMonths = body.months.map(
        (m: { monthKey: string; budget: number }) => {
          const prev = existingByKey.get(m.monthKey);
          if (prev) return { ...prev, budget: m.budget };
          const [y, mm] = m.monthKey.split("-").map(Number);
          return {
            id: `a-${nextAllocNum++}`,
            trackerId: id,
            monthKey: m.monthKey,
            year: y,
            month: mm - 1,
            budget: m.budget,
            transactions: [],
          };
        },
      );
      trackers = trackers.map((t) =>
        t.id === id
          ? {
              ...t,
              startMonthKey: body.startMonthKey,
              endMonthKey: body.endMonthKey,
              carryOverFromPrevious: body.carryOverFromPrevious ?? true,
              months: nextMonths,
            }
          : t,
      );
      return Promise.resolve(
        jsonResponse(recompute().find((t) => t.id === id)),
      );
    }

    if (url.startsWith("/api/trackers/") && method === "DELETE") {
      const id = url.replace("/api/trackers/", "");
      trackers = trackers.filter((t) => t.id !== id);
      return Promise.resolve(new Response(null, { status: 204 }));
    }

    if (url === "/api/transactions" && method === "POST") {
      const newTx: BudgetTransaction = {
        id: `tx-${nextTxNum++}`,
        monthAllocationId: body.monthAllocationId,
        monthKey: body.monthKey,
        categoryId: body.categoryId ?? null,
        categoryName: null,
        name: body.name,
        amount: body.amount,
        type: body.type,
        occurredOn: body.occurredOn,
        notes: body.notes ?? null,
      };
      trackers = trackers.map((t) => ({
        ...t,
        months: t.months.map((m) =>
          m.id === body.monthAllocationId || m.monthKey === body.monthKey
            ? {
                ...m,
                transactions: [
                  ...m.transactions,
                  { ...newTx, monthAllocationId: m.id, monthKey: m.monthKey },
                ],
              }
            : m,
        ),
      }));
      return Promise.resolve(jsonResponse(newTx, 201));
    }

    if (url.startsWith("/api/transactions/") && method === "PUT") {
      const txId = url.replace("/api/transactions/", "");
      const updatedTx: BudgetTransaction = {
        id: txId,
        monthAllocationId: body.monthAllocationId,
        monthKey: body.monthKey,
        categoryId: body.categoryId ?? null,
        categoryName: null,
        name: body.name,
        amount: body.amount,
        type: body.type,
        occurredOn: body.occurredOn,
        notes: body.notes ?? null,
      };
      trackers = trackers.map((t) => ({
        ...t,
        months: t.months.map((m) => {
          const without = m.transactions.filter((tx) => tx.id !== txId);
          if (m.id === body.monthAllocationId || m.monthKey === body.monthKey) {
            return {
              ...m,
              transactions: [
                ...without,
                { ...updatedTx, monthAllocationId: m.id, monthKey: m.monthKey },
              ],
            };
          }
          return { ...m, transactions: without };
        }),
      }));
      return Promise.resolve(jsonResponse(updatedTx));
    }

    if (url.startsWith("/api/transactions/") && method === "DELETE") {
      const txId = url.replace("/api/transactions/", "");
      trackers = trackers.map((t) => ({
        ...t,
        months: t.months.map((m) => ({
          ...m,
          transactions: m.transactions.filter((tx) => tx.id !== txId),
        })),
      }));
      return Promise.resolve(new Response(null, { status: 204 }));
    }

    throw new Error(`Unexpected request: ${method} ${url}`);
  });
};

const ControlledSection = () => {
  const [trackers, setTrackers] = useState<MonthlyBudgetTracker[]>([]);
  return (
    <MonthlyBudgetsSection trackers={trackers} onTrackersChange={setTrackers} />
  );
};

describe("MonthlyBudgetsSection integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("supports creating a tracker, adding transactions with rollover, blocking shrink with transactions, moving a transaction, and shrinking safely", async () => {
    createInMemoryBudgetFetch();
    const user = userEvent.setup();
    const startYear = new Date().getUTCFullYear();
    const endYear = startYear + 1;

    const decKey = toMonthKey(startYear, 11);
    const janKey = toMonthKey(endYear, 0);
    const febKey = toMonthKey(endYear, 1);

    const decLabel = formatMonthKey(decKey);
    const janLabel = formatMonthKey(janKey);
    const febLabel = formatMonthKey(febKey);

    render(<ControlledSection />);

    expect(
      screen.getByText(
        "No monthly budget trackers yet. Create one to plan your spending horizon across one or more months.",
      ),
    ).toBeInTheDocument();

    // 1. Create a 3-month tracker (Dec startYear -> Feb endYear)
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await selectOptionByLabel(user, "Start Month", "Dec");
    await selectOptionByLabel(user, "Start Month year", String(startYear));
    await selectOptionByLabel(user, "End Month", "Feb");
    await selectOptionByLabel(user, "End Month year", String(endYear));

    await user.type(screen.getByLabelText(`Budget for ${decLabel}`), "1000");
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "1200");
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "800");

    await user.click(screen.getByRole("button", { name: "Create" }));

    const trackerCard = await screen.findByRole("article");
    expect(
      within(trackerCard).getByText(`${decLabel} – ${febLabel}`),
    ).toBeInTheDocument();
    expect(within(trackerCard).getByText("3 months")).toBeInTheDocument();
    expect(within(trackerCard).getByText("$3,000")).toBeInTheDocument();
    expect(within(trackerCard).getByText("$3,000 left")).toBeInTheDocument();

    // 2. Tap tracker card to open Monthly Transactions and add an expense to Feb
    await user.click(trackerCard);
    await user.click(
      screen.getByRole("button", { name: `Add transactions for ${febLabel}` }),
    );

    await user.type(screen.getByLabelText("Transaction Name"), "Winter Coat");
    await user.type(screen.getByLabelText("Amount ($)"), "200");
    await user.click(screen.getByRole("button", { name: "Expense" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    // Feb inherits Dec (1000) + Jan (1200) = +2200 rollover -> effective 3000 -> 2800 / 3000 = 93% remaining
    expect(await screen.findByText("Winter Coat")).toBeInTheDocument();
    expect(screen.getByText("-$200")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: `${febLabel} budget remaining` }),
    ).toHaveAttribute("aria-valuenow", "93");
    expect(
      screen.getByRole("button", { name: /Hide transactions \(1\)/ }),
    ).toBeInTheDocument();

    // Close transactions modal and verify summary card reflects remaining budget
    await user.click(screen.getByRole("button", { name: "Close modal" }));
    const updatedCardAfterTx = screen.getByRole("article");
    expect(within(updatedCardAfterTx).getByText("$200")).toBeInTheDocument();
    expect(
      within(updatedCardAfterTx).getByText("$2,800 left"),
    ).toBeInTheDocument();
    expect(
      within(updatedCardAfterTx).getByRole("progressbar", {
        name: "Overall budget remaining",
      }),
    ).toHaveAttribute("aria-valuenow", "93");

    // 3. Open Edit modal and try shrinking range over Feb (which has a transaction)
    await user.click(
      within(updatedCardAfterTx).getByRole("button", { name: "Edit" }),
    );
    await selectOptionByLabel(user, "End Month", "Jan");
    expect(
      screen.getByText(
        `Cannot remove ${febLabel} because it has existing transactions. Move or delete those transactions first.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // 4. Move Winter Coat from Feb to Jan
    await user.click(screen.getByRole("article"));
    await user.click(screen.getByRole("button", { name: "Edit Winter Coat" }));
    await selectOptionByLabel(user, "Month", janLabel);
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Jan effective = 1200 + 1000 rollover = 2200 -> 2000 / 2200 = 91% remaining; Feb is back to 100%
    expect(
      await screen.findByRole("progressbar", {
        name: `${janLabel} budget remaining`,
      }),
    ).toHaveAttribute("aria-valuenow", "91");
    expect(
      screen.getByRole("progressbar", { name: `${febLabel} budget remaining` }),
    ).toHaveAttribute("aria-valuenow", "100");

    await user.click(screen.getByRole("button", { name: "Close modal" }));

    // 5. Shrink range (Dec -> Jan) now succeeds
    await user.click(
      within(screen.getByRole("article")).getByRole("button", { name: "Edit" }),
    );
    await selectOptionByLabel(user, "End Month", "Jan");
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    const finalCard = await screen.findByRole("article");
    expect(
      within(finalCard).getByText(`${decLabel} – ${janLabel}`),
    ).toBeInTheDocument();
    expect(within(finalCard).getByText("2 months")).toBeInTheDocument();
    expect(within(finalCard).getByText("$2,200")).toBeInTheDocument();
    expect(within(finalCard).getByText("$200")).toBeInTheDocument();
    expect(within(finalCard).getByText("$2,000 left")).toBeInTheDocument();
    // Tap tracker card again to confirm moved transaction is preserved
    await user.click(finalCard);
    expect(screen.getByText("Winter Coat")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: `${janLabel} budget remaining` }),
    ).toHaveAttribute("aria-valuenow", "91");
  }, 15000);

  it("prevents creating or editing trackers with overlapping months", async () => {
    createInMemoryBudgetFetch();
    const user = userEvent.setup();
    const year = new Date().getUTCFullYear();
    const janLabel = formatMonthKey(toMonthKey(year, 0));
    const febLabel = formatMonthKey(toMonthKey(year, 1));
    const marLabel = formatMonthKey(toMonthKey(year, 2));

    render(<MonthlyBudgetsSection />);

    // Create first tracker: Jan - Feb
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await selectOptionByLabel(user, "Start Month", "Jan");
    await selectOptionByLabel(user, "End Month", "Feb");
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "1000");
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "1000");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await screen.findByRole("article");

    // Try creating an overlapping tracker: Feb - Mar
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await selectOptionByLabel(user, "Start Month", "Feb");
    await selectOptionByLabel(user, "End Month", "Mar");
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Cannot overlap existing budget months: ${febLabel} already exists in another tracker.`,
    );
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();

    // Fix range to non-overlapping Mar and create successfully
    await selectOptionByLabel(user, "Start Month", "Mar");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(screen.getByLabelText(`Budget for ${marLabel}`), "900");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getAllByRole("article")).toHaveLength(2);
    });
    const cards = screen.getAllByRole("article");

    // Edit second tracker (Mar) and try expanding back into Feb
    await user.click(within(cards[1]).getByRole("button", { name: "Edit" }));
    await selectOptionByLabel(user, "Start Month", "Feb");
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Cannot overlap existing budget months: ${febLabel} already exists in another tracker.`,
    );
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
  }, 15000);

  it("orders budget tracker cards chronologically regardless of creation or edit order", async () => {
    createInMemoryBudgetFetch();
    const user = userEvent.setup();
    const year = new Date().getUTCFullYear();
    const janLabel = formatMonthKey(toMonthKey(year, 0));
    const febLabel = formatMonthKey(toMonthKey(year, 1));
    const marLabel = formatMonthKey(toMonthKey(year, 2));

    render(<MonthlyBudgetsSection />);

    // Create Feb first
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await selectOptionByLabel(user, "Start Month", "Feb");
    await selectOptionByLabel(user, "End Month", "Feb");
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "1000");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await screen.findByRole("article");

    // Create Jan second -> cards must still appear as [Jan, Feb]
    await user.click(
      screen.getByRole("button", { name: "+ Add Budget Tracker" }),
    );
    await selectOptionByLabel(user, "Start Month", "Jan");
    await selectOptionByLabel(user, "End Month", "Jan");
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "800");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getAllByRole("article")).toHaveLength(2);
    });
    const cardsAfterCreate = screen.getAllByRole("article");
    expect(within(cardsAfterCreate[0]).getByText(janLabel)).toBeInTheDocument();
    expect(within(cardsAfterCreate[1]).getByText(febLabel)).toBeInTheDocument();

    // Edit Jan to Mar -> cards must re-order to [Feb, Mar]
    await user.click(
      within(cardsAfterCreate[0]).getByRole("button", { name: "Edit" }),
    );
    await selectOptionByLabel(user, "Start Month", "Mar");
    await selectOptionByLabel(user, "End Month", "Mar");
    await user.type(screen.getByLabelText(`Budget for ${marLabel}`), "1200");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      const cardsAfterEdit = screen.getAllByRole("article");
      expect(cardsAfterEdit).toHaveLength(2);
      expect(
        within(cardsAfterEdit[0]).getByText(febLabel),
      ).toBeInTheDocument();
      expect(
        within(cardsAfterEdit[1]).getByText(marLabel),
      ).toBeInTheDocument();
    });
  }, 15000);
});
