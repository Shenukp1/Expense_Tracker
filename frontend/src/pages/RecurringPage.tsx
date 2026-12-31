// The purpose of this file is to render the placeholder Recurring page until Phase 3 is implemented.

export const RecurringPage = () => {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
          Recurring.
        </h1>
        <p className="text-xs sm:text-sm text-text-muted">
          Fixed commitments across your monthly horizon
        </p>
      </header>

      <main>
        <section className="bg-surface border border-border rounded-xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <h2 className="text-xl sm:text-2xl font-semibold text-text tracking-tight">
            Recurring Commitments &amp; Income
          </h2>
          <p className="text-sm text-text-muted max-w-md">
            Fixed bills, subscriptions, income streams, and scheduled payments
            will live here so you can track due dates, arrears, and paid status
            alongside your budgets.
          </p>
          <span className="px-3 py-1 rounded-md bg-accent-soft border border-accent-border font-mono uppercase tracking-widest text-xs font-medium text-accent-text">
            Coming in Phase 3
          </span>
        </section>
      </main>
    </div>
  );
};

export default RecurringPage;
