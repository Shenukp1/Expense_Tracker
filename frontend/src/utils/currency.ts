import type { CurrencyCode } from "../api/auth";

export const formatCurrency = (
  amount: number,
  currencyCode: CurrencyCode = "USD",
): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
