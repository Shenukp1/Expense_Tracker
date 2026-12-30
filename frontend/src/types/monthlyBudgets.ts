// The purpose of this file is to define budget tracker types and pure
// date-range helpers shared across modals, cards, and API calls.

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
  monthAllocationId?: string;
  monthKey?: string;
  categoryId?: string | null;
  categoryName?: string | null;
  name: string;
  amount: number;
  type: TransactionType;
  occurredOn?: string; // "YYYY-MM-DD"
  notes?: string | null;
}

export interface MonthAllocation {
  id?: string;
  trackerId?: string;
  monthKey: string; // "YYYY-MM", e.g. "2026-12"
  year: number;
  month: number; // 0 = Jan, 11 = Dec
  budget: number;
  rolloverIn?: number;
  effectiveBudget?: number;
  totalExpenses?: number;
  totalDeposits?: number;
  endingBalance?: number;
  transactions: BudgetTransaction[];
}

export interface MonthlyBudgetTracker {
  id: string;
  startMonthKey: string;
  endMonthKey: string;
  carryOverFromPrevious?: boolean;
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

// Uses UTC date parts so defaults stay consistent with server month boundaries.
// Generates a sensible default YYYY-MM-DD date inside the given monthKey.
export const getDefaultDateForMonth = (monthKey: string): string => {
  const now = new Date();
  const currentMonthKey = toMonthKey(now.getUTCFullYear(), now.getUTCMonth());
  if (monthKey === currentMonthKey) {
    const day = String(now.getUTCDate()).padStart(2, "0");
    return `${monthKey}-${day}`;
  }
  return `${monthKey}-01`;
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
// and still contain transactions (used by the Editor Modal).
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

// Returns month keys in the candidate range that already exist in another tracker.
export const getOverlappingMonthKeys = (
  startKey: string,
  endKey: string,
  existingTrackers: MonthlyBudgetTracker[],
  excludeTrackerId?: string,
): string[] => {
  if (!startKey || !endKey || startKey > endKey) return [];

  const existingKeys = new Set<string>();
  for (const tracker of existingTrackers) {
    if (tracker.id === excludeTrackerId) continue;
    for (const month of tracker.months) {
      existingKeys.add(month.monthKey);
    }
  }

  return buildMonthRange(startKey, endKey)
    .map((m) => m.monthKey)
    .filter((key) => existingKeys.has(key));
};

export const formatOverlapError = (
  overlappingMonthKeys: string[],
): string | null => {
  if (overlappingMonthKeys.length === 0) return null;

  const labels = overlappingMonthKeys.map(formatMonthKey).join(", ");
  return overlappingMonthKeys.length === 1
    ? `Cannot overlap existing budget months: ${labels} already exists in another tracker.`
    : `Cannot overlap existing budget months: ${labels} already exist in another tracker.`;
};

// Orders trackers chronologically by start month (then end month) without mutating the input array.
export const sortTrackersChronologically = (
  trackers: MonthlyBudgetTracker[],
): MonthlyBudgetTracker[] =>
  [...trackers].sort(
    (a, b) =>
      a.startMonthKey.localeCompare(b.startMonthKey) ||
      a.endMonthKey.localeCompare(b.endMonthKey),
  );
