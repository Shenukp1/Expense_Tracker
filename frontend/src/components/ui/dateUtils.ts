// The purpose of this file is to provide pure local-calendar date parsing,
// formatting, shifting, and 42-cell grid helpers without UTC timezone drift.

export interface ParsedDate {
  year: number;
  monthIndex: number;
  day: number;
}

export interface CalendarCell {
  isoDate: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const SHORT_MONTH_NAMES: readonly string[] = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// Build local dates at noon so DST transitions at midnight never shift the day.
function makeLocalNoonDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, monthIndex, day);
  return date;
}

function formatDateInstance(date: Date): string {
  const year: string = String(date.getFullYear()).padStart(4, "0");
  const month: string = String(date.getMonth() + 1).padStart(2, "0");
  const day: string = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseIsoDate(isoDate: string): ParsedDate | null {
  const match: RegExpExecArray | null = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) {
    return null;
  }

  const year: number = Number(match[1]);
  const month: number = Number(match[2]);
  const day: number = Number(match[3]);
  const monthIndex: number = month - 1;

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const candidate: Date = makeLocalNoonDate(year, monthIndex, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== monthIndex ||
    candidate.getDate() !== day
  ) {
    return null;
  }

  return { year, monthIndex, day };
}

export function formatIsoDate(year: number, monthIndex: number, day: number): string {
  return formatDateInstance(makeLocalNoonDate(year, monthIndex, day));
}

export function formatReadableDate(isoDate: string): string {
  const parsed: ParsedDate | null = parseIsoDate(isoDate);
  if (!parsed) {
    return isoDate;
  }

  const monthLabel: string = SHORT_MONTH_NAMES[parsed.monthIndex];
  return `${monthLabel} ${parsed.day}, ${parsed.year}`;
}

export function buildCalendarGrid(
  year: number,
  monthIndex: number,
  todayIso: string,
): CalendarCell[] {
  const firstOfMonth: Date = makeLocalNoonDate(year, monthIndex, 1);
  const currentYear: number = firstOfMonth.getFullYear();
  const currentMonthIndex: number = firstOfMonth.getMonth();
  const leadingDays: number = firstOfMonth.getDay();

  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index += 1) {
    const cellDate: Date = makeLocalNoonDate(
      currentYear,
      currentMonthIndex,
      1 - leadingDays + index,
    );
    const isoDate: string = formatDateInstance(cellDate);
    cells.push({
      isoDate,
      dayOfMonth: cellDate.getDate(),
      inCurrentMonth:
        cellDate.getFullYear() === currentYear &&
        cellDate.getMonth() === currentMonthIndex,
      isToday: isoDate === todayIso,
    });
  }

  return cells;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parsed: ParsedDate | null = parseIsoDate(isoDate);
  if (!parsed) {
    return isoDate;
  }

  return formatIsoDate(parsed.year, parsed.monthIndex, parsed.day + deltaDays);
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  deltaMonths: number,
): { year: number; monthIndex: number } {
  const totalMonths: number = year * 12 + monthIndex + deltaMonths;
  const nextYear: number = Math.floor(totalMonths / 12);
  const nextMonthIndex: number = ((totalMonths % 12) + 12) % 12;
  return { year: nextYear, monthIndex: nextMonthIndex };
}
