// The purpose of this file is to test StartPage tab switching, quick-add states,
// live budget summaries, cross-tracker rollover, and search panel updates.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import StartPage from "./StartPage";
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

const mockStartPageFetch = () => {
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
    const computed = new Map<string, MonthlyBudgetTracker["months"][number]>();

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
        .filter((x) => x.type === "expense")
        .reduce((s, x) => s + x.amount, 0);
      const totalDeposits = month.transactions
        .filter((x) => x.type === "deposit")
        .reduce((s, x) => s + x.amount, 0);
      const effectiveBudget = month.budget + rolloverIn;
      const endingBalance = effectiveBudget - totalExpenses + totalDeposits;

      computed.set(month.id!, {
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
      months: t.months.map((m) => computed.get(m.id!)!),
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
      const id = `t-${nextTrackerNum++}`;
      const months = body.months.map(
        (m: { monthKey: string; budget: number }) => {
          const [y, mm] = m.monthKey.split("-").map(Number);
          return {
            id: `a-${nextAllocNum++}`,
            trackerId: id,
            monthKey: m.monthKey,
            year: y,
            month: mm - 1,
            budget: m.budget,
            transactions: [] as BudgetTransaction[],
          };
        },
      );
      const created: MonthlyBudgetTracker = {
        id,
        startMonthKey: body.startMonthKey,
        endMonthKey: body.endMonthKey,
        carryOverFromPrevious: body.carryOverFromPrevious ?? true,
        months,
      };
      trackers.push(created);
      return Promise.resolve(
        jsonResponse(
          recompute().find((t) => t.id === id),
          201,
        ),
      );
    }

    if (url === "/api/transactions" && method === "POST") {
      const tx: BudgetTransaction = {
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
                  { ...tx, monthAllocationId: m.id, monthKey: m.monthKey },
                ],
              }
            : m,
        ),
      }));
      return Promise.resolve(jsonResponse(tx, 201));
    }

    if (url.startsWith("/api/transactions") && method === "GET") {
      const allTxs = trackers.flatMap((t) =>
        t.months.flatMap((m) => m.transactions),
      );
      return Promise.resolve(jsonResponse(allTxs));
    }

    throw new Error(`Unexpected fetch: ${method} ${url}`);
  });
};

describe("StartPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders editorial header, switches to Recurring coming-soon tab and back", async () => {
    const user = userEvent.setup();
    render(<StartPage />);

    expect(screen.getByText("budget tracker")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Monthly Budgets." }),
    ).toBeInTheDocument();
    expect(screen.getByText("No active trackers yet")).toBeInTheDocument();

    const budgetsTab = screen.getByRole("button", { name: "Budgets" });
    const recurringTab = screen.getByRole("button", { name: "Recurring" });
    expect(budgetsTab).toHaveAttribute("aria-current", "page");
    expect(recurringTab).not.toHaveAttribute("aria-current");

    await user.click(recurringTab);
    expect(
      screen.getByRole("heading", { level: 1, name: "Recurring." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Fixed commitments across your monthly horizon"),
    ).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Recurring Commitments" }),
    ).toBeInTheDocument();
    expect(recurringTab).toHaveAttribute("aria-current", "page");

    await user.click(budgetsTab);
    expect(
      screen.getByRole("heading", { level: 1, name: "Monthly Budgets." }),
    ).toBeInTheDocument();
    expect(budgetsTab).toHaveAttribute("aria-current", "page");
  });

  it("shows muted quick-add pill states when empty and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<StartPage />);

    const trigger = screen.getByRole("button", { name: "Open quick add menu" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(
      screen.getByRole("button", { name: "Close quick add menu" }),
    ).toHaveAttribute("aria-expanded", "true");

    expect(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    ).toBeEnabled();

    const addTxPill = screen.getByRole("button", { name: /Add Transaction/i });
    expect(addTxPill).toBeDisabled();
    expect(within(addTxPill).getByText("Create a budget first")).toBeVisible();

    const addRecurringPill = screen.getByRole("button", {
      name: /Add Recurring Payment/i,
    });
    expect(addRecurringPill).toBeDisabled();
    expect(within(addRecurringPill).getByText("Soon")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("button", { name: "Open quick add menu" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Add Monthly Budget" }),
    ).not.toBeInTheDocument();
  });

  it("updates live summary on budget creation, quick-adds a transaction, and shows search panel", async () => {
    mockStartPageFetch();
    const user = userEvent.setup();
    const year = new Date().getUTCFullYear() + 1;

    const janKey = toMonthKey(year, 0);
    const febKey = toMonthKey(year, 1);
    const marKey = toMonthKey(year, 2);

    const janLabel = formatMonthKey(janKey);
    const febLabel = formatMonthKey(febKey);
    const marLabel = formatMonthKey(marKey);

    render(<StartPage />);

    // Create first tracker (Jan year: $2,000) via the '+' pill menu
    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "0");
    await user.selectOptions(
      screen.getByLabelText("Start Month year"),
      String(year),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "0");
    await user.selectOptions(
      screen.getByLabelText("End Month year"),
      String(year),
    );
    await user.type(screen.getByLabelText(`Budget for ${janLabel}`), "2000");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      await screen.findByText("1 active tracker · $2,000 budgeted"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Search transactions" }),
    ).toBeInTheDocument();

    // Create second tracker (Feb–Mar year: $1,500 + $1,700 = $3,200)
    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Monthly Budget" }),
    );
    await user.selectOptions(screen.getByLabelText("Start Month"), "1");
    await user.selectOptions(
      screen.getByLabelText("Start Month year"),
      String(year),
    );
    await user.selectOptions(screen.getByLabelText("End Month"), "2");
    await user.selectOptions(
      screen.getByLabelText("End Month year"),
      String(year),
    );
    await user.type(screen.getByLabelText(`Budget for ${febLabel}`), "1500");
    await user.type(screen.getByLabelText(`Budget for ${marLabel}`), "1700");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      await screen.findByText("2 active trackers · $5,200 budgeted"),
    ).toBeInTheDocument();

    // Quick-add a transaction targeting the second tracker's second month
    await user.click(
      screen.getByRole("button", { name: "Open quick add menu" }),
    );
    const addTxPill = screen.getByRole("button", { name: "Add Transaction" });
    expect(addTxPill).toBeEnabled();
    await user.click(addTxPill);

    const trackerSelect = screen.getByLabelText("Budget Tracker");
    await user.selectOptions(
      trackerSelect,
      within(trackerSelect).getByRole("option", {
        name: `${febLabel} – ${marLabel}`,
      }),
    );
    await user.selectOptions(screen.getByLabelText("Month"), marKey);
    await user.type(screen.getByLabelText("Transaction Name"), "Train Ticket");
    await user.type(screen.getByLabelText("Amount ($)"), "500");
    await user.click(screen.getByRole("button", { name: "Expense" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    // Second tracker inherits Jan's $2,000 rollover -> effective = $3,200 + $2,000 = $5,200
    // After $500 expense in Mar: $4,700 left
    const [firstCard, secondCard] = await screen.findAllByRole("article");
    expect(within(firstCard).getByText("$0")).toBeInTheDocument();
    expect(within(firstCard).getByText("$2,000 left")).toBeInTheDocument();
    expect(within(secondCard).getByText("+$2,000 rollover")).toBeInTheDocument();
    expect(within(secondCard).getByText("$5,200")).toBeInTheDocument();
    expect(within(secondCard).getByText("$500")).toBeInTheDocument();
    expect(within(secondCard).getByText("$4,700 left")).toBeInTheDocument();
    expect(
      await within(
        screen.getByRole("region", { name: "Search transactions" }),
      ).findByText("Train Ticket"),
    ).toBeInTheDocument();
  }, 15000);

  it("opens CSV modal from Budgets header and refreshes trackers on import", async () => {
    const user = userEvent.setup();
    const onRefreshTrackers = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/csv/preview") {
        return jsonResponse({
          headers: ["Date", "Name", "Amount", "Type", "Category", "Notes"],
          isAppFormat: true,
          mapping: {
            dateColumn: "Date",
            nameColumn: "Name",
            amountColumn: "Amount",
            typeColumn: "Type",
            categoryColumn: "Category",
            notesColumn: "Notes",
            invertAmounts: false,
          },
          readyRows: [
            {
              rowNumber: 2,
              date: "2026-12-03",
              name: "Imported Coffee",
              amount: 5.5,
              type: "expense",
              categoryName: "Dining",
              notes: null,
            },
          ],
          skippedRows: [],
          errorRows: [],
        });
      }
      if (url === "/api/csv/import") {
        return jsonResponse({ importedCount: 1, skippedCount: 0 });
      }
      return jsonResponse([]);
    });

    render(
      <StartPage
        embedded
        trackers={[]}
        onRefreshTrackers={onRefreshTrackers}
        currencyCode="CAD"
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Import / Export CSV" }),
    );
    expect(
      screen.getByRole("dialog", { name: "CSV Import & Export" }),
    ).toBeInTheDocument();

    const file = new File(
      ["Date,Name,Amount,Type,Category,Notes\n2026-12-03,Imported Coffee,5.50,expense,Dining,"],
      "export.csv",
      { type: "text/csv" },
    );
    await user.upload(screen.getByLabelText("Choose CSV file"), file);
    await user.click(
      await screen.findByRole("button", { name: "Import 1 Transaction" }),
    );

    expect(
      await screen.findByText("Imported 1 transaction."),
    ).toBeInTheDocument();
    expect(onRefreshTrackers).toHaveBeenCalledTimes(1);
  });
});
