// The purpose of this file is to render the placeholder Recurring page until Phase 3 is implemented.

export const RecurringPage = () => {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          Recurring.
        </h1>
        <p className="text-xs sm:text-sm text-stone-muted">
          Fixed commitments across your monthly horizon
        </p>
      </header>

      <main>
        <section className="bg-ivory border border-sand rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
            Coming in Phase 3
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
            Recurring Commitments &amp; Income
          </h2>
          <p className="text-sm text-stone-muted max-w-md">
            Fixed bills, subscriptions, income streams, and scheduled payments
            will live here so you can track due dates, arrears, and paid status
            alongside your budgets.
          </p>
        </section>
      </main>
    </div>
  );
};

export default RecurringPage;
