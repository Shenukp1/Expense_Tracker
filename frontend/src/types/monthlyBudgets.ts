export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type TransactionType = "expense" | "deposit";

export interface BudgetTransaction {
  id: string;
  name: string;
  amount: number;
  type: TransactionType;
}

export interface MonthAllocation {
  monthKey: string; // "YYYY-MM", e.g. "2026-12"
  year: number;
  month: number; // 0 = Jan, 11 = Dec
  budget: number;
  transactions: BudgetTransaction[];
}

export interface MonthlyBudgetTracker {
  id: string;
  startMonthKey: string;
  endMonthKey: string;
  months: MonthAllocation[];
}

// Turns (2026, 11) -> "2026-12"
export const toMonthKey = (year: number, month: number): string =>
  `${year}-${String(month + 1).padStart(2, "0")}`;

// Turns "2026-12" -> "Dec 2026"
export const formatMonthKey = (monthKey: string): string => {
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

// Generates all months from startKey to endKey (inclusive).
// Preserves existing months (budget + transactions) when editing later.
export const buildMonthRange = (
  startKey: string,
  endKey: string,
  existingMonths: MonthAllocation[] = [],
): MonthAllocation[] => {
  if (!startKey || !endKey || startKey > endKey) return [];

  const existingMap = new Map(existingMonths.map((m) => [m.monthKey, m]));
  const [startYear, startMonth] = startKey.split("-").map(Number);
  const [endYear, endMonth] = endKey.split("-").map(Number);

  const months: MonthAllocation[] = [];
  let y = startYear;
  let m = startMonth - 1; // convert 1-12 back to 0-11

  while (y < endYear || (y === endYear && m <= endMonth - 1)) {
    const key = toMonthKey(y, m);
    months.push(
      existingMap.get(key) ?? {
        monthKey: key,
        year: y,
        month: m,
        budget: 0,
        transactions: [],
      },
    );

    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }

  return months;
};

// Returns any months that would be dropped by shrinking the range
// and still contain transactions (used by the Editor Modal in Step 4).
export const getRemovedMonthsWithTransactions = (
  newStartKey: string,
  newEndKey: string,
  existingMonths: MonthAllocation[],
): MonthAllocation[] => {
  return existingMonths.filter(
    (m) =>
      (m.monthKey < newStartKey || m.monthKey > newEndKey) &&
      m.transactions.length > 0,
  );
};
