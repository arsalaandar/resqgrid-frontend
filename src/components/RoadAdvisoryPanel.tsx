import { api } from "../lib/client";
import { formatDate } from "../lib/format";
import { useFetch } from "../lib/hooks";

type Status = "closed" | "restricted" | "conditional" | "allowed" | null;

interface RoadAdvisory {
  source: string;
  url: string;
  text: string | null;
  summary: {
    sections: { title: string; status: Status; sentences: string[] }[];
    general: string[];
    contacts: { place: string; numbers: { label: string; tel: string }[] }[];
  };
  plan_date: string | null;
  outdated: boolean;
  fetched_at: string | null;
  stale: boolean;
}

const BADGE: Record<Exclude<Status, null>, string> = {
  closed: "Closed or suspended",
  restricted: "Restrictions apply",
  conditional: "Allowed, with conditions",
  allowed: "Allowed",
};

const SHORT: Record<Exclude<Status, null>, string> = {
  closed: "Closed",
  restricted: "Restricted",
  conditional: "Conditional",
  allowed: "Allowed",
};

const ORDER: Record<Exclude<Status, null>, number> = { closed: 0, restricted: 1, conditional: 2, allowed: 3 };
const ROAD_LIKE = /\b(road|highway|NHW?)\b|NH-?\s?\d+/i;

/* One request shared by the hero chips and the table, kept for a minute. */
let cached: { at: number; promise: Promise<RoadAdvisory> } | null = null;

function loadRoadAdvisory(): Promise<RoadAdvisory> {
  const now = Date.now();
  if (cached && now - cached.at <= 60_000) return cached.promise;
  const promise = api<RoadAdvisory>("/api/v1/public/road-advisory", { auth: false });
  cached = { at: now, promise };
  promise.catch(() => {
    if (cached?.promise === promise) cached = null;
  });
  return promise;
}

export function useRoadAdvisory() {
  return useFetch(loadRoadAdvisory, []);
}

function planLabel(plan: string | null): string | null {
  if (!plan) return null;
  return new Date(plan + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

/* A short row for the hero: the roads whose text says closed, restricted or conditional. */
export function RoadStatusChips() {
  const { data } = useRoadAdvisory();
  if (!data || !data.text || data.summary.sections.length === 0) return null;

  if (data.outdated) {
    return (
      <div className="roadchips" aria-label="Road status">
        <span className="roadchips-label">Road status</span>
        <span className="roadchip is-old">The road advisory is for an earlier date. Check before you travel.</span>
        <a className="roadchips-link" href="#road-advisory">
          Details
        </a>
      </div>
    );
  }

  const roads = data.summary.sections
    .filter((s): s is typeof s & { status: Exclude<Status, null> } => s.status !== null && ROAD_LIKE.test(s.title))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  if (roads.length === 0) return null;

  return (
    <div className="roadchips" aria-label="Road status">
      <span className="roadchips-label">Road status{planLabel(data.plan_date) ? ` · plan for ${planLabel(data.plan_date)}` : ""}</span>
      <ul>
        {roads.slice(0, 4).map((s) => (
          <li key={s.title} className={`roadchip is-${s.status}`}>
            <span className="roadchip-dot" aria-hidden="true" />
            <span className="roadchip-name">{s.title}</span>: {SHORT[s.status]}
          </li>
        ))}
      </ul>
      <a className="roadchips-link" href="#road-advisory">
        All roads and details
      </a>
    </div>
  );
}

function PhoneIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

/* Sentences and numbers are copied word for word from the Traffic Police advisory. */
export function RoadAdvisoryPanel() {
  const { data } = useRoadAdvisory();
  if (!data || !data.text) return null;

  const { sections, general, contacts } = data.summary;
  const plan = planLabel(data.plan_date);

  return (
    <section className="roadadv" id="road-advisory" aria-labelledby="road-h">
      <div className="roadadv-head">
        <div>
          <h2 id="road-h" className="roadadv-title">
            Road and traffic advisory
          </h2>
          <p className="roadadv-meta">
            Copied from {data.source}, word for word. Not issued by ResQGrid.
            {plan && ` Plan for ${plan}.`}
            {data.fetched_at && ` Fetched ${formatDate(data.fetched_at)}.`}
          </p>
        </div>
        <a className="roadadv-pdf" href={data.url} target="_blank" rel="noopener noreferrer">
          Open the original PDF
        </a>
      </div>

      {data.outdated && (
        <p className="roadadv-warn" role="alert">
          This advisory is for an earlier date and may be out of date. Confirm the current road status with the
          traffic control units.
        </p>
      )}
      {data.stale && !data.outdated && (
        <p className="roadadv-warn" role="status">
          The latest check of the source failed, so this may be out of date.
        </p>
      )}

      {sections.length > 0 && (
        <div className="roadadv-table">
          {sections.map((s) => (
            <details key={s.title} className={"roadadv-row" + (s.status ? ` is-${s.status}` : "")}>
              <summary>
                <span className="roadadv-name">{s.title}</span>
                <span className="roadadv-badgecell">
                  {s.status && <span className={`roadadv-badge is-${s.status}`}>{BADGE[s.status]}</span>}
                </span>
                <span className="roadadv-first">{s.sentences[0]}</span>
                <span className="roadadv-chev" aria-hidden="true">
                  ▾
                </span>
              </summary>
              <div className="roadadv-more">
                {s.sentences.map((t) => (
                  <p key={t}>{t}</p>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}

      <div className="roadadv-units" id="traffic-control-units">
        <h3>Traffic control units</h3>
        {contacts.length > 0 ? (
          <>
            <p className="roadadv-unitsub">Call before you travel. Numbers are copied from the advisory.</p>
            <ul className="roadadv-unitgrid">
              {contacts.map((c) => (
                <li key={c.place} className="roadadv-unit">
                  <b>{c.place}</b>
                  <span className="roadadv-calls">
                    {c.numbers.map((n) => (
                      <a key={n.tel} className="roadadv-call" href={`tel:${n.tel}`}>
                        <PhoneIcon />
                        {n.label}
                      </a>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="roadadv-unitsub">
            No control unit numbers could be read from this advisory. See the{" "}
            <a href={data.url} target="_blank" rel="noopener noreferrer">
              original PDF
            </a>
            .
          </p>
        )}
      </div>

      {general.length > 0 && (
        <details className="roadadv-extra">
          <summary>General notes in this advisory ({general.length})</summary>
          <ul>
            {general.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </details>
      )}

      <details className="roadadv-extra" open={sections.length === 0}>
        <summary>Read the full advisory</summary>
        <div className="roadadv-text">{data.text}</div>
      </details>

      <p className="roadadv-foot">
        Each label comes only from the words in that road's own text. A road that is not listed may simply not be
        covered today. Always confirm the road status with the traffic control unit before you travel.
      </p>
    </section>
  );
}