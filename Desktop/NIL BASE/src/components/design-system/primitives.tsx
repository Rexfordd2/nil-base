import Link from "next/link";
import type { ReactNode } from "react";

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

const statusClassMap: Record<StatusTone, string> = {
  neutral: "nb-status-neutral",
  info: "nb-status-info",
  success: "nb-status-success",
  warning: "nb-status-warning",
  danger: "nb-status-danger",
};

export function NbCard({
  title,
  kicker,
  actions,
  children,
  className,
  tone = "shell",
}: {
  title?: string;
  kicker?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "shell" | "paper";
}) {
  return (
    <section className={cx(tone === "paper" ? "nb-paper" : "nb-panel", className)}>
      {(title || kicker || actions) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {kicker && <p className="nb-kicker">{kicker}</p>}
            {title && <h2 className="mt-1 text-[17px] font-semibold leading-tight">{title}</h2>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function NbStatusChip({
  label,
  tone = "neutral",
  mono = false,
}: {
  label: string;
  tone?: StatusTone;
  mono?: boolean;
}) {
  return (
    <span
      className={cx(
        "nb-status-chip",
        statusClassMap[tone],
        mono && "font-mono tracking-wide",
      )}
    >
      {label}
    </span>
  );
}

export function NbTabs({
  items,
  activeValue,
}: {
  items: Array<{ label: string; href: string; value: string; badge?: string }>;
  activeValue: string;
}) {
  return (
    <nav className="nb-tabs" aria-label="Section tabs">
      {items.map((item) => {
        const active = item.value === activeValue;
        return (
          <Link
            key={item.value}
            href={item.href}
            className={cx("nb-tab", active && "nb-tab-active")}
          >
            {item.label}
            {item.badge && <span className="nb-tab-badge">{item.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function NbEmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="nb-empty-state">
      <p className="text-sm font-semibold text-slate-100">{title}</p>
      <p className="mt-1 text-sm text-slate-400">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function NbDataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyState,
}: {
  columns: Array<{
    key: string;
    label: string;
    mono?: boolean;
    align?: "left" | "right";
    render: (row: T) => ReactNode;
  }>;
  rows: T[];
  getRowKey: (row: T) => string;
  emptyState?: ReactNode;
}) {
  if (rows.length === 0) {
    return <>{emptyState ?? <NbEmptyState title="No rows" message="No data available." />}</>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800/90">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="bg-slate-900/95">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={cx(
                  "px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400",
                  column.align === "right" && "text-right",
                  column.mono && "font-mono",
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 bg-slate-900/35">
          {rows.map((row) => (
            <tr key={getRowKey(row)} className="transition hover:bg-slate-900/90">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cx(
                    "px-3 py-2 text-slate-200",
                    column.align === "right" && "text-right",
                    column.mono && "font-mono text-xs tracking-wide text-slate-400",
                  )}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NbTimeline({
  items,
}: {
  items: Array<{
    id: string;
    title: string;
    detail?: string;
    meta?: string;
    tone?: StatusTone;
  }>;
}) {
  if (items.length === 0) {
    return <NbEmptyState title="No timeline entries" message="No activity has been logged yet." />;
  }

  return (
    <ol className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3">
          <span className={cx("nb-timeline-dot", statusClassMap[item.tone ?? "neutral"])} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100">{item.title}</p>
            {item.detail && <p className="text-sm text-slate-300">{item.detail}</p>}
            {item.meta && <p className="nb-mono mt-1">{item.meta}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function NbFileRow({
  filename,
  sizeLabel,
  versionLabel,
  state,
  href,
}: {
  filename: string;
  sizeLabel: string;
  versionLabel?: string;
  state: "ready" | "processing" | "needs-review";
  href?: string;
}) {
  const stateTone: Record<typeof state, StatusTone> = {
    ready: "success",
    processing: "info",
    "needs-review": "warning",
  };

  const content = (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-100">{filename}</p>
        <p className="nb-mono mt-0.5">
          {sizeLabel}
          {versionLabel ? ` / ${versionLabel}` : ""}
        </p>
      </div>
      <NbStatusChip label={state.replace("-", " ")} tone={stateTone[state]} />
    </div>
  );

  if (!href) return content;
  return <Link href={href}>{content}</Link>;
}

export function NbSidePanel({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <aside className={cx("nb-side-panel", className)} aria-label={title}>
      <div className="mb-4">
        <p className="nb-kicker text-slate-500">Assist panel</p>
        <h3 className="mt-1 text-sm font-semibold text-slate-100">{title}</h3>
        {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
      </div>
      {children}
    </aside>
  );
}

export function NbAICopilotPanel({
  caseId,
  suggestions,
}: {
  caseId: string;
  suggestions: Array<{
    id: string;
    label: string;
    detail: string;
    source: string;
  }>;
}) {
  return (
    <NbSidePanel
      title="AI assist sidecar"
      subtitle="Secondary drafting support. Operator judgment remains primary."
    >
      <p className="nb-mono mb-3">CASE/{caseId}</p>
      <ul className="space-y-3">
        {suggestions.map((item) => (
          <li key={item.id} className="rounded-md border border-slate-800/80 bg-slate-900/45 p-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
              {item.label}
            </p>
            <p className="mt-1 text-sm text-slate-200">{item.detail}</p>
            <p className="nb-mono mt-2">{item.source}</p>
          </li>
        ))}
      </ul>
    </NbSidePanel>
  );
}

export function NbWorkflowScreen({
  children,
  rightRail,
}: {
  children: ReactNode;
  rightRail?: ReactNode;
}) {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">{children}</div>
      {rightRail ? (
        <div className="hidden xl:block">
          <div className="sticky top-5">{rightRail}</div>
        </div>
      ) : null}
    </div>
  );
}
