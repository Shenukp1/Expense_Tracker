interface CardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}

export const Card = ({ title, subtitle, children, action }: CardProps) => {
  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 transition-all">
      {(title || action) && (
        <header className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-slate-800">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 pt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div>{action}</div>}
        </header>
      )}
      <div className={title || action ? "pt-4" : ""}>{children}</div>
    </section>
  );
};
