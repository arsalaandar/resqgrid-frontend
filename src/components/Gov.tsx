import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../lib/hooks";

/* ---------- logo ---------- */

export function Seal({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="ResQGrid logo">
      <circle cx="32" cy="32" r="30" fill="#10294a" stroke="#d4a72c" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="20" fill="#1e4478" />
      <path d="M18 38l7.5-10 5 6.5 3.5-4.5 6.5 8z" fill="#0b1a30" stroke="#ffffff" strokeWidth="1.4" />
      <path d="M20 41.5q6 3.2 12 0t12 0" fill="none" stroke="#d4a72c" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- top strip ---------- */

export function GovBanner() {
  return (
    <div className="gov-banner">
      <div className="gov-banner-inner">
        <p>
          <b>Demonstration project.</b> Not affiliated with any government body. In an emergency, call 112.
        </p>
        <div className="gov-banner-tools">
          <span>Emergency 112</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- masthead ---------- */

export function Masthead({ title = "ResQGrid" }: { title?: string }) {
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <Link to="/" className="brand" aria-label="ResQGrid home">
          <Seal className="seal" />
          <span className="brand-copy">
            <span className="brand-title">{title}</span>
            <span className="brand-sub">Disaster incident reporting &amp; response</span>
          </span>
        </Link>
        <div className="hotline">
          <div>
            <p>
              Life-threatening emergency?
              <span>Free call, 24 hours</span>
            </p>
          </div>
          <div className="hotline-num">112</div>
        </div>
      </div>
    </header>
  );
}

/* ---------- official sources ----------
 * We link to the official bodies. We do not copy or imitate their advisories. */

const SOURCES = [
  { name: "IMD weather warnings", href: "https://mausam.imd.gov.in" },
  { name: "NDMA SACHET alerts", href: "https://sachet.ndma.gov.in" },
  { name: "J&K Disaster Management dept.", href: "https://dmrrr.jk.gov.in" },
  { name: "J&K SDMA", href: "https://jksdma.jk.gov.in" },
];

export function OfficialSources() {
  return (
    <nav className="sources" aria-label="Official advisory sources">
      <span className="sources-label">Official alerts and advisories</span>
      <ul>
        {SOURCES.map((s) => (
          <li key={s.href}>
            <a href={s.href} target="_blank" rel="noopener noreferrer">
              {s.name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ---------- footer ---------- */

export function GovFooter() {
  const session = useSession();
  return (
    <footer className="foot">
      <div className="foot-grid">
        <div className="foot-about">
          <Link to="/" className="brand" style={{ color: "#fff" }}>
            <Seal className="seal seal-sm" />
            <span className="brand-copy">
              <span className="brand-title" style={{ fontSize: "1.2rem", color: "#fff" }}>
                ResQGrid
              </span>
              <span className="brand-sub" style={{ color: "var(--navy-200)" }}>
                Disaster incident reporting &amp; response
              </span>
            </span>
          </Link>
          <p>
            Reports go to the officials assigned to the district and tehsil, and are tracked to
            resolution. Photos are taken in the app and stamped with place and time.
          </p>
        </div>

        <div>
          <h3>Citizens</h3>
          <ul>
            {session ? (
              <>
                <li>
                  <Link to="/report/new">Report an incident</Link>
                </li>
                {(session.role === "CITIZEN" || session.role === "OFFICIAL") && (
                  <li>
                    <Link to="/reports">My reports</Link>
                  </li>
                )}
                {session.role === "OFFICIAL" && (
                  <li>
                    <Link to="/assigned">Assigned to me</Link>
                  </li>
                )}
              </>
            ) : (
              <li>
                <Link to="/login">Sign in to report</Link>
              </li>
            )}
          </ul>
        </div>

        <div>
          <h3>Staff</h3>
          <ul>
            {(session?.role === "ADMIN" || session?.role === "SUPER_ADMIN") && (
              <li>
                <Link to="/admin/incidents">All incidents</Link>
              </li>
            )}
            <li>
              <Link to="/login">Staff sign-in</Link>
            </li>
          </ul>
        </div>

        <div>
          <h3>Emergency numbers</h3>
          <ul>
            <li>Emergency 112</li>
            <li>Ambulance 108</li>
            <li>Fire 101</li>
            <li>Police 100</li>
          </ul>
        </div>
      </div>
      <div className="foot-sources">
        <h3>Official alerts and advisories</h3>
        <ul>
          {SOURCES.map((s) => (
            <li key={s.href}>
              <a href={s.href} target="_blank" rel="noopener noreferrer">
                {s.name}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="foot-bottom">
        <div className="foot-bottom-inner">
          <p style={{ margin: 0 }}>ResQGrid, a portfolio project by Arsalaan.</p>
          <ul>
            <li>
              <Link to="/privacy">Privacy</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="foot-disclaimer">
        This is a demonstration project and is not an official government service. For emergencies call 112.
      </div>
    </footer>
  );
}

/* ---------- full chrome wrapper for public pages ---------- */

export function PublicChrome({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <GovBanner />
      <Masthead />
      {children}
      <GovFooter />
    </div>
  );
}