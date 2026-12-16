import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ErrorNote, Field } from "../components/ui";
import { api, signOut } from "../lib/client";
import { errMsg } from "../lib/format";

export default function ChangePasswordPage() {
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== again) return setError("The new passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/auth/staff/change-password", {
        method: "POST",
        body: { current_password: current, new_password: next },
      });
      // The backend invalidates old tokens when the password changes, so sign in fresh.
      await signOut();
      navigate("/login", { replace: true, state: { notice: "Password changed. Sign in with your new password." } });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <div className="narrow-page">
      <div className="panel pad">
        <h1 className="h1">Choose a new password</h1>
        <p className="muted">Your account was set up with a temporary password. Pick one only you know before you continue.</p>
        <form onSubmit={submit} className="stack">
          <Field label="Current password">
            <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </Field>
          <Field label="New password" hint="At least 12 characters.">
            <input type="password" autoComplete="new-password" minLength={12} value={next} onChange={(e) => setNext(e.target.value)} required />
          </Field>
          <Field label="New password again">
            <input type="password" autoComplete="new-password" minLength={12} value={again} onChange={(e) => setAgain(e.target.value)} required />
          </Field>
          <ErrorNote message={error} />
          <div className="row">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Saving" : "Save password"}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={async () => {
                await signOut();
                navigate("/login", { replace: true });
              }}
            >
              Sign out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
