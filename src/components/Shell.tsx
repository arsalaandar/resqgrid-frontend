import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { PendingBanner } from "./PendingBanner";
import { GovBanner, Masthead, GovFooter } from "./Gov";
import { signOut } from "../lib/client";
import { useNewReports } from "../lib/alerts";
import { ROLE_LABEL } from "../lib/format";
import { useSession, useSlowServer } from "../lib/hooks";
import type { Role } from "../lib/types";

const LINKS: Record<Role, { to: string; label: string }[]> = {
  CITIZEN: [
    { to: "/reports", label: "My reports" },
    { to: "/report/new", label: "Report an incident" },
  ],
  OFFICIAL: [
    { to: "/assigned", label: "Assigned to me" },
    { to: "/reports", label: "My reports" },
    { to: "/report/new", label: "Report an incident" },
  ],
  ADMIN: [
    { to: "/admin/incidents", label: "All incidents" },
    { to: "/admin/accounts", label: "Accounts" },
  ],
  SUPER_ADMIN: [
    { to: "/admin/incidents", label: "All incidents" },
    { to: "/admin/accounts", label: "Accounts" },
  ],
};

export const HOME: Record<Role, string> = {
  CITIZEN: "/reports",
  OFFICIAL: "/assigned",
  ADMIN: "/admin/incidents",
  SUPER_ADMIN: "/admin/incidents",
};

export function RequireAuth() {
  const session = useSession();
  const location = useLocation();
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (session.mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}

export function RoleGate({ roles, children }: { roles: Role[]; children: JSX.Element }) {
  const session = useSession();
  if (!session) return null;
  return roles.includes(session.role) ? children : <Navigate to={HOME[session.role]} replace />;
}

export function Shell() {
  const session = useSession();
  const slow = useSlowServer();
  const navigate = useNavigate();
  const isOfficial = session?.role === "OFFICIAL";
  const alerts = useNewReports(isOfficial);
  if (!session) return null;

  async function leave() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app" style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <GovBanner />
      <Masthead />
      <div className="govbar">
        <div className="govbar-inner">
          <nav aria-label="Main" className="nav">
            {LINKS[session.role].map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => "nav-link" + (isActive ? " is-active" : "")}>
                {l.label}
                {isOfficial && l.to === "/assigned" && alerts.count > 0 && (
                  <span className="nav-badge" aria-label={`${alerts.count} new reports waiting`}>
                    {alerts.count > 99 ? "99+" : alerts.count}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="who">
            {isOfficial && (
              <button
                type="button"
                className={"alert-bell" + (alerts.sound ? " is-on" : "")}
                aria-pressed={alerts.sound}
                aria-label={alerts.sound ? "Sound for new reports is on. Turn it off" : "Sound for new reports is off. Turn it on"}
                title={alerts.sound ? "Sound on. Click to turn off" : "Sound off. Click to turn on"}
                onClick={() => alerts.setSound(!alerts.sound)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill={alerts.sound ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.7 21a2 2 0 0 1-3.4 0" />
                  {!alerts.sound && <path d="M3 3l18 18" />}
                </svg>
              </button>
            )}
            <span className="who-role">
              {session.designation || ROLE_LABEL[session.role]}
              {session.assignedTehsil ? (
                <>
                  <br />
                  {session.assignedTehsil}, {session.assignedDistrict}
                </>
              ) : null}
            </span>
            <button type="button" className="btn btn-inverse" onClick={leave}>
              Sign out
            </button>
          </div>
        </div>
      </div>
      {slow && (
        <div className="slowbar" role="status">
          The server is slow to respond. The free demo server sleeps when idle and can take up to a minute to wake up.
        </div>
      )}
      {isOfficial && alerts.failed && (
        <div className="slowbar" role="status">
          Could not check for new reports. Retrying every 30 seconds.
        </div>
      )}
      <PendingBanner userId={session.userId} />
      <main className="page">
        <Outlet />
      </main>
      <GovFooter />
    </div>
  );
}