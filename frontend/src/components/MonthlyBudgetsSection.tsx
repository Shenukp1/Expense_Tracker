import { useState } from "react";
import { Card } from "./ui/Card";
import { MonthBudget, MonthlyBudgetCard } from "./ui/MonthlyBudgetCard";
import { CreateBudgetModal } from "./CreateBudgetModal";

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
  const [budgets, setBudgets] = useState<MonthBudget[]>(INITIAL_BUDGETS);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleCreateBudget = (payload: Omit<MonthBudget, "id">) => {
    const newBudget: MonthBudget = {
      ...payload,
      id: crypto.randomUUID(),
    };

    setBudgets((prev) => [...prev, newBudget].sort((a, b) => a.date - b.date));
  };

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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {budgets.map((budget) => (
            <MonthlyBudgetCard key={budget.id} budget={budget} />
          ))}
        </div>
      </Card>

      <CreateBudgetModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateBudget}
        existingBudgetDates={budgets.map((b) => b.date)}
      />
    </>
  );
};
