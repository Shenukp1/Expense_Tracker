interface SummaryMetricProps {
  label: string;
  value: number;
}

export const SummaryMetric = ({ label, value }: SummaryMetricProps) => {
  return (
    <div className="flex flex-col bg-white border border-slate-200 rounded-xl p-4">
      <span>
        <span>{label}</span>
        <span>{value}</span>
      </span>
    </div>
  );
};
