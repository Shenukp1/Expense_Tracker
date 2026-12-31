// The purpose of this file is to render the placeholder Overview page until Phase 5 connects live data.

export const OverviewPage = () => {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
          Overview.
        </h1>
        <p className="text-xs sm:text-sm text-text-muted">
          Monthly cash flow, upcoming commitments, and savings at a glance
        </p>
      </header>

      <main>
        <section className="bg-surface border border-border rounded-xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <h2 className="text-xl sm:text-2xl font-semibold text-text tracking-tight">
            Cash-Flow Overview
          </h2>
          <p className="text-sm text-text-muted max-w-md">
            Your net monthly cash flow, spending breakdown, upcoming due items,
            and savings progress will come together here once budgets, recurring
            commitments, and goals are connected.
          </p>
          <span className="px-3 py-1 rounded-md bg-accent-soft border border-accent-border font-mono uppercase tracking-widest text-xs font-medium text-accent-text">
            Coming in Phase 5
          </span>
        </section>
      </main>
    </div>
  );
};

export default OverviewPage;
