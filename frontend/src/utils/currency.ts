// The purpose of this file is to format USD and CAD amounts for display without FX conversion.

import type { CurrencyCode } from "../api/auth";

export const formatCurrency = (
  amount: number,
  currencyCode: CurrencyCode = "USD",
): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    // Hide `.00` on whole-dollar amounts while preserving cents when present.
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
