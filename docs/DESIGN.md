---
name: Budget Tracker
description: Warm espresso-obsidian budgeting workspace with amber primary actions and tabular monospace figures.
colors:
  obsidian-canvas: "#131210"
  umber-bar: "#1a1815"
  charcoal-surface: "#1c1a17"
  stone-subtle: "#24211d"
  espresso-row: "#171512"
  field-well: "#12110f"
  border-umber: "#433c33"
  border-stone-strong: "#6d6153"
  alabaster-text: "#f3efea"
  parchment-soft: "#d8d1c7"
  ash-muted: "#a89f93"
  ash-faint: "#91887c"
  amber-accent: "#d98a2b"
  amber-hover: "#e59c42"
  amber-text: "#eab05a"
  amber-soft: "#2a2114"
  amber-border: "#594220"
  sage-positive: "#56cf8e"
  sage-soft: "#14291e"
  sage-border: "#28563d"
  coral-danger: "#f47b6e"
  crimson-solid: "#c93b32"
  coral-soft: "#321816"
  coral-border: "#6e312b"
  gold-warning: "#ecc05b"
  gold-soft: "#2b2211"
  gold-border: "#69501c"
  white-fg: "#ffffff"
typography:
  display:
    fontFamily: "Sora, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  metric:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.025em"
    fontFeature: "'tnum' 1"
  headline:
    fontFamily: "Sora, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "Sora, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  mono-label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0.05em"
rounded:
  field: "8px"
  card: "12px"
  dialog: "16px"
  sheet: "24px"
  pill: "9999px"
spacing:
  tight: "6px"
  base: "12px"
  section: "16px"
  card-pad: "20px"
  page-gutter: "16px"
components:
  button-primary:
    backgroundColor: "{colors.amber-accent}"
    textColor: "{colors.obsidian-canvas}"
    rounded: "{rounded.field}"
    padding: "10px 20px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.stone-subtle}"
    textColor: "{colors.parchment-soft}"
    rounded: "{rounded.field}"
    padding: "8px 16px"
    height: "40px"
  button-danger:
    backgroundColor: "{colors.coral-soft}"
    textColor: "{colors.coral-danger}"
    rounded: "{rounded.field}"
    padding: "10px 20px"
    height: "44px"
  input-field:
    backgroundColor: "{colors.field-well}"
    textColor: "{colors.alabaster-text}"
    rounded: "{rounded.field}"
    padding: "10px 14px"
    height: "44px"
  tracker-card:
    backgroundColor: "{colors.charcoal-surface}"
    textColor: "{colors.alabaster-text}"
    rounded: "{rounded.card}"
    padding: "20px"
  nav-tab-active:
    backgroundColor: "{colors.stone-subtle}"
    textColor: "{colors.alabaster-text}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
---

# Design System: Budget Tracker

## Overview

**Creative North Star: "Warm Obsidian"**

Budget Tracker uses a quiet, warm espresso-obsidian dark interface tailored for evening desktop reviews and quick mobile check-ins over a private Tailscale network. Instead of cold blue-black slate or glossy neon gradients, surfaces step subtly from obsidian canvas to smoked-umber navigation bars and charcoal-stone cards framed by crisp warm-stone hairlines.

`Sora` handles headings, navigation, labels, and body copy with clear geometric warmth, while self-hosted `JetBrains Mono` locks every monetary figure, rollover delta, percentage, and ISO date onto strict tabular columns. Amber marks primary actions (`Quick Add`, `Create`, `Save`, `Search`, `Sign in`), sage emerald signals remaining headroom and deposits, coral crimson flags expenses, deficits, and destructive controls, and warm gold warns on reversible range mistakes.

**Key Characteristics:**
- Warm espresso-obsidian dark ground (`#131210`) with zero cold-slate drift and zero drop-shadow clutter on resting cards.
- Self-hosted variable `Sora` and `JetBrains Mono` WOFF2 fonts bundled in `frontend/public/fonts/` for offline Tailscale PWA fidelity.
- Symmetrical floating bottom dock navigation (`Budgets`, `Transactions`, centered amber `+`, `Recurring`, `Savings`) on desktop and fixed bottom bar on mobile, with `Overview` and the full `[person] [username] [currency]` account chip in the top header.
- Dedicated `/budgets` (1-column mobile / 2-column `md+` tracker grid with header `+ Add Budget Tracker` and hover-reveal `View` button beside `Edit`) and `/transactions` (full-width searchable ledger with header `+ Add Transaction`) pages.
- Strict zero-margin layout discipline (`padding` and flex/grid `gap` exclusively) with `>= 44px` mobile touch targets.

## Colors

Every foreground and placeholder clears WCAG AA (`>= 4.5:1`) against its actual rendered dark surface, and semantic hues carry financial meaning only.

### Primary & Semantic
- **Amber Accent** (`#d98a2b`) / **Hover** (`#e59c42`): Primary CTA fills paired with Obsidian Canvas text (`#131210`, `6.79:1` contrast).
- **Amber Text** (`#eab05a`): Focus rings, inline auth links, category chips, and active account currency codes (`8.98:1` on surface).
- **Amber Soft / Border** (`#2a2114` / `#594220`): Tinted backgrounds and hairline borders for currency badges, phase pills, and active account links.
- **Sage Positive** (`#56cf8e`): Remaining-budget bar fill, deposits, positive rollover text, and transaction-count badges (`7.84:1` on sage-soft).
- **Sage Soft / Border** (`#14291e` / `#28563d`): Tinted surfaces and borders for positive rollover badges, deposit toggle states, and transaction counts.
- **Coral Danger** (`#f47b6e`): Expenses, deficits, over-budget bar fill, `Over budget` badge, validation errors, and destructive buttons (`6.19:1` on coral-soft).
- **Crimson Solid** (`#c93b32`): Confirmed destructive delete button fill paired with pure white text (`#ffffff`).
- **Coral Soft / Border** (`#321816` / `#6e312b`): Alert boxes, offline banner, over-budget progress track, and destructive control tints.
- **Gold Warning** (`#ecc05b`) / **Soft** (`#2b2211`) / **Border** (`#69501c`): Non-destructive range-order warnings inside creator and editor modals (`9.15:1` contrast).

### Neutral
- **Obsidian Canvas** (`#131210`): Global dark app ground and mobile full-screen sheet backdrop.
- **Umber Bar** (`#1a1815`): Sticky top header bar, mobile bottom navigation dock, and pinned modal footer bars.
- **Charcoal Surface** (`#1c1a17`): Tracker cards, transaction search panel, settings card, placeholder cards, and desktop dialogs.
- **Stone Subtle** (`#24211d`): Active navigation tab fill, secondary buttons, category tag chips, healthy progress tracks, and loading skeletons.
- **Espresso Row** (`#171512`): Recessed transaction list wells and monthly budget input sub-cards.
- **Field Well** (`#12110f`): Editable inputs, selects, textareas, and segmented control tracks.
- **Border Umber / Stone Strong** (`#433c33` / `#6d6153`): Structural card borders and higher-contrast interactive input/button outlines (`2.9:1`+ on field wells).
- **Alabaster Text** (`#f3efea`): Primary headings, amounts, and active nav labels (`15.17:1` on surface).
- **Parchment Soft** (`#d8d1c7`): Secondary buttons, checkbox labels, and body accents.
- **Ash Muted** (`#a89f93`): Supporting metadata, uppercase mono labels, and inactive navigation tabs (`6.65:1` on surface).
- **Ash Faint** (`#91887c`): Input placeholders and subtle chevrons (`5.41:1` on field wells).

### Named Rules
**The Earned Hue Rule.** Reserve sage, coral, and gold exclusively for financial state, validation, and destructive actions — never for decoration or inactive navigation.

**The Amber Action Rule.** Reserve `#d98a2b` amber fills for primary actions (`Quick Add`, `Create`, `Save`, `Search`, `Sign in`) paired with dark `#131210` ink.

## Typography

**Display & UI Font:** `Sora` (self-hosted variable WOFF2 in `/fonts/sora-*.woff2`), used for page headings, navigation, buttons, labels, and body copy.
**Tabular Data Font:** `JetBrains Mono` (self-hosted variable WOFF2 in `/fonts/jetbrains-mono-*.woff2`), used for monetary figures, rollover badges, percentages, ISO dates, year pickers, currency chips, and compact uppercase labels.

### Hierarchy
- **Display / Page Title** (`600`, `1.5rem` mobile / `1.875rem` desktop, `1.2` line-height, `-0.025em` tracking): Short noun phrase ending with a period (`Monthly Budgets.`, `Overview.`, `Settings.`).
- **Hero Metric** (`600`, `1.875rem`–`2.25rem`, `JetBrains Mono`, `tabular-nums`): Tracker effective or total budget inside summary cards.
- **Section / Modal Headline** (`600`, `1.125rem`–`1.25rem`, `1.25` line-height): Modal titles (`<h2>`), panel headings, and placeholder titles.
- **Body / Controls** (`400`–`500`, `0.875rem`, `1rem` on mobile inputs): Form fields, transaction names, and button labels.
- **Mono Label / Metadata** (`500`, `0.6875rem`–`0.75rem`, `0.05em` tracking on uppercase labels): Form labels, rollover badges, dates, and status tags. No label smaller than `11px`.

### Named Rules
**The Tabular Figures Rule.** Apply `font-mono tabular-nums` to all currency totals, rollover deltas, transaction rows, percentages, and ISO dates so columns align optically.

## Layout

Container width uses `max-w-5xl` centered via `flex justify-center` (no `mx-auto`) with `px-4 sm:px-6 lg:px-8` gutters and safe-area helpers (`pt-safe`, `pb-safe`, `pb-dock-safe` across all breakpoints to clear the floating desktop dock and fixed mobile bar). On `/budgets`, tracker cards stack in 1 column on mobile and 2 columns from `md` (`768px`), with `+ Add Budget Tracker` right-aligned in the `Monthly Budgets.` header row. On `/transactions`, the searchable ledger spans the full `max-w-5xl` width with `+ Add Transaction` right-aligned in the `Transactions.` header row.

### Named Rules
**The Zero-Margin Rule.** Never use CSS `margin*`, inline `margin*`, or Tailwind margin/space utilities (`m-*`, `mx-auto`, `space-x-*`, `space-y-*`). Express every separation with `padding` and flex/grid `gap`.

## Elevation & Depth

Resting surfaces rely on warm tonal stepping (`canvas #131210` -> `row #171512` -> `bar #1a1815` -> `surface #1c1a17` -> `subtle #24211d`) and crisp warm-stone hairline borders (`#433c33` and `#6d6153`). Drop shadows are reserved strictly for overlays (`Quick Add` menu, dialogs) over dimmed backdrops (`bg-black/55` or `bg-black/75` with `backdrop-blur-[2px]`).

**Motion Vocabulary:**
- `--ease-out-expo`: `cubic-bezier(0.16, 1, 0.3, 1)`.
- `.animate-surface-in`: `200ms` enter transition (`opacity 0->1`, `translateY(8px)->0`, `scale(0.985)->1`) on modals and the portaled `Quick Add` menu; fully disabled under `prefers-reduced-motion: reduce`.

## Shapes

Architectural rounded corners keep the workspace grounded and legible: `8px` (`rounded-lg`) for inputs, buttons, tabs, and nav pills; `12px` (`rounded-xl`) for tracker cards, panels, and mobile dock buttons; `16px` (`rounded-2xl`) for auth cards and desktop dialogs; `24px` top radius (`rounded-t-3xl`) for mobile bottom sheets; `9999px` (`rounded-full`) for decreasing progress bar tracks and status dots.

## Components

- **Primary Button:** `8px` radius, Amber Accent fill (`#d98a2b`), Obsidian text (`#131210`), `44px` minimum height, `600` weight, amber focus ring.
- **Secondary Button:** `8px` radius, Stone Subtle fill (`#24211d`), Stone Strong border (`#6d6153`), Parchment Soft text (`#d8d1c7`).
- **Danger Button / Alert:** `8px` radius, Coral Soft fill (`#321816`), Coral Border (`#6e312b`), Coral Danger text (`#f47b6e`); confirmed deletion fills solid Crimson (`#c93b32`).
- **Form Input / Textarea:** Field Well fill (`#12110f`), Stone Strong border (`#6d6153`), `8px` radius, `16px` mobile / `14px` desktop text, `44px` minimum height, amber-text focus border + subtle amber focus ring.
- **Select (`ui/Select`):** Custom accessible `combobox` trigger (`>= 44px` height, `data-value`, rotating chevron) paired with a portaled `z-[70]` desktop `role="listbox"` popover (`computePopoverPosition`, dark neutral shadow) or `< 640px` mobile bottom sheet (`rounded-t-3xl`, drag handle, `sheetTitle` header, `44px` close button, `48px` option rows), supporting full keyboard navigation, type-ahead, outside-click close, and capture-phase `Escape` so parent modals stay open.
- **DatePicker (`ui/DatePicker`):** Monospace ISO date trigger (`>= 44px` height, calendar icon, `data-value`) opening a portaled `z-[70]` desktop calendar dialog or `< 640px` mobile bottom sheet with a 42-day grid (`>= 44px` mobile day cells), `Today` / conditional `Clear` footer actions, arrow/page keyboard navigation, and capture-phase `Escape` dismissal.
- **MonthYearPicker (`ui/MonthYearPicker`):** Paired month and `mono` year `Select` controls under an uppercase mono label (3-letter `MONTH_NAMES` labels, optional empty placeholder via `allowEmpty`), inheriting `z-[70]` desktop popovers, `< 640px` mobile bottom sheets, capture-phase `Escape`, and `>= 44px` mobile touch targets.
- **Checkbox (`ui/Checkbox`):** Accessible `sr-only peer` checkbox inside a `>= 44px` tall touch label with a custom `20px` Warm Obsidian box (`bg-field` / `border-border-strong` unchecked, `bg-accent` fill with crisp SVG checkmark checked) and `focus-visible` amber outline ring.
- **Monthly Budget Tracker Card:** Charcoal Surface card with `role="article"`, `group` hover tracking, descriptive `aria-label`, mono horizon header, top-right `View` (hover/focus reveal on `sm+`, always visible on mobile) beside `Edit`, `JetBrains Mono` hero budget, optional rollover pill and explicit `Over budget` badge when negative, decreasing remaining-budget bar (`8px` channel), and aligned mono used/left footer.
- **Bottom Navigation Dock (`BottomDock`):** Fixed bottom bar on mobile (`< md`) with symmetric `pt-2.5` + `.pb-dock-bar` safe-area padding, and a centered floating pill dock on desktop (`md:bottom-6`) with uniform concentric `md:p-1.5` inset padding, holding 4 symmetrical tabs (`Budgets`, `Transactions`, `Recurring`, `Savings`) with amber active icons flanking a circular amber `+` button that opens the unified Warm Obsidian upward Quick Add popover (portaled to `document.body`).
- **Top Utility Header (`AppShell`):** Left cluster shows `budget tracker` (`sm+`) alongside the `Overview` pill (`[amber dot] Overview` on `< sm`); right side shows `[person icon] [username] [USD/CAD]` on all screen sizes with truncation on narrow phones.
- **Modals & Sheets:** Bottom sheet on mobile (`rounded-t-3xl` + drag handle), centered dialog on desktop (`rounded-2xl`), always carrying `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `<h2>` title, `.animate-surface-in`, and `Escape` dismissal (inner modals intercept Escape before outer sheets).

## Do's and Don'ts

### Do:
- **Do** use `padding` and flex/grid `gap` exclusively for all spacing (zero CSS margins).
- **Do** keep dark-surface browser theming wired (`color-scheme: dark`, `caret-color`, `accent-color`, `scrollbar-color`, `::selection`).
- **Do** apply `font-mono tabular-nums` to all monetary figures, rollover deltas, percentages, dates, and year pickers.
- **Do** keep `Sora` and `JetBrains Mono` self-hosted in `frontend/public/fonts/` so offline PWA sessions keep their exact type voices.
- **Do** keep every interactive button and input `>= 44px` tall on mobile (`min-h-11`) and `16px` font size on mobile inputs (`text-base sm:text-sm`).
- **Do** place phase/status badges below headings and body copy — never as decorative eyebrows above headings.

### Don't:
- **Don't** introduce CSS `margin*` or Tailwind `m-*` / `mx-auto` / `space-x-*` / `space-y-*` classes anywhere.
- **Don't** revert to warm cream/serif tokens or raw Tailwind `amber-*`/`rose-*`/`gray-*` utility colors.
- **Don't** put `backdrop-filter` on `<header>` only conditionally when needed; keep quick-add scrim at `z-30` beneath the `z-40` dock and menu so the close trigger remains clickable.
- **Don't** duplicate navigation buttons in the DOM for mobile vs. desktop; render one symmetrical `<nav>` dock responsively.
- **Don't** use gradient text, colored glow halos, one-sided box stripes, or Unicode glyphs in place of SVG icons.
