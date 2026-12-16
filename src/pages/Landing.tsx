import { Link } from "react-router-dom";
import { PublicChrome } from "../components/Gov";
import { AdvisoryPanel } from "../components/AdvisoryPanel";
import { RoadAdvisoryPanel, RoadStatusChips } from "../components/RoadAdvisoryPanel";
import { api } from "../lib/client";
import { formatDate } from "../lib/format";
import { useFetch } from "../lib/hooks";
import { useSession } from "../lib/hooks";
import { HOME } from "../components/Shell";

interface Stats {
  total: number;
  resolved: number;
  in_progress: number;
  districts: number;
  recent: { id: number; category: string | null; district: string | null; tehsil: string | null; status: string; created_at: string }[];
}

const STATUS_SHORT: Record<string, string> = {
  REPORTED: "Reported",
  ACKNOWLEDGED: "Acknowledged",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
};

export default function LandingPage() {
  const session = useSession();
  const { data: stats } = useFetch(() => api<Stats>("/api/v1/public/stats", { auth: false }), []);
  const recent = stats?.recent ?? [];

  return (
    <PublicChrome>
      <AdvisoryPanel />

      {/* ---------- hero ---------- */}
      <section className="hero">
        <div className="hero-inner">
          <div>
            <p className="hero-badge">Citizen incident reporting (demo)</p>
            <h1>
              Report a disaster incident <em>where you are</em>
            </h1>
            <p className="hero-lead">
              Flood, fire, landslide, avalanche or structural damage: file a verified report in
              minutes. It reaches the field officials assigned to your district and tehsil, and is
              tracked until it is resolved by the assigned officials.
            </p>
            <div className="hero-ctas">
              {session ? (
                <Link to={HOME[session.role]} className="btn btn-emergency">
                  Go to my console
                </Link>
              ) : (
                <>
                  <Link to="/report/new" className="btn btn-emergency">
                    Report an incident
                  </Link>
                  <Link to="/login" className="btn btn-ghost">
                    Official / administrator sign-in
                  </Link>
                </>
              )}
            </div>
            <ul className="hero-points">
              <li>OTP sign-in with your mobile</li>
              <li>Photo-verified reports</li>
              <li>Offline drafts saved</li>
              <li>Voice notes supported</li>
            </ul>
            <RoadStatusChips />
          </div>

          <aside className="emergency-card" aria-label="Emergency numbers">
            <h2>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.7 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              Life-threatening emergency?
            </h2>
            <p className="emergency-num">112</p>
            <p className="emergency-sub">Free call · 24 hours · interpretation available</p>
            <ul>
              <li>Medical ambulance 108</li>
              <li>Fire &amp; emergency 101</li>
              <li>Police 100</li>
            </ul>
            <p className="emergency-note">
              For non-urgent reports use the online form. Reports are reviewed by the assigned
              officials; do not rely on it for emergencies.
            </p>
          </aside>
        </div>
      </section>

      {/* ---------- road and traffic advisory ---------- */}
      <RoadAdvisoryPanel />

      {/* ---------- quick actions ---------- */}
      <section className="actions" aria-labelledby="qa-h">
        <p className="kicker">Citizen services</p>
        <h2 id="qa-h" style={{ fontSize: "1.6rem", margin: 0 }}>
          What do you need to do?
        </h2>
        <div className="actions-grid">
          <Link to="/report/new" className="action-card">
            <span className="action-icon" style={{ background: "var(--red)" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.7 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
            </span>
            <span className="action-title">Report an incident</span>
            <span className="action-desc">
              Describe what happened, where and when, then add 3–10 camera photos so officials can
              verify it.
            </span>
            <span className="action-cta">Start a report →</span>
          </Link>
          <Link to={session ? "/reports" : "/login"} className="action-card">
            <span className="action-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6" />
                <path d="m9 15 2 2 4-4" />
              </svg>
            </span>
            <span className="action-title">My reports &amp; drafts</span>
            <span className="action-desc">
              Continue a draft, add its photos later, and follow every report's status and official
              notes.
            </span>
            <span className="action-cta">View my reports →</span>
          </Link>
          <Link to={session ? (session.role === "CITIZEN" ? "/reports" : "/assigned") : "/login"} className="action-card">
            <span className="action-icon" style={{ background: "var(--teal)" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="m16 11 2 2 4-4" />
              </svg>
            </span>
            <span className="action-title">Officials' console</span>
            <span className="action-desc">
              Assigned incidents in your district and tehsil: acknowledge, start work, resolve, and
              keep notes.
            </span>
            <span className="action-cta">Open console →</span>
          </Link>
          <Link to={session && session.role !== "CITIZEN" ? "/admin/incidents" : "/login"} className="action-card">
            <span className="action-icon" style={{ background: "var(--navy-900)" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 3v16a2 2 0 0 0 2 2h16" />
                <path d="m7 13 3-3 4 4 5-5" />
              </svg>
            </span>
            <span className="action-title">Administration</span>
            <span className="action-desc">
              Every incident across the region with filters, plus account management for officials
              and administrators.
            </span>
            <span className="action-cta">Open admin →</span>
          </Link>
        </div>
      </section>

      {/* ---------- stats (shown only when the backend provides them) ---------- */}
      {stats && (
        <section className="statsband" aria-label="Service statistics">
          <div className="statsband-inner">
            <div className="stat">
              <b>{stats.total}</b>
              <span>Incidents reported</span>
            </div>
            <div className="stat">
              <b>{stats.resolved}</b>
              <span>Resolved</span>
            </div>
            <div className="stat">
              <b>{stats.in_progress}</b>
              <span>In response</span>
            </div>
            <div className="stat">
              <b>{stats.districts}</b>
              <span>Districts with assigned officials</span>
            </div>
          </div>
        </section>
      )}

      {/* ---------- how it works ---------- */}
      <section className="steps" aria-labelledby="how-h">
        <p className="kicker">How it works</p>
        <h2 id="how-h" style={{ fontSize: "1.6rem", margin: 0 }}>
          From your phone to the responding official
        </h2>
        <ol className="steps-grid">
          <li>
            <b>Sign in with your mobile</b>
            <p>Citizens get a one-time code on their mobile. No password needed.</p>
          </li>
          <li>
            <b>Report and photograph</b>
            <p>
              Describe the incident, drop a pin, and add 3–10 photos taken in the app so each one is
              stamped with where and when it was taken. Finish later if you must.
            </p>
          </li>
          <li>
            <b>Tracked to resolution</b>
            <p>
              The report goes to the official assigned to the district and tehsil. You can follow its
              status and the officials' notes.
            </p>
          </li>
        </ol>
      </section>

      {/* ---------- public log (shown only when there is something to show) ---------- */}
      {recent.length > 0 && (
        <section className="publog" aria-labelledby="log-h">
          <p className="kicker">Transparency</p>
          <h2 id="log-h" style={{ fontSize: "1.6rem", margin: 0 }}>
            Recently reported incidents
          </h2>
          <p className="muted" style={{ margin: "0.4rem 0 0" }}>
            A summary of the latest reports at tehsil level. Names, phone numbers and exact locations
            are never shown.
          </p>
          <div className="publog-table">
            <div className="publog-row head" aria-hidden="true">
              <span>Incident</span>
              <span>Place</span>
              <span>Reported</span>
              <span>Status</span>
            </div>
            {recent.map((r) => (
              <div className="publog-row" key={r.id}>
                <span>
                  <strong>{r.category ?? "Uncategorised"}</strong>
                </span>
                <span>
                  {r.tehsil}, {r.district}
                </span>
                <span className="when">{formatDate(r.created_at)}</span>
                <span>
                  <span className={`badge ${r.status === "RESOLVED" ? "badge-ok" : r.status === "REPORTED" ? "badge-alert" : "badge-plain"}`}>
                    {STATUS_SHORT[r.status] ?? r.status}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ---------- demo access (dev server on the built-in demo backend only) ---------- */}
      {__DEMO_MODE__ && (
        <section className="demo-access" aria-labelledby="demo-h">
          <p className="kicker">Demonstration build</p>
          <h2 id="demo-h" style={{ fontSize: "1.6rem", margin: 0 }}>
            Try each role
          </h2>
          <p className="muted" style={{ margin: "0.4rem 0 0", maxWidth: "70ch" }}>
            This runs on a built-in demo backend. Sign in with any of the accounts below, or as a
            citizen with any mobile number and any 6-digit code.
          </p>
          <div className="demo-grid">
            <div className="demo-card">
              <span className="demo-role">Citizen</span>
              <p className="demo-cred">
                Any mobile number, e.g. <code>+91 98765 43210</code> · any 6-digit code signs you in.
              </p>
              <p className="demo-what">Report incidents, add photos, follow status.</p>
            </div>
            <div className="demo-card">
              <span className="demo-role">Field official</span>
              <p className="demo-cred">
                <code>+91 90000 00101</code> · password <code>official-demo-123</code>
              </p>
              <p className="demo-what">Tehsildar, Srinagar North: assigned incidents, work panel.</p>
            </div>
            <div className="demo-card">
              <span className="demo-role">Administrator</span>
              <p className="demo-cred">
                <code>+91 90000 00102</code> · password <code>admin-demo-123</code>
              </p>
              <p className="demo-what">
                All incidents with filters. Super admin <code>+91 90000 00103</code> ·{" "}
                <code>super-demo-123</code> manages all accounts.
              </p>
            </div>
          </div>
        </section>
      )}
    </PublicChrome>
  );
}