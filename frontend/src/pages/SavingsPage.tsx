// The purpose of this file is to render the placeholder Savings page until Phase 4 is implemented.

export const SavingsPage = () => {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight leading-tight">
          Savings.
        </h1>
        <p className="text-xs sm:text-sm text-text-muted">
          Goals and steady progress over time
        </p>
      </header>

      <main>
        <section className="bg-surface border border-border rounded-xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <h2 className="text-xl sm:text-2xl font-semibold text-text tracking-tight">
            Savings Goals
          </h2>
          <p className="text-sm text-text-muted max-w-md">
            Target amounts, deposits, withdrawals, and recurring savings
            transfers will live here so you can monitor each goal clearly.
          </p>
          <span className="px-3 py-1 rounded-md bg-accent-soft border border-accent-border font-mono uppercase tracking-widest text-xs font-medium text-accent-text">
            Coming in Phase 4
          </span>
        </section>
      </main>
    </div>
  );
};

export default SavingsPage;
