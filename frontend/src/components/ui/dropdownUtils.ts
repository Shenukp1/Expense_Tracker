// The purpose of this file is to provide shared positioning, viewport detection,
// and Escape-key capture helpers for portaled dropdowns and date pickers.

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { MutableRefObject } from "react";

const MOBILE_SHEET_QUERY = "(max-width: 639px)";
const POPOVER_GAP_PX = 6;
const VIEWPORT_GUTTER_PX = 12;
const MAX_POPOVER_HEIGHT_PX = 280;

export interface PopoverCoordinates {
  top: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

function readIsMobileSheet(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(MOBILE_SHEET_QUERY).matches;
}

function subscribeMobileSheet(onStoreChange: () => void): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return (): void => {};
  }

  const mediaQuery: MediaQueryList = window.matchMedia(MOBILE_SHEET_QUERY);
  if (typeof mediaQuery.addEventListener !== "function") {
    return (): void => {};
  }

  mediaQuery.addEventListener("change", onStoreChange);
  return (): void => {
    mediaQuery.removeEventListener("change", onStoreChange);
  };
}

function getMobileSheetServerSnapshot(): boolean {
  return false;
}

export function useIsMobileSheet(): boolean {
  return useSyncExternalStore(
    subscribeMobileSheet,
    readIsMobileSheet,
    getMobileSheetServerSnapshot,
  );
}

export function computePopoverPosition(
  triggerRect: DOMRect,
  estimatedHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): PopoverCoordinates {
  const spaceBelow: number = Math.max(
    0,
    viewportHeight - triggerRect.bottom - POPOVER_GAP_PX - VIEWPORT_GUTTER_PX,
  );
  const spaceAbove: number = Math.max(
    0,
    triggerRect.top - POPOVER_GAP_PX - VIEWPORT_GUTTER_PX,
  );
  const cappedEstimate: number = Math.min(
    Math.max(0, estimatedHeight),
    MAX_POPOVER_HEIGHT_PX,
  );
  const shouldFlipUp: boolean =
    spaceBelow < cappedEstimate && spaceAbove > spaceBelow;
  const placement: "bottom" | "top" = shouldFlipUp ? "top" : "bottom";
  const availableHeight: number =
    placement === "top" ? spaceAbove : spaceBelow;
  const maxHeight: number = Math.min(
    MAX_POPOVER_HEIGHT_PX,
    Math.max(0, availableHeight),
  );
  const renderedHeight: number = Math.min(cappedEstimate, maxHeight);

  const rawTop: number =
    placement === "top"
      ? triggerRect.top - POPOVER_GAP_PX - renderedHeight
      : triggerRect.bottom + POPOVER_GAP_PX;
  const maxTop: number = Math.max(
    VIEWPORT_GUTTER_PX,
    viewportHeight - VIEWPORT_GUTTER_PX - renderedHeight,
  );
  const top: number = Math.min(Math.max(VIEWPORT_GUTTER_PX, rawTop), maxTop);

  const minWidth: number = Math.min(
    Math.max(0, triggerRect.width),
    Math.max(0, viewportWidth - VIEWPORT_GUTTER_PX * 2),
  );
  const maxLeft: number = Math.max(
    VIEWPORT_GUTTER_PX,
    viewportWidth - VIEWPORT_GUTTER_PX - minWidth,
  );
  const left: number = Math.min(
    Math.max(VIEWPORT_GUTTER_PX, triggerRect.left),
    maxLeft,
  );

  return { top, left, minWidth, maxHeight, placement };
}

// IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
// Escape must be intercepted during the window capture phase so pressing Escape
// closes only the open dropdown or date picker and never bubbles to close its parent modal.
export function useEscapeCapture(isOpen: boolean, onClose: () => void): void {
  const onCloseRef: MutableRefObject<() => void> = useRef(onClose);

  useEffect((): void => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect((): (() => void) | undefined => {
    if (!isOpen || typeof window === "undefined") {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      onCloseRef.current();
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return (): void => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [isOpen]);
}
