import { Card } from "./ui/Card";
import { SummaryMetric } from "./ui/SummaryMetric";

interface RecurringPayment {
  id: string;
  title: string;
  amount: number;
  cadence: "Monthly" | "Bi-Weekly" | "Annual";
  category: string;
}

const SAMPLE_PAYMENTS: RecurringPayment[] = [
  {
    id: "1",
    title: "Fiber Internet",
    amount: 85.0,
    cadence: "Monthly",
    category: "Utilities",
  },
  {
    id: "2",
    title: "Gym Membership",
    amount: 45.0,
    cadence: "Monthly",
    category: "Fitness",
  },
  {
    id: "3",
    title: "Cloud Backup Storage",
    amount: 12.5,
    cadence: "Monthly",
    category: "Homelab",
  },
];

export const RecurringPaymentsSection = () => {
  const handleAdd = () => {
    alert("Add Recurring Payment modal/drawer will open here.");
  };

  return (
    <Card
      title="Recurring Commitments"
      subtitle="Fixed recurring expenses across your time horizon"
      action={
        <button
          onClick={handleAdd}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors cursor-pointer"
        >
          <span className="text-sm font-bold">+</span>
          <span>Add Payment</span>
        </button>
      }
    >
      <SummaryMetric label="hello" value={21}></SummaryMetric>
      <div className="divide-y divide-slate-100">
        {SAMPLE_PAYMENTS.map((payment) => (
          <div
            key={payment.id}
            className="py-3 flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                {payment.title.charAt(0)}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {payment.title}
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                    {payment.cadence}
                  </span>
                  <span className="text-[10px] text-slate-400">•</span>
                  <span className="text-xs text-slate-400">
                    {payment.category}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <p className="text-sm font-semibold text-slate-900">
                ${payment.amount.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">per cycle</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};
