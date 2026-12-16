import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorNote, Field, Notice } from "../components/ui";
import { GovBanner, Masthead } from "../components/Gov";
import { HOME } from "../components/Shell";
import { api, setSession } from "../lib/client";
import { PHONE_RE, errMsg, normalizePhone } from "../lib/format";
import { useSession, useSlowServer } from "../lib/hooks";
import type { Role } from "../lib/types";

type Mode = "citizen" | "staff";

interface CitizenLogin {
  access_token: string;
  refresh_token: string;
  user_id: number;
  role: Role;
}
interface StaffLogin extends CitizenLogin {
  designation: string | null;
  department: string | null;
  assigned_district: string | null;
  assigned_tehsil: string | null;
  must_change_password: boolean;
}

const RESEND_SECONDS = 60;

export default function LoginPage() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const slow = useSlowServer();
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [mode, setMode] = useState<Mode>("citizen");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (session && !session.mustChangePassword) return <Navigate to={HOME[session.role]} replace />;
  if (session) return <Navigate to="/change-password" replace />;

  const full = normalizePhone(phone);
  const phoneOk = PHONE_RE.test(full);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setOtpSent(false);
    setCode("");
    setPassword("");
  }

  async function requestOtp(e?: FormEvent) {
    e?.preventDefault();
    if (!phoneOk) return setError("Enter a mobile number like +91 98xxxxxxxx.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/auth/citizen/request-otp", { method: "POST", body: { phone: full }, auth: false });
      setOtpSent(true);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<CitizenLogin>("/api/v1/auth/citizen/verify-otp", {
        method: "POST",
        body: { phone: full, code },
        auth: false,
      });
      setSession({ accessToken: r.access_token, refreshToken: r.refresh_token, userId: r.user_id, role: r.role });
      navigate((location.state as { from?: string } | null)?.from || HOME[r.role], { replace: true });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  async function staffLogin(e: FormEvent) {
    e.preventDefault();
    if (!phoneOk) return setError("Enter the phone number on your staff account, like +91 98xxxxxxxx.");
    setBusy(true);
    setError(null);
    try {
      const r = await api<StaffLogin>("/api/v1/auth/staff/login", {
        method: "POST",
        body: { phone: full, password },
        auth: false,
      });
      setSession({
        accessToken: r.access_token,
        refreshToken: r.refresh_token,
        userId: r.user_id,
        role: r.role,
        designation: r.designation,
        department: r.department,
        assignedDistrict: r.assigned_district,
        assignedTehsil: r.assigned_tehsil,
        mustChangePassword: r.must_change_password,
      });
      navigate(r.must_change_password ? "/change-password" : HOME[r.role], { replace: true });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <GovBanner />
      <Masthead />
      <div className="login" style={{ minHeight: "calc(100vh - 130px)" }}>
        <aside className="login-hero" aria-hidden="false">
          <ContourLines />
          <div className="login-hero-copy">
            <p className="login-brand">ResQGrid</p>
            <h1>Report what happened where you are.</h1>
            <p>Reports reach the field officials assigned to your district and tehsil. Administrators see every report across the region.</p>
          </div>
        </aside>

        <section className="login-panel">
          <div className="login-card">
          <h2>Sign in</h2>
          <p className="muted" style={{ marginTop: "-0.6rem", fontSize: "0.9rem" }}>
            Citizens sign in with a one-time code; officials and administrators use a password.
          </p>
          {notice && <Notice>{notice}</Notice>}

          <div className="segment" role="tablist" aria-label="Account type">
            <button type="button" role="tab" aria-selected={mode === "citizen"} className={mode === "citizen" ? "is-on" : ""} onClick={() => switchMode("citizen")}>
              Citizen
            </button>
            <button type="button" role="tab" aria-selected={mode === "staff"} className={mode === "staff" ? "is-on" : ""} onClick={() => switchMode("staff")}>
              Official or administrator
            </button>
          </div>

          {mode === "citizen" && !otpSent && (
            <form onSubmit={requestOtp} className="stack">
              <Field label="Mobile number" hint={phone && phoneOk ? `We will use ${full}` : "Include the country code, or just the 10 digits for India."}>
                <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98xxxxxxxx" required />
              </Field>
              <ErrorNote message={error} />
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Sending code" : "Send code"}
              </button>
            </form>
          )}

          {mode === "citizen" && otpSent && (
            <form onSubmit={verifyOtp} className="stack">
              <p className="muted">
                If {full} can receive codes, a 6-digit code is on its way.
              </p>
              <Field label="6-digit code">
                <input
                  className="code-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                  autoFocus
                />
              </Field>
              <ErrorNote message={error} />
              <button className="btn btn-primary" disabled={busy || code.length !== 6}>
                {busy ? "Checking code" : "Verify and sign in"}
              </button>
              <div className="row">
                <button type="button" className="btn btn-quiet" disabled={busy || cooldown > 0} onClick={() => requestOtp()}>
                  {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setOtpSent(false);
                    setCode("");
                    setError(null);
                  }}
                >
                  Change number
                </button>
              </div>
            </form>
          )}

          {mode === "staff" && (
            <form onSubmit={staffLogin} className="stack">
              <Field label="Phone number">
                <input type="tel" inputMode="tel" autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98xxxxxxxx" required />
              </Field>
              <Field label="Password">
                <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </Field>
              <ErrorNote message={error} />
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Signing in" : "Sign in"}
              </button>
            </form>
          )}

          {slow && <p className="muted login-slow">The server is waking up. This can take up to a minute.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Terrain-style contour lines: the one decorative element in the app. */
function ContourLines() {
  const rings = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg className="contours" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        {rings.map((i) => {
          const r = 40 + i * 34;
          const w = 1 + i * 0.045;
          return (
            <path
              key={i}
              opacity={0.1 + (i % 4 === 0 ? 0.14 : 0)}
              d={`M ${360 - r * w} ${470} C ${360 - r * w} ${470 - r * 0.9}, ${360 - r * 0.2} ${470 - r * 1.25}, ${360 + r * 0.35} ${470 - r * 1.05} S ${360 + r * w} ${470 - r * 0.2}, ${360 + r * w * 0.9} ${470 + r * 0.45} S ${360 + r * 0.1} ${470 + r * 1.2}, ${360 - r * 0.45} ${470 + r * 0.95} S ${360 - r * w} ${470 + r * 0.5}, ${360 - r * w} ${470} Z`}
            />
          );
        })}
      </g>
    </svg>
  );
}
