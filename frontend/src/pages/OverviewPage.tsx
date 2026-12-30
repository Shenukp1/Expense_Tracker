// The purpose of this file is to display monthly cash-flow summary cards and Recharts spending analytics.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ApiError } from "../api/client";
import {
  getCashflowOverview,
  getSpendingAnalytics,
  type CashflowOverviewResponse,
  type SpendingAnalyticsResponse,
} from "../api/dashboard";
import { Card } from "../components/ui/Card";
import { useAuth } from "../context/AuthContext";

const CATEGORY_COLORS = [
  "#1f1e1a",
  "#6e7f5b",
  "#b54938",
  "#7a756b",
  "#33312b",
  "#9c968b",
];

const getCurrentMonthKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const addMonthsToKey = (monthKey: string, delta: number): string => {
  const [yearStr, monthStr] = monthKey.split("-");
  const total = Number(yearStr) * 12 + (Number(monthStr) - 1) + delta;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
};

const formatMonthLabel = (
  monthKey: string,
  style: "long" | "short" = "long",
): string => {
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  return new Intl.DateTimeFormat("en-US", {
    month: style === "long" ? "short" : "short",
    year: style === "long" ? "numeric" : undefined,
  }).format(date);
};

export const OverviewPage = () => {
  const { formatAmount } = useAuth();

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey);
  const [cashflow, setCashflow] = useState<CashflowOverviewResponse | null>(
    null,
  );
  const [analytics, setAnalytics] = useState<SpendingAnalyticsResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (targetMonth: string) => {
    setIsLoading(true);
    setError(null);
    const fromMonth = addMonthsToKey(targetMonth, -5);
    try {
      const [cashflowData, analyticsData] = await Promise.all([
        getCashflowOverview(targetMonth),
        getSpendingAnalytics(fromMonth, targetMonth),
      ]);
      setCashflow(cashflowData);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load cash-flow overview right now.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchOverview = async () => {
      const fromMonth = addMonthsToKey(monthKey, -5);
      try {
        const [cashflowData, analyticsData] = await Promise.all([
          getCashflowOverview(monthKey),
          getSpendingAnalytics(fromMonth, monthKey),
        ]);
        if (!cancelled) {
          setCashflow(cashflowData);
          setAnalytics(analyticsData);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Unable to load cash-flow overview right now.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void fetchOverview();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  const netSpentThisMonth = cashflow
    ? cashflow.actualExpenses - cashflow.actualDeposits
    : 0;
  const totalRecurring = cashflow
    ? cashflow.recurringBillsTotal + cashflow.recurringSavingsTotal
    : 0;
  const budgetProgressPct =
    cashflow && cashflow.effectiveBudget > 0
      ? Math.min(
          100,
          Math.max(0, (netSpentThisMonth / cashflow.effectiveBudget) * 100),
        )
      : 0;

  const trendData = (analytics?.monthlyTrend ?? []).map((point) => ({
    month: formatMonthLabel(point.monthKey, "short"),
    monthKey: point.monthKey,
    effectiveBudget: point.effectiveBudget,
    netSpent: point.netSpent,
  }));

  const categoryData = analytics?.categoryBreakdown ?? [];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            Overview.
          </h1>
          <p className="text-xs sm:text-sm text-stone-muted">
            Monthly cash flow, recurring commitments, and savings at a glance
          </p>
        </div>

        <nav
          aria-label="Select overview month"
          className="inline-flex items-center gap-1 rounded-full border border-sand bg-ivory p-1"
        >
          <button
            type="button"
            onClick={() => setMonthKey((current) => addMonthsToKey(current, -1))}
            className="min-h-9 px-3 py-1 rounded-full text-xs font-medium text-ink-soft hover:bg-cream-subtle transition-colors cursor-pointer"
          >
            Prev
          </button>
          <span
            data-testid="active-month-label"
            className="px-3 py-1 text-xs sm:text-sm font-serif text-ink min-w-24 text-center"
          >
            {formatMonthLabel(monthKey, "long")}
          </span>
          <button
            type="button"
            onClick={() => setMonthKey((current) => addMonthsToKey(current, 1))}
            className="min-h-9 px-3 py-1 rounded-full text-xs font-medium text-ink-soft hover:bg-cream-subtle transition-colors cursor-pointer"
          >
            Next
          </button>
        </nav>
      </header>

      {error && (
        <div
          role="alert"
          className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadData(monthKey)}
            className="min-h-9 px-4 py-1.5 rounded-full bg-ivory border border-terracotta-border text-terracotta text-xs font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading && !cashflow ? (
        <div
          role="status"
          aria-busy="true"
          className="bg-ivory border border-sand rounded-2xl p-8 text-center text-stone-muted font-serif italic"
        >
          Loading overview…
        </div>
      ) : (
        cashflow && (
          <main className="flex flex-col gap-5">
            <section
              aria-label="Monthly cash flow summary"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
            >
              <article className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-1.5">
                <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                  Projected Income
                </span>
                <p className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
                  {formatAmount(cashflow.projectedIncome)}
                </p>
                <p className="text-xs text-stone-muted">
                  Active income streams for {formatMonthLabel(monthKey, "long")}
                </p>
              </article>

              <article className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-1.5">
                <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                  Recurring Bills & Savings
                </span>
                <p className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
                  {formatAmount(totalRecurring)}
                </p>
                <p className="text-xs text-stone-muted">
                  Bills {formatAmount(cashflow.recurringBillsTotal)} · Savings{" "}
                  {formatAmount(cashflow.recurringSavingsTotal)}
                </p>
                {cashflow.recurringArrearsTotal > 0 && (
                  <p className="text-xs text-terracotta font-medium">
                    Includes {formatAmount(cashflow.recurringArrearsTotal)} in
                    prior unpaid arrears
                  </p>
                )}
              </article>

              <article className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-1.5">
                <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                  Freely Spendable
                </span>
                <p
                  className={`font-serif text-2xl sm:text-3xl tracking-tight ${
                    cashflow.freelySpendable < 0
                      ? "text-terracotta"
                      : "text-olive"
                  }`}
                >
                  {formatAmount(cashflow.freelySpendable)}
                </p>
                <p className="text-xs text-stone-muted">
                  Income minus recurring bills and savings
                </p>
              </article>

              <article className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-2 sm:col-span-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                    Budgeted vs Actual Spent
                  </span>
                  {cashflow.hasBudgetTracker && (
                    <span className="text-xs text-stone-muted">
                      Remaining:{" "}
                      <strong
                        className={
                          cashflow.remainingBudget < 0
                            ? "text-terracotta font-medium"
                            : "text-olive font-medium"
                        }
                      >
                        {formatAmount(cashflow.remainingBudget)}
                      </strong>
                    </span>
                  )}
                </div>

                {cashflow.hasBudgetTracker ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
                        {formatAmount(netSpentThisMonth)}
                      </span>
                      <span className="text-sm text-stone-muted">
                        of {formatAmount(cashflow.effectiveBudget)}
                      </span>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-cream-subtle overflow-hidden border border-sand">
                      <div
                        className={`h-full rounded-full transition-all ${
                          cashflow.remainingBudget < 0
                            ? "bg-terracotta"
                            : "bg-olive"
                        }`}
                        style={{ width: `${budgetProgressPct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-muted">
                      <span>
                        Base {formatAmount(cashflow.budgetBase)} · Expenses{" "}
                        {formatAmount(cashflow.actualExpenses)} · Deposits{" "}
                        {formatAmount(cashflow.actualDeposits)}
                      </span>
                      {cashflow.rolloverIn !== 0 && (
                        <span
                          className={
                            cashflow.rolloverIn > 0
                              ? "text-olive font-medium"
                              : "text-terracotta font-medium"
                          }
                        >
                          Rollover {cashflow.rolloverIn > 0 ? "+" : ""}
                          {formatAmount(cashflow.rolloverIn)}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-sm text-stone-muted">
                      No budget tracker covers{" "}
                      {formatMonthLabel(monthKey, "long")}.
                    </p>
                    <Link
                      to="/budgets"
                      className="min-h-9 px-4 py-1.5 rounded-full bg-ink text-ivory text-xs font-medium inline-flex items-center"
                    >
                      Set up budget
                    </Link>
                  </div>
                )}
              </article>

              <article className="bg-ivory border border-sand rounded-2xl p-5 flex flex-col gap-1.5">
                <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
                  Total Saved
                </span>
                <p className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
                  {formatAmount(cashflow.totalSaved)}
                </p>
                <p className="text-xs text-stone-muted">
                  {cashflow.savingsGoalsCount} active goal
                  {cashflow.savingsGoalsCount === 1 ? "" : "s"}
                </p>
              </article>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card
                title="Monthly Trend"
                subtitle="Effective budget vs net spent (last 6 months)"
              >
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6e0d5" />
                      <XAxis
                        dataKey="month"
                        tick={{ fill: "#7a756b", fontSize: 12 }}
                        axisLine={{ stroke: "#e6e0d5" }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#7a756b", fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value: number) => formatAmount(value)}
                        contentStyle={{
                          backgroundColor: "#faf8f4",
                          borderColor: "#e6e0d5",
                          borderRadius: "12px",
                          color: "#1f1e1a",
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="effectiveBudget"
                        name="Effective Budget"
                        fill="#6e7f5b"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="netSpent"
                        name="Net Spent"
                        fill="#b54938"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card
                title="Category Breakdown"
                subtitle="Expenses by category (last 6 months)"
              >
                {categoryData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-sm text-stone-muted">
                    No categorized spending recorded in this period.
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={categoryData} layout="vertical">
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#e6e0d5"
                          />
                          <XAxis
                            type="number"
                            tick={{ fill: "#7a756b", fontSize: 12 }}
                            axisLine={{ stroke: "#e6e0d5" }}
                            tickLine={false}
                          />
                          <YAxis
                            type="category"
                            dataKey="categoryName"
                            width={100}
                            tick={{ fill: "#1f1e1a", fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            formatter={(value: number) => formatAmount(value)}
                            contentStyle={{
                              backgroundColor: "#faf8f4",
                              borderColor: "#e6e0d5",
                              borderRadius: "12px",
                              color: "#1f1e1a",
                            }}
                          />
                          <Bar
                            dataKey="totalSpent"
                            name="Total Spent"
                            radius={[0, 6, 6, 0]}
                          >
                            {categoryData.map((item, idx) => (
                              <Cell
                                key={item.categoryId ?? item.categoryName}
                                fill={
                                  CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <ul className="flex flex-col gap-1.5 text-xs sm:text-sm">
                      {categoryData.map((item, idx) => (
                        <li
                          key={item.categoryId ?? item.categoryName}
                          className="flex items-center justify-between gap-3 py-1 border-b border-sand/60 last:border-b-0"
                        >
                          <span className="flex items-center gap-2 text-ink">
                            <span
                              aria-hidden="true"
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                              }}
                            />
                            <span>{item.categoryName}</span>
                            <span className="text-stone-muted text-xs">
                              ({item.count})
                            </span>
                          </span>
                          <span className="font-medium text-ink">
                            {formatAmount(item.totalSpent)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            </div>
          </main>
        )
      )}
    </div>
  );
};

export default OverviewPage;
