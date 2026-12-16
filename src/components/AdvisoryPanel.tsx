import { useState } from "react";
import { api } from "../lib/client";
import { formatDate } from "../lib/format";
import { useFetch } from "../lib/hooks";

interface Advisories {
  source: string;
  updated_at: string | null;
  stale: boolean;
  items: { id: number; title: string; districts: string[]; published_at: string; url: string }[];
}

/* Alerts are copied from the public NDMA SACHET feed and shown as issued. */
export function AdvisoryPanel() {
  const { data } = useFetch(() => api<Advisories>("/api/v1/public/advisories", { auth: false }), []);
  const [paused, setPaused] = useState(false);
  const [showAll, setShowAll] = useState(false);
  if (!data) return null; // the backend has no feed yet, or it could not be reached

  const items = data.items;
  const characters = items.reduce((sum, a) => sum + a.title.length + 30, 0);
  const seconds = Math.max(30, Math.round(characters / 12));

  return (
    <section aria-label="Recent alerts for Jammu and Kashmir">
      <div className={"ticker" + (paused ? " is-paused" : "")} role="region" aria-label="Active alerts">
        <span className="ticker-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.7 21a1.94 1.94 0 0 1-3.4 0" />
          </svg>
          J&amp;K alerts
        </span>

        <div className="ticker-viewport">
          <span className="ticker-fade left" aria-hidden="true" />
          <span className="ticker-fade right" aria-hidden="true" />
          {items.length === 0 ? (
            <div className="ticker-track" style={{ animation: "none" }}>
              <span>No alerts naming J&amp;K districts in the last 48 hours.</span>
            </div>
          ) : (
            <div className="ticker-track" style={{ animationDuration: `${seconds}s` }}>
              {[0, 1].map((copy) => (
                <div key={copy} className="ticker-group" aria-hidden={copy === 1}>
                  {items.map((a) => (
                    <span key={a.id}>
                      <b>{formatDate(a.published_at)}</b>
                      <a href={a.url} target="_blank" rel="noopener noreferrer" tabIndex={copy === 1 ? -1 : undefined}>
                        {a.title}
                      </a>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="ticker-controls">
            <button
              type="button"
              className="ticker-btn"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
              aria-label={paused ? "Resume scrolling alerts" : "Pause scrolling alerts"}
            >
              {paused ? "▶" : "❚❚"}
            </button>
          </div>
        )}
      </div>

      <div className="ticker-meta">
        <span>
          Source: {data.source}, shown as issued. Not issued by ResQGrid, and it may be incomplete. In danger, call 112.
          {data.stale && " The latest check of the source failed, so these may be out of date."}
        </span>
        {items.length > 1 && (
          <button type="button" className="ticker-more" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Hide alerts" : `All ${items.length} alerts`}
          </button>
        )}
      </div>

      {showAll && (
        <div className="adv-all">
          <ul className="advisories-list">
            {items.map((a) => (
              <li key={a.id}>
                <span className="advisories-when">{formatDate(a.published_at)}</span>
                <span className="advisories-text">{a.title}</span>
                <a href={a.url} target="_blank" rel="noopener noreferrer">
                  Original alert
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}