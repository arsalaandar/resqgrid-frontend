import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { STATUS_LABEL } from "../lib/format";

export function Field({
  label,
  hint,
  children,
  wide,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={"field" + (wide ? " field-wide" : "")}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="note note-error" role="alert">
      {message}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="note note-ok" role="status">
      {children}
    </p>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    {
      DRAFT: "muted",
      REPORTED: "alert",
      ACKNOWLEDGED: "plain",
      IN_PROGRESS: "warn",
      RESOLVED: "ok",
    }[status] ?? "plain";
  return <span className={`badge badge-${tone}`}>{STATUS_LABEL[status] ?? status}</span>;
}

/* ---------- severity: five steps that grow, like a contour stack ---------- */

const FALLBACK_LEVELS = ["L0.5", "L1", "L1.5", "L2", "L3"];

export function SeverityScale({
  value,
  onChange,
  levels = FALLBACK_LEVELS,
}: {
  value: string;
  onChange: (v: string) => void;
  levels?: string[];
}) {
  return (
    <div role="radiogroup" aria-label="Severity level" className="scale">
      {levels.map((lv, i) => (
        <label
          key={lv}
          className={"scale-step" + (value === lv ? " is-on" : "")}
          style={{ "--h": `${20 + i * 11}px`, "--c": `var(--sev-${i})` } as CSSProperties}
        >
          <input type="radio" name="severity" value={lv} checked={value === lv} onChange={() => onChange(lv)} />
          <span className="scale-bar" aria-hidden="true" />
          <span className="scale-label">{lv}</span>
        </label>
      ))}
    </div>
  );
}

export function SeverityMark({ level, levels = FALLBACK_LEVELS }: { level: string | null; levels?: string[] }) {
  if (!level) return <span className="muted">Not set</span>;
  const idx = Math.max(0, levels.indexOf(level));
  return (
    <span className="mark" title={`Severity ${level}`}>
      <span className="mark-bars" aria-hidden="true">
        {levels.map((_, i) => (
          <i key={i} style={i <= idx ? ({ background: `var(--sev-${idx})`, height: `${6 + i * 3}px` } as CSSProperties) : { height: `${6 + i * 3}px` }} />
        ))}
      </span>
      <span>{level}</span>
    </span>
  );
}

export function Stepper({ step }: { step: 1 | 2 }) {
  return (
    <ol className="stepper" aria-label="Progress">
      <li className={step === 1 ? "is-current" : "is-done"} aria-current={step === 1 ? "step" : undefined}>
        <span className="stepper-dot">1</span> Describe the incident
      </li>
      <li className={step === 2 ? "is-current" : ""} aria-current={step === 2 ? "step" : undefined}>
        <span className="stepper-dot">2</span> Add photos
      </li>
    </ol>
  );
}

/* ---------- slide-over panel ---------- */

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [onClose]);

  return (
    <div className="drawer-root">
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="drawer-head">
          <h2>{title}</h2>
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </div>
  );
}

export function Pager({
  offset,
  limit,
  count,
  total,
  onChange,
}: {
  offset: number;
  limit: number;
  count: number;
  total?: number;
  onChange: (offset: number) => void;
}) {
  const hasNext = total !== undefined ? offset + limit < total : count === limit;
  const from = count === 0 ? 0 : offset + 1;
  const to = offset + count;
  return (
    <div className="pager">
      <span className="muted">{total !== undefined ? `Showing ${from} to ${to} of ${total}` : `Showing ${from} to ${to}`}</span>
      <div className="pager-buttons">
        <button type="button" className="btn btn-quiet" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          Previous
        </button>
        <button type="button" className="btn btn-quiet" disabled={!hasNext} onClick={() => onChange(offset + limit)}>
          Next
        </button>
      </div>
    </div>
  );
}
