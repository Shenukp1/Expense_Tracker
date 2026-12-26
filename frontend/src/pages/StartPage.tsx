import { Card } from "../components/ui/Card";
import { RecurringPaymentsSection } from "../components/RecurringPaymentsSection";
import { MonthlyBudgetsSection } from "../components/MonthlyBudgetsSection";

const StartPage = () => {
  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Component: Placeholder Area (we don't care about yet) */}
        <Card>
          <div className="py-6 flex flex-col items-center justify-center text-center border-2 border-dashed border-slate-200 rounded-lg bg-slate-50">
            <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
              Top Section Placeholder
            </span>
            <p className="text-sm text-slate-500 mt-1">
              Future summary metrics, income calculator, or cashflow chart will
              live here.
            </p>
          </div>
        </Card>
        <Card title="Recurring Commitments" action={<button>+ Add</button>}>
          <div>Your content goes here</div>
        </Card>

        {/* Middle Component: Recurring Payments */}
        <RecurringPaymentsSection />

        {/* Bottom Component: Monthly Budgets */}
        <MonthlyBudgetsSection />
      </div>
    </div>
  );
};

export default StartPage;
