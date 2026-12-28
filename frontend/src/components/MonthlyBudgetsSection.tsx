import { useState } from "react";
import { Card } from "./ui/Card";
import { MonthBudget, MonthlyBudgetCard } from "./ui/MonthlyBudgetCard";
import { MonthlyBudgetCreatorModal } from "./MonthlyBudgetCreatorModal";
import { MonthlyBudgetTracker } from "../types/monthlyBudgets";

const INITIAL_BUDGETS: MonthBudget[] = [
  {
    id: "1",
    date: 1790812800, // October 2026
    income: 4200,
    plannedExpenses: 2150,
    status: "Active",
  },
  {
    id: "2",
    date: 1793491200, // November 2026
    income: 4200,
    plannedExpenses: 1980,
    status: "Draft",
  },
];

export const MonthlyBudgetsSection = () => {
  const [budgets] = useState<MonthBudget[]>(INITIAL_BUDGETS);
  const [trackers, setTrackers] = useState<MonthlyBudgetTracker[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <Card
        title="Monthly Budgets"
        subtitle="Planned monthly horizon and available spending capacity"
        action={
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            <span className="text-sm font-bold">+</span>
            <span>Add Month</span>
          </button>
        }
      >
        {trackers.length > 0 && (
          <div className="pb-3">
            <p className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
              Created {trackers.length} monthly budget tracker
              {trackers.length === 1 ? "" : "s"} (tracker cards coming in Step
              3).
            </p>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {budgets.map((budget) => (
            <MonthlyBudgetCard key={budget.id} budget={budget} />
          ))}
        </div>
      </Card>

      <MonthlyBudgetCreatorModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreate={(tracker) => setTrackers((prev) => [...prev, tracker])}
      />
    </>
  );
};
