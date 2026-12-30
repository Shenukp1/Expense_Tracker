// The purpose of this file is to render the placeholder Savings page until Phase 4 is implemented.

export const SavingsPage = () => {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          Savings.
        </h1>
        <p className="text-xs sm:text-sm text-stone-muted">
          Goals and steady progress over time
        </p>
      </header>

      <main>
        <section className="bg-ivory border border-sand rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
            Coming in Phase 4
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-ink tracking-tight">
            Savings Goals
          </h2>
          <p className="text-sm text-stone-muted max-w-md">
            Target amounts, deposits, withdrawals, and recurring savings
            transfers will live here so you can monitor each goal clearly.
          </p>
        </section>
      </main>
    </div>
  );
};

export default SavingsPage;
