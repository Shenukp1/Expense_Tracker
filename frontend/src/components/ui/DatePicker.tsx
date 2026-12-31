// The purpose of this file is to render a Warm Obsidian date picker with a
// desktop floating calendar popover and a mobile bottom sheet.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  ReactElement,
} from "react";
import { createPortal } from "react-dom";
import { getCurrentLocalDate, MONTH_NAMES } from "../../types/monthlyBudgets";
import {
  buildCalendarGrid,
  formatIsoDate,
  formatReadableDate,
  parseIsoDate,
  shiftIsoDate,
  shiftMonth,
} from "./dateUtils";
import type { CalendarCell, ParsedDate } from "./dateUtils";
import {
  computePopoverPosition,
  useEscapeCapture,
  useIsMobileSheet,
} from "./dropdownUtils";
import type { PopoverCoordinates } from "./dropdownUtils";

export interface DatePickerProps {
  id?: string;
  ariaLabel?: string;
  sheetTitle?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  className?: string;
}

const WEEKDAY_LABELS: readonly string[] = [
  "Su",
  "Mo",
  "Tu",
  "We",
  "Th",
  "Fr",
  "Sa",
];

const POPOVER_WIDTH_PX = 296;
const POPOVER_GAP_PX = 6;
const VIEWPORT_GUTTER_PX = 12;
const CALENDAR_ESTIMATED_HEIGHT_PX = 356;
const OVERLAY_SHADOW_CLASS =
  "shadow-[0_20px_48px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(243,239,234,0.05)]";

function shiftIsoDateByMonths(isoDate: string, deltaMonths: number): string {
  const parsed: ParsedDate | null = parseIsoDate(isoDate);
  if (!parsed) {
    return isoDate;
  }

  const target: { year: number; monthIndex: number } = shiftMonth(
    parsed.year,
    parsed.monthIndex,
    deltaMonths,
  );
  // Set local noon and day 0 of the following month to clamp dates like Jan 31 -> Feb 28.
  const endOfTargetMonth = new Date(0);
  endOfTargetMonth.setHours(12, 0, 0, 0);
  endOfTargetMonth.setFullYear(target.year, target.monthIndex + 1, 0);
  const clampedDay: number = Math.min(parsed.day, endOfTargetMonth.getDate());
  return formatIsoDate(target.year, target.monthIndex, clampedDay);
}

function resolvePopoverStyle(triggerRect: DOMRect): CSSProperties {
  const viewportWidth: number =
    typeof window === "undefined" ? 1024 : window.innerWidth;
  const viewportHeight: number =
    typeof window === "undefined" ? 768 : window.innerHeight;
  const coords: PopoverCoordinates = computePopoverPosition(
    triggerRect,
    CALENDAR_ESTIMATED_HEIGHT_PX,
    viewportWidth,
    viewportHeight,
  );

  // Clamp left against the fixed 18.5rem calendar width so narrow triggers near the right edge stay visible.
  const maxLeft: number = Math.max(
    VIEWPORT_GUTTER_PX,
    viewportWidth - VIEWPORT_GUTTER_PX - POPOVER_WIDTH_PX,
  );
  const left: number = Math.min(
    Math.max(VIEWPORT_GUTTER_PX, coords.left),
    maxLeft,
  );

  if (coords.placement === "top") {
    const bottomOffset: number = Math.max(
      VIEWPORT_GUTTER_PX,
      viewportHeight - triggerRect.top + POPOVER_GAP_PX,
    );
    const availableAbove: number = Math.max(
      0,
      triggerRect.top - POPOVER_GAP_PX - VIEWPORT_GUTTER_PX,
    );
    return {
      position: "fixed",
      bottom: bottomOffset,
      left,
      maxHeight: availableAbove,
    };
  }

  const availableBelow: number = Math.max(
    0,
    viewportHeight - triggerRect.bottom - POPOVER_GAP_PX - VIEWPORT_GUTTER_PX,
  );
  return {
    position: "fixed",
    top: Math.max(VIEWPORT_GUTTER_PX, coords.top),
    left,
    maxHeight: availableBelow,
  };
}

function getDayCellClasses(
  cell: CalendarCell,
  isSelected: boolean,
): string {
  const baseClasses =
    "min-h-11 sm:min-h-9 rounded-lg font-mono tabular-nums text-sm sm:text-xs flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60";

  if (isSelected) {
    return `${baseClasses} bg-accent text-accent-fg font-semibold`;
  }
  if (cell.isToday) {
    return `${baseClasses} bg-accent-soft border border-accent-border text-accent-text`;
  }
  if (cell.inCurrentMonth) {
    return `${baseClasses} text-text hover:bg-surface-subtle`;
  }
  return `${baseClasses} text-text-faint hover:bg-surface-subtle/60`;
}

function getInitialFocusDate(value: string, todayIso: string): string {
  return parseIsoDate(value) ? value : todayIso;
}

export function DatePicker({
  id,
  ariaLabel,
  sheetTitle,
  value,
  onChange,
  placeholder = "YYYY-MM-DD",
  allowClear = false,
  disabled = false,
  className = "",
}: DatePickerProps): ReactElement {
  const isMobileSheet: boolean = useIsMobileSheet();
  const headingId: string = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusDateRef = useRef<string | null>(null);

  const todayIso: string = getCurrentLocalDate();
  const initialDate: ParsedDate =
    parseIsoDate(value) ??
    parseIsoDate(todayIso) ?? { year: 2026, monthIndex: 0, day: 1 };

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [viewYear, setViewYear] = useState<number>(initialDate.year);
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(
    initialDate.monthIndex,
  );
  const [activeDate, setActiveDate] = useState<string>(
    getInitialFocusDate(value, todayIso),
  );
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>({
    position: "fixed",
    top: VIEWPORT_GUTTER_PX,
    left: VIEWPORT_GUTTER_PX,
  });

  const effectiveOpen: boolean = isOpen && !disabled;
  const resolvedSheetTitle: string = sheetTitle ?? ariaLabel ?? "Select date";

  const closePicker = (restoreFocus: boolean): void => {
    pendingFocusDateRef.current = null;
    setIsOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  useEscapeCapture(effectiveOpen, (): void => {
    closePicker(true);
  });

  const openPicker = (): void => {
    if (disabled) {
      return;
    }
    const currentToday: string = getCurrentLocalDate();
    const targetDate: string = getInitialFocusDate(value, currentToday);
    const parsed: ParsedDate =
      parseIsoDate(targetDate) ?? { year: 2026, monthIndex: 0, day: 1 };

    setViewYear(parsed.year);
    setViewMonthIndex(parsed.monthIndex);
    setActiveDate(targetDate);
    pendingFocusDateRef.current = targetDate;

    const trigger: HTMLButtonElement | null = triggerRef.current;
    if (trigger && !isMobileSheet) {
      setPopoverStyle(resolvePopoverStyle(trigger.getBoundingClientRect()));
    }
    setIsOpen(true);
  };

  const handleTriggerClick = (): void => {
    if (effectiveOpen) {
      closePicker(false);
      return;
    }
    openPicker();
  };

  useEffect((): (() => void) | undefined => {
    if (!effectiveOpen || isMobileSheet || typeof window === "undefined") {
      return undefined;
    }

    const handleReposition = (): void => {
      const trigger: HTMLButtonElement | null = triggerRef.current;
      if (!trigger) {
        return;
      }
      setPopoverStyle(resolvePopoverStyle(trigger.getBoundingClientRect()));
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, {
      capture: true,
      passive: true,
    });
    return (): void => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, { capture: true });
    };
  }, [effectiveOpen, isMobileSheet]);

  useEffect((): (() => void) | undefined => {
    if (!effectiveOpen || typeof document === "undefined") {
      return undefined;
    }

    const handleMouseDown = (event: globalThis.MouseEvent): void => {
      const target: Node | null = event.target as Node | null;
      if (!target) {
        return;
      }
      if (triggerRef.current?.contains(target)) {
        return;
      }
      if (panelRef.current?.contains(target)) {
        return;
      }
      pendingFocusDateRef.current = null;
      setIsOpen(false);
    };

    document.addEventListener("mousedown", handleMouseDown);
    return (): void => {
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [effectiveOpen]);

  useEffect((): void => {
    if (!effectiveOpen) {
      return;
    }
    const targetIso: string | null = pendingFocusDateRef.current;
    if (!targetIso) {
      return;
    }
    const button: HTMLButtonElement | null | undefined =
      gridRef.current?.querySelector<HTMLButtonElement>(
        `button[data-date="${targetIso}"]`,
      );
    if (button) {
      button.focus();
      pendingFocusDateRef.current = null;
    }
  }, [activeDate, effectiveOpen, viewMonthIndex, viewYear]);

  const calendarCells: CalendarCell[] = useMemo(
    (): CalendarCell[] => buildCalendarGrid(viewYear, viewMonthIndex, todayIso),
    [todayIso, viewMonthIndex, viewYear],
  );

  const tabbableDate: string = useMemo((): string => {
    const isActiveVisible: boolean = calendarCells.some(
      (cell: CalendarCell): boolean => cell.isoDate === activeDate,
    );
    if (isActiveVisible) {
      return activeDate;
    }
    return formatIsoDate(viewYear, viewMonthIndex, 1);
  }, [activeDate, calendarCells, viewMonthIndex, viewYear]);

  const monthHeading: string = `${MONTH_NAMES[viewMonthIndex]} ${viewYear}`;
  const showClearButton: boolean = allowClear && value !== "";

  const handleSelectDate = (isoDate: string): void => {
    onChange(isoDate);
    closePicker(true);
  };

  const handleClear = (): void => {
    onChange("");
    closePicker(true);
  };

  const handleShiftVisibleMonth = (deltaMonths: number): void => {
    const next: { year: number; monthIndex: number } = shiftMonth(
      viewYear,
      viewMonthIndex,
      deltaMonths,
    );
    setViewYear(next.year);
    setViewMonthIndex(next.monthIndex);
  };

  const moveActiveDate = (nextIsoDate: string): void => {
    const parsed: ParsedDate | null = parseIsoDate(nextIsoDate);
    if (!parsed) {
      return;
    }
    pendingFocusDateRef.current = nextIsoDate;
    setActiveDate(nextIsoDate);
    setViewYear(parsed.year);
    setViewMonthIndex(parsed.monthIndex);
  };

  const handleCalendarKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        moveActiveDate(shiftIsoDate(activeDate, -1));
        return;
      case "ArrowRight":
        event.preventDefault();
        moveActiveDate(shiftIsoDate(activeDate, 1));
        return;
      case "ArrowUp":
        event.preventDefault();
        moveActiveDate(shiftIsoDate(activeDate, -7));
        return;
      case "ArrowDown":
        event.preventDefault();
        moveActiveDate(shiftIsoDate(activeDate, 7));
        return;
      case "PageUp":
        event.preventDefault();
        moveActiveDate(shiftIsoDateByMonths(activeDate, -1));
        return;
      case "PageDown":
        event.preventDefault();
        moveActiveDate(shiftIsoDateByMonths(activeDate, 1));
        return;
      default:
        return;
    }
  };

  const handleDayKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    isoDate: string,
  ): void => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleSelectDate(isoDate);
    }
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) {
      closePicker(false);
    }
  };

  const navButtonSizeClass: string = isMobileSheet
    ? "min-w-11 min-h-11"
    : "min-w-10 min-h-10";

  const calendarContent: ReactElement = (
    <div
      className="flex flex-col gap-3"
      onKeyDown={handleCalendarKeyDown}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={(): void => handleShiftVisibleMonth(-1)}
          className={`${navButtonSizeClass} rounded-lg border border-border bg-surface-subtle text-text-soft hover:border-border-strong hover:text-text flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/50`}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10 3.5L5.5 8L10 12.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <span
          aria-live="polite"
          className="text-sm font-semibold text-text text-center"
        >
          {monthHeading}
        </span>

        <button
          type="button"
          aria-label="Next month"
          onClick={(): void => handleShiftVisibleMonth(1)}
          className={`${navButtonSizeClass} rounded-lg border border-border bg-surface-subtle text-text-soft hover:border-border-strong hover:text-text flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/50`}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 3.5L10.5 8L6 12.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1" aria-hidden="true">
        {WEEKDAY_LABELS.map((label: string): ReactElement => (
          <span
            key={label}
            className="font-mono text-[11px] font-medium text-text-muted text-center py-0.5"
          >
            {label}
          </span>
        ))}
      </div>

      <div ref={gridRef} className="grid grid-cols-7 gap-1">
        {calendarCells.map((cell: CalendarCell): ReactElement => {
          const isSelected: boolean = cell.isoDate === value;
          return (
            <button
              key={cell.isoDate}
              type="button"
              data-date={cell.isoDate}
              aria-label={formatReadableDate(cell.isoDate)}
              aria-pressed={isSelected}
              tabIndex={cell.isoDate === tabbableDate ? 0 : -1}
              onClick={(): void => handleSelectDate(cell.isoDate)}
              onFocus={(): void => setActiveDate(cell.isoDate)}
              onKeyDown={(event: KeyboardEvent<HTMLButtonElement>): void =>
                handleDayKeyDown(event, cell.isoDate)
              }
              className={getDayCellClasses(cell, isSelected)}
            >
              {cell.dayOfMonth}
            </button>
          );
        })}
      </div>

      <div className="border-t border-border pt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={(): void => handleSelectDate(getCurrentLocalDate())}
          className="min-h-11 sm:min-h-9 px-3 rounded-lg bg-surface-subtle border border-border-strong text-text-soft hover:text-text text-sm sm:text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/50"
        >
          Today
        </button>

        {showClearButton ? (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-11 sm:min-h-9 px-3 rounded-lg border border-border text-text-muted hover:text-text hover:border-border-strong text-sm sm:text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/50"
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );

  const overlay: ReactElement | null = effectiveOpen
    ? isMobileSheet
      ? (
        <div
          className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-[2px] flex flex-col justify-end"
          onClick={handleBackdropClick}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            className={`w-full rounded-t-3xl bg-surface border-t border-border pb-safe flex flex-col animate-surface-in ${OVERLAY_SHADOW_CLASS}`}
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span
                aria-hidden="true"
                data-drag-handle="true"
                className="h-1 w-10 rounded-full bg-border-strong"
              />
            </div>

            <div className="flex items-center justify-between gap-3 px-4 pb-3 border-b border-border">
              <h2 id={headingId} className="text-base font-semibold text-text">
                {resolvedSheetTitle}
              </h2>
              <button
                type="button"
                aria-label="Close date picker"
                onClick={(): void => closePicker(true)}
                className="min-w-11 min-h-11 rounded-lg text-text-muted hover:text-text hover:bg-surface-subtle flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/50"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="p-4">{calendarContent}</div>
          </div>
        </div>
      )
      : (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={resolvedSheetTitle}
          style={popoverStyle}
          className={`z-[70] w-[18.5rem] rounded-xl bg-surface border border-border p-3 animate-surface-in overflow-y-auto ${OVERLAY_SHADOW_CLASS}`}
        >
          {calendarContent}
        </div>
      )
    : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={effectiveOpen}
        data-value={value}
        disabled={disabled}
        onClick={handleTriggerClick}
        className={`w-full text-base sm:text-sm min-h-11 px-3.5 py-2.5 rounded-lg border border-border-strong bg-field text-text flex items-center justify-between gap-2 text-left font-mono tabular-nums transition-colors focus-visible:outline-none focus-visible:border-accent-text focus-visible:ring-2 focus-visible:ring-accent-text/25 disabled:opacity-50 disabled:cursor-not-allowed ${className}`.trim()}
      >
        <span className={value ? "text-text truncate" : "text-text-faint truncate"}>
          {value || placeholder}
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0 text-text-faint"
        >
          <rect
            x="2"
            y="3"
            width="12"
            height="11"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M5 1.75V4.25M11 1.75V4.25M2 6.5H14"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {overlay
        ? typeof document !== "undefined"
          ? createPortal(overlay, document.body)
          : overlay
        : null}
    </>
  );
}
