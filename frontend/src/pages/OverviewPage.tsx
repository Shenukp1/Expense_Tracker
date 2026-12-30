// The purpose of this file is to render the placeholder Overview page until Phase 5 connects live data.

export const OverviewPage = () => {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          Overview.
        </h1>
        <p className="text-xs sm:text-sm text-stone-muted">
          Monthly cash flow, upcoming commitments, and savings at a glance
        </p>
      </header>

      <main>
        <section className="bg-ivory border border-sand rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
            Coming in Phase 5
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
            Cash-Flow Overview
          </h2>
          <p className="text-sm text-stone-muted max-w-md">
            Your net monthly cash flow, spending breakdown, upcoming due items,
            and savings progress will come together here once budgets, recurring
            commitments, and goals are connected.
          </p>
        </section>
      </main>
    </div>
  );
};

export default OverviewPage;
