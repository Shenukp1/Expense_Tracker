interface CardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}

export const Card = ({ title, subtitle, children, action }: CardProps) => {
  return (
    <section className="bg-ivory rounded-2xl border border-sand p-5">
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-sand">
          <div className="flex flex-col gap-0.5">
            {title && (
              <h2 className="font-serif text-lg font-medium text-ink">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-xs text-stone-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={title || action ? "pt-4" : ""}>{children}</div>
    </section>
  );
};
