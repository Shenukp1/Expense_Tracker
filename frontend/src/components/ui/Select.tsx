// The purpose of this file is to render a Warm Obsidian accessible Select combobox
// with a portaled desktop popover and a mobile bottom sheet.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  computePopoverPosition,
  useEscapeCapture,
  useIsMobileSheet,
} from "./dropdownUtils";
import type { PopoverCoordinates } from "./dropdownUtils";

const ESTIMATED_OPTION_HEIGHT_PX = 40;
const LISTBOX_VERTICAL_PADDING_PX = 12;
const TYPEAHEAD_RESET_MS = 500;
const CUSTOM_WIDTH_PATTERN = /\b(?:(?:sm|md|lg|xl|2xl):)?(?:w-|min-w-|max-w-|flex-1|basis-)/;

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  ariaLabel?: string;
  sheetTitle?: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  mono?: boolean;
  className?: string;
}

function getOptionId(listboxId: string, index: number): string {
  return `${listboxId}-option-${index}`;
}

function findBoundaryEnabledIndex(
  options: readonly SelectOption[],
  fromEnd: boolean,
): number {
  if (fromEnd) {
    for (let i = options.length - 1; i >= 0; i -= 1) {
      if (!options[i].disabled) {
        return i;
      }
    }
    return -1;
  }

  for (let i = 0; i < options.length; i += 1) {
    if (!options[i].disabled) {
      return i;
    }
  }
  return -1;
}

function findNextEnabledIndex(
  options: readonly SelectOption[],
  startIndex: number,
  step: 1 | -1,
): number {
  if (options.length === 0) {
    return -1;
  }

  let candidate: number = startIndex;
  for (let attempts = 0; attempts < options.length; attempts += 1) {
    candidate += step;
    if (candidate < 0) {
      candidate = options.length - 1;
    } else if (candidate >= options.length) {
      candidate = 0;
    }
    if (!options[candidate].disabled) {
      return candidate;
    }
  }
  return -1;
}

function findTypeaheadMatch(
  options: readonly SelectOption[],
  query: string,
  startIndex: number,
): number {
  const normalizedQuery: string = query.toLowerCase();
  if (options.length === 0 || normalizedQuery.length === 0) {
    return -1;
  }

  const offset: number =
    normalizedQuery.length === 1
      ? (Math.max(startIndex, -1) + 1) % options.length
      : Math.max(startIndex, 0);

  for (let i = 0; i < options.length; i += 1) {
    const index: number = (offset + i) % options.length;
    const option: SelectOption = options[index];
    if (
      !option.disabled &&
      option.label.toLowerCase().startsWith(normalizedQuery)
    ) {
      return index;
    }
  }
  return -1;
}

function renderCheckmarkIcon(): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4 text-accent-text shrink-0"
    >
      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
    </svg>
  );
}

export function Select({
  id,
  ariaLabel,
  sheetTitle,
  value,
  options,
  onChange,
  placeholder = "Select...",
  disabled = false,
  mono = false,
  className,
}: SelectProps): ReactElement {
  const generatedId: string = useId();
  const listboxId: string = `${generatedId}-listbox`;
  const isMobileSheet: boolean = useIsMobileSheet();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<PopoverCoordinates | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const typeaheadRef = useRef<{ buffer: string; timeoutId: number | null }>({
    buffer: "",
    timeoutId: null,
  });

  const selectedIndex: number = useMemo(
    (): number =>
      options.findIndex((option: SelectOption): boolean => option.value === value),
    [options, value],
  );
  const selectedOption: SelectOption | undefined =
    selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const estimatedHeight: number = useMemo(
    (): number =>
      Math.max(options.length, 1) * ESTIMATED_OPTION_HEIGHT_PX +
      LISTBOX_VERTICAL_PADDING_PX,
    [options.length],
  );

  const clearTypeahead = useCallback((): void => {
    if (typeaheadRef.current.timeoutId !== null) {
      window.clearTimeout(typeaheadRef.current.timeoutId);
      typeaheadRef.current.timeoutId = null;
    }
    typeaheadRef.current.buffer = "";
  }, []);

  const computeCurrentCoords = useCallback((): PopoverCoordinates | null => {
    if (!triggerRef.current || typeof window === "undefined") {
      return null;
    }
    const triggerRect: DOMRect = triggerRef.current.getBoundingClientRect();
    return computePopoverPosition(
      triggerRect,
      estimatedHeight,
      window.innerWidth,
      window.innerHeight,
    );
  }, [estimatedHeight]);

  const closeMenu = useCallback(
    (restoreFocus: boolean = false): void => {
      setIsOpen(false);
      setActiveIndex(-1);
      clearTypeahead();
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    },
    [clearTypeahead],
  );

  const openMenu = useCallback(
    (initialFocus: "selected" | "first" | "last" = "selected"): void => {
      if (disabled) {
        return;
      }

      let nextActive: number = -1;
      if (initialFocus === "first") {
        nextActive = findBoundaryEnabledIndex(options, false);
      } else if (initialFocus === "last") {
        nextActive = findBoundaryEnabledIndex(options, true);
      } else if (selectedIndex >= 0 && !options[selectedIndex].disabled) {
        nextActive = selectedIndex;
      } else {
        nextActive = findBoundaryEnabledIndex(options, false);
      }

      setActiveIndex(nextActive);
      setCoords(computeCurrentCoords());
      setIsOpen(true);
    },
    [computeCurrentCoords, disabled, options, selectedIndex],
  );

  useEscapeCapture(isOpen, (): void => {
    closeMenu(true);
  });

  useEffect((): (() => void) => {
    return (): void => {
      clearTypeahead();
    };
  }, [clearTypeahead]);

  useEffect((): (() => void) | undefined => {
    if (!isOpen || isMobileSheet || typeof window === "undefined") {
      return undefined;
    }

    const updatePosition = (): void => {
      setCoords(computeCurrentCoords());
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, {
      capture: true,
      passive: true,
    });
    return (): void => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, { capture: true });
    };
  }, [computeCurrentCoords, isMobileSheet, isOpen]);

  useEffect((): (() => void) | undefined => {
    if (!isOpen || typeof document === "undefined") {
      return undefined;
    }

    const handlePointerDown = (event: MouseEvent): void => {
      const target: Node | null = event.target as Node | null;
      if (!target) {
        return;
      }
      if (triggerRef.current?.contains(target)) {
        return;
      }
      if (menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    return (): void => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [closeMenu, isOpen]);

  useEffect((): void => {
    if (!isOpen || activeIndex < 0 || typeof document === "undefined") {
      return;
    }
    const activeEl: HTMLElement | null = document.getElementById(
      getOptionId(listboxId, activeIndex),
    );
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, isOpen, listboxId]);

  const handleSelectOption = (option: SelectOption): void => {
    if (option.disabled) {
      return;
    }
    onChange(option.value);
    closeMenu(true);
  };

  const handleTriggerClick = (): void => {
    if (disabled) {
      return;
    }
    if (isOpen) {
      closeMenu(false);
    } else {
      openMenu("selected");
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        openMenu(selectedIndex >= 0 ? "selected" : "first");
      } else {
        setActiveIndex((prev: number): number =>
          findNextEnabledIndex(options, prev, 1),
        );
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openMenu(selectedIndex >= 0 ? "selected" : "last");
      } else {
        setActiveIndex((prev: number): number =>
          findNextEnabledIndex(options, prev, -1),
        );
      }
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      if (!isOpen) {
        openMenu("first");
      } else {
        setActiveIndex(findBoundaryEnabledIndex(options, false));
      }
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      if (!isOpen) {
        openMenu("last");
      } else {
        setActiveIndex(findBoundaryEnabledIndex(options, true));
      }
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!isOpen) {
        openMenu("selected");
      } else if (activeIndex >= 0 && !options[activeIndex].disabled) {
        handleSelectOption(options[activeIndex]);
      }
      return;
    }

    if (event.key === "Tab") {
      if (isOpen) {
        closeMenu(false);
      }
      return;
    }

    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const lowerKey: string = event.key.toLowerCase();
      const nextBuffer: string = `${typeaheadRef.current.buffer}${lowerKey}`;
      if (typeaheadRef.current.timeoutId !== null) {
        window.clearTimeout(typeaheadRef.current.timeoutId);
      }
      typeaheadRef.current.buffer = nextBuffer;
      typeaheadRef.current.timeoutId = window.setTimeout((): void => {
        typeaheadRef.current.buffer = "";
        typeaheadRef.current.timeoutId = null;
      }, TYPEAHEAD_RESET_MS);

      const isRepeatedSingleChar: boolean =
        nextBuffer.length > 1 &&
        nextBuffer
          .split("")
          .every((char: string): boolean => char === lowerKey);
      const effectiveQuery: string = isRepeatedSingleChar
        ? lowerKey
        : nextBuffer;
      const searchStart: number = isOpen ? activeIndex : selectedIndex;
      const matchIndex: number = findTypeaheadMatch(
        options,
        effectiveQuery,
        searchStart,
      );
      if (matchIndex >= 0) {
        event.preventDefault();
        if (!isOpen) {
          setCoords(computeCurrentCoords());
          setIsOpen(true);
        }
        setActiveIndex(matchIndex);
      }
    }
  };

  const hasCustomWidth: boolean = className
    ? CUSTOM_WIDTH_PATTERN.test(className)
    : false;
  const triggerWidthClass: string = hasCustomWidth ? "" : "w-full";
  const resolvedTitle: string = sheetTitle ?? ariaLabel ?? "Select option";
  const activeOptionId: string | undefined =
    isOpen && activeIndex >= 0
      ? getOptionId(listboxId, activeIndex)
      : undefined;

  const renderOptions = (): ReactElement[] =>
    options.map((option: SelectOption, index: number): ReactElement => {
      const isSelected: boolean = option.value === value;
      const isActive: boolean = index === activeIndex;
      const isOptionDisabled: boolean = Boolean(option.disabled);

      let stateClasses: string;
      if (isSelected) {
        stateClasses =
          "bg-accent-soft text-accent-text border-accent-border font-medium";
      } else if (isActive && !isOptionDisabled) {
        stateClasses = "bg-surface-subtle text-text border-transparent";
      } else {
        stateClasses =
          "text-text-soft border-transparent hover:bg-surface-subtle/60";
      }

      return (
        <div
          key={option.value}
          id={getOptionId(listboxId, index)}
          role="option"
          aria-selected={isSelected}
          aria-disabled={isOptionDisabled || undefined}
          onMouseEnter={(): void => {
            if (!isOptionDisabled) {
              setActiveIndex(index);
            }
          }}
          onMouseDown={(event): void => {
            // Keep focus on the combobox trigger while clicking an option.
            event.preventDefault();
          }}
          onClick={(): void => {
            handleSelectOption(option);
          }}
          className={`w-full min-h-12 sm:min-h-10 px-3 py-2 rounded-lg border text-base sm:text-sm flex items-center justify-between gap-2 transition-colors duration-100 select-none ${
            mono ? "font-mono tabular-nums" : ""
          } ${stateClasses} ${
            isOptionDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
          }`}
        >
          <span className="truncate">{option.label}</span>
          {isSelected && renderCheckmarkIcon()}
        </div>
      );
    });

  const desktopCoords: PopoverCoordinates = coords ?? {
    top: 12,
    left: 12,
    minWidth: 160,
    maxHeight: 280,
    placement: "bottom",
  };

  const overlay: ReactNode = isOpen ? (
    isMobileSheet ? (
      <div className="fixed inset-0 z-[70] flex flex-col justify-end">
        <div
          aria-hidden="true"
          onClick={(event): void => {
            event.stopPropagation();
            closeMenu(false);
          }}
          className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        />
        <div
          ref={menuRef}
          className="relative z-10 rounded-t-3xl bg-surface border-t border-border pb-safe flex flex-col max-h-[75dvh] animate-surface-in shadow-[0_20px_48px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(243,239,234,0.05)]"
        >
          <div className="flex justify-center pt-2.5 pb-1 shrink-0">
            <div
              aria-hidden="true"
              data-testid="select-sheet-handle"
              className="w-10 h-1 rounded-full bg-border-strong"
            />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-border shrink-0">
            <h2 className="text-base font-semibold text-text truncate">
              {resolvedTitle}
            </h2>
            <button
              type="button"
              aria-label="Close options"
              onClick={(): void => {
                closeMenu(true);
              }}
              className="min-w-11 min-h-11 rounded-lg flex items-center justify-center text-text-muted hover:text-text hover:bg-surface-subtle transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text shrink-0"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            aria-label={resolvedTitle}
            tabIndex={-1}
            className="p-2 overflow-y-auto flex flex-col gap-1"
          >
            {renderOptions()}
          </div>
        </div>
      </div>
    ) : (
      <div
        ref={(node: HTMLDivElement | null): void => {
          menuRef.current = node;
          listboxRef.current = node;
        }}
        id={listboxId}
        role="listbox"
        aria-label={resolvedTitle}
        tabIndex={-1}
        style={{
          top: desktopCoords.top,
          left: desktopCoords.left,
          minWidth: desktopCoords.minWidth,
          maxHeight: desktopCoords.maxHeight,
        }}
        className="fixed z-[70] rounded-xl bg-surface border border-border p-1.5 overflow-y-auto flex flex-col gap-0.5 animate-surface-in shadow-[0_20px_48px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(243,239,234,0.05)]"
      >
        {renderOptions()}
      </div>
    )
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-label={ariaLabel}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        data-value={value}
        disabled={disabled}
        onClick={handleTriggerClick}
        onKeyDown={handleKeyDown}
        className={`${triggerWidthClass} text-base sm:text-sm min-h-11 px-3.5 py-2.5 rounded-lg border border-border-strong bg-field text-text flex items-center justify-between gap-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${
          mono ? "font-mono tabular-nums" : ""
        } ${
          disabled
            ? "opacity-50 cursor-not-allowed"
            : "cursor-pointer hover:border-text-faint"
        } ${className ?? ""}`.trim()}
      >
        <span
          className={`truncate ${selectedOption ? "text-text" : "text-text-faint"}`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-4 h-4 text-text-faint shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {overlay &&
        (typeof document === "undefined"
          ? overlay
          : createPortal(overlay, document.body))}
    </>
  );
}
