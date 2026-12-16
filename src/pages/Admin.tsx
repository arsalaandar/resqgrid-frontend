import { useState, type FormEvent } from "react";
import { IncidentDrawer, IncidentRows } from "../components/Incidents";
import { ErrorNote, Field, Notice, Pager } from "../components/ui";
import { api } from "../lib/client";
import { ROLE_LABEL, errMsg, PHONE_RE, normalizePhone } from "../lib/format";
import { useFetch, useIncidentOptions, useSession, useTehsils } from "../lib/hooks";
import type { AccountItem, AccountList, AdminIncident, AdminIncidentList, AnyIncident, ManagedAccount } from "../lib/types";

const LIMIT = 20;

interface Filters {
  status: string;
  district: string;
  tehsil: string;
  category: string;
  from: string;
  to: string;
}
const NO_FILTERS: Filters = { status: "", district: "", tehsil: "", category: "", from: "", to: "" };

/* ---------- all incidents ---------- */

export function AdminIncidentsPage() {
  const { opts } = useIncidentOptions();
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<AnyIncident | null>(null);
  const tehsils = useTehsils(f.district);

  const { data, error, loading, reload } = useFetch(
    () =>
      api<AdminIncidentList>("/api/v1/admin/incidents", {
        query: {
          status: f.status,
          district: f.district,
          tehsil: f.tehsil,
          category: f.category,
          date_from: f.from ? new Date(`${f.from}T00:00:00`).toISOString() : "",
          date_to: f.to ? new Date(`${f.to}T23:59:59.999`).toISOString() : "",
          limit: LIMIT,
          offset,
        },
      }),
    [f, offset],
  );

  function change(patch: Partial<Filters>) {
    setF({ ...f, ...patch });
    setOffset(0);
  }

  const active = Object.values(f).some(Boolean);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="h1">All incidents</h1>
          <p className="muted">Every report across the region, newest first.</p>
        </div>
      </div>

      <div className="panel pad filters">
        <Field label="Status">
          <select value={f.status} onChange={(e) => change({ status: e.target.value })}>
            <option value="">Any status</option>
            <option value="REPORTED">Reported</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DRAFT">Draft</option>
          </select>
        </Field>
        <Field label="District">
          <select value={f.district} onChange={(e) => change({ district: e.target.value, tehsil: "" })}>
            <option value="">All districts</option>
            {opts?.districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        <Field label="Tehsil">
          <select value={f.tehsil} onChange={(e) => change({ tehsil: e.target.value })} disabled={!f.district}>
            <option value="">All tehsils</option>
            {tehsils.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Category">
          <select value={f.category} onChange={(e) => change({ category: e.target.value })}>
            <option value="">All categories</option>
            {opts?.incident_categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input type="date" value={f.from} max={f.to || undefined} onChange={(e) => change({ from: e.target.value })} />
        </Field>
        <Field label="To">
          <input type="date" value={f.to} min={f.from || undefined} onChange={(e) => change({ to: e.target.value })} />
        </Field>
        <div className="filters-reset">
          <button type="button" className="btn btn-quiet" disabled={!active} onClick={() => change(NO_FILTERS)}>
            Clear filters
          </button>
        </div>
      </div>

      <ErrorNote message={error} />
      {error && (
        <button type="button" className="btn btn-quiet" onClick={reload}>
          Try again
        </button>
      )}
      {loading && !data && <p className="muted">Loading incidents</p>}

      {data && data.items.length === 0 && (
        <div className="panel pad empty">
          <p>{active ? "No incidents match these filters." : "No incidents have been reported yet."}</p>
        </div>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className={"list-wrap" + (loading ? " is-loading" : "")}>
            <div className="rows-head" aria-hidden="true">
              <span>Incident</span>
              <span>Place</span>
              <span>Severity</span>
              <span>Reporter</span>
              <span>Reported</span>
              <span>Status</span>
            </div>
            <IncidentRows admin items={data.items} onOpen={setOpen} severityLevels={opts?.severity_levels} />
          </div>
          <Pager offset={data.offset} limit={LIMIT} count={data.items.length} total={data.total} onChange={setOffset} />
        </>
      )}

      {open && <IncidentDrawer incident={open as AdminIncident} onClose={() => setOpen(null)} severityLevels={opts?.severity_levels} onChanged={reload} />}
    </>
  );
}

/* ---------- accounts ---------- */

export function AdminAccountsPage() {
  const session = useSession();
  const isSuper = session?.role === "SUPER_ADMIN";
  return (
    <div className="narrow-page">
      <h1 className="h1">Accounts</h1>
      <p className="muted">New accounts get a temporary password and must choose their own the first time they sign in.</p>
      <OfficialForm />
      {isSuper && <AdminForm />}
      <AccountDirectory isSuper={isSuper} />
    </div>
  );
}

/* ---------- existing accounts: find, deactivate, reset password ---------- */

function AccountDirectory({ isSuper }: { isSuper: boolean }) {
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useFetch(
    () =>
      api<AccountList>("/api/v1/admin/accounts", {
        query: { role, is_active: active, q: term, limit: LIMIT, offset },
      }),
    [role, active, term, offset],
  );

  return (
    <section className="stack">
      <h2>Existing accounts</h2>
      <form
        className="panel pad filters"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(q.trim());
          setOffset(0);
        }}
      >
        {isSuper && (
          <Field label="Role">
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">Any role</option>
              <option value="OFFICIAL">Field official</option>
              <option value="ADMIN">Administrator</option>
              <option value="SUPER_ADMIN">Super administrator</option>
            </select>
          </Field>
        )}
        <Field label="Status">
          <select
            value={active}
            onChange={(e) => {
              setActive(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">Active and inactive</option>
            <option value="true">Active</option>
            <option value="false">Deactivated</option>
          </select>
        </Field>
        <Field label="Search" hint="Phone, designation, department or area.">
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
        <div className="filters-reset">
          <button className="btn btn-quiet">Search</button>
        </div>
      </form>

      <ErrorNote message={error} />
      {loading && !data && <p className="muted">Loading accounts</p>}
      {data && data.items.length === 0 && (
        <div className="panel pad empty">
          <p>No accounts match.</p>
        </div>
      )}
      {data && data.items.length > 0 && (
        <>
          <ul className={"acct-list" + (loading ? " is-loading" : "")}>
            {data.items.map((a) => (
              <AccountRow key={a.id} account={a} onChanged={reload} />
            ))}
          </ul>
          <Pager offset={data.offset} limit={LIMIT} count={data.items.length} total={data.total} onChange={setOffset} />
        </>
      )}
    </section>
  );
}

function AccountRow({ account: a, onChanged }: { account: AccountItem; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState("");

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setMessage(await fn());
      onChanged();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const toggle = () => {
    const next = !a.is_active;
    if (!next && !window.confirm(`Deactivate ${a.phone}? They will be signed out and cannot sign in again until reactivated.`)) return;
    void run(async () => {
      await api(`/api/v1/admin/accounts/${a.id}/active`, { method: "PATCH", body: { is_active: next } });
      return next ? "Account reactivated." : "Account deactivated and signed out.";
    });
  };

  const reset = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api(`/api/v1/admin/accounts/${a.id}/reset-password`, { method: "POST", body: { temporary_password: pw } });
      setResetting(false);
      setPw("");
      return "Password reset. Share the temporary password with them directly; they must choose a new one at next sign in.";
    });
  };

  return (
    <li className="acct">
      <div className="acct-top">
        <strong>{a.phone ?? "No phone"}</strong>
        <span>
          <span className={"badge " + (a.is_active ? "badge-ok" : "badge-muted")}>{a.is_active ? "Active" : "Deactivated"}</span>{" "}
          <span className="badge badge-plain">{ROLE_LABEL[a.role] ?? a.role}</span>
        </span>
      </div>
      <p className="muted">
        {[a.designation, a.department].filter(Boolean).join(", ") || "No designation"}
        {a.assigned_tehsil ? ` · ${a.assigned_tehsil}, ${a.assigned_district}` : ""}
      </p>
      {a.can_manage && (
        <div className="acct-actions">
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={toggle}>
            {a.is_active ? "Deactivate" : "Reactivate"}
          </button>
          {!resetting && (
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setResetting(true)}>
              Reset password
            </button>
          )}
        </div>
      )}
      {resetting && (
        <form className="acct-reset" onSubmit={reset}>
          <Field label="New temporary password" hint="At least 12 characters.">
            <input type="text" autoComplete="off" minLength={12} value={pw} onChange={(e) => setPw(e.target.value)} required />
          </Field>
          <button className="btn btn-primary" disabled={busy}>
            Save password
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              setResetting(false);
              setPw("");
            }}
          >
            Cancel
          </button>
        </form>
      )}
      <ErrorNote message={error} />
      {message && <Notice>{message}</Notice>}
    </li>
  );
}

function Created({ account }: { account: ManagedAccount }) {
  return (
    <Notice>
      Created {ROLE_LABEL[account.role] ?? account.role} account for {account.phone}
      {account.assigned_tehsil ? `, assigned to ${account.assigned_tehsil}, ${account.assigned_district}` : ""}. Share the temporary password with them directly.
    </Notice>
  );
}

function OfficialForm() {
  const { opts } = useIncidentOptions();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("");
  const [district, setDistrict] = useState("");
  const [tehsil, setTehsil] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ManagedAccount | null>(null);
  const tehsils = useTehsils(district);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const full = normalizePhone(phone);
    if (!PHONE_RE.test(full)) return setError("Enter the phone number like +91 98xxxxxxxx.");
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const r = await api<ManagedAccount>("/api/v1/admin/officials", {
        method: "POST",
        body: { phone: full, password, designation: designation.trim(), department: department.trim(), assigned_district: district, assigned_tehsil: tehsil },
      });
      setCreated(r);
      setPhone("");
      setPassword("");
      setDesignation("");
      setDepartment("");
      setTehsil("");
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel pad stack" onSubmit={submit}>
      <h2>Add a field official</h2>
      <div className="grid-2">
        <Field label="Phone number">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98xxxxxxxx" required />
        </Field>
        <Field label="Temporary password" hint="At least 12 characters.">
          <input type="text" autoComplete="off" minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Field label="Designation">
          <input minLength={2} maxLength={100} value={designation} onChange={(e) => setDesignation(e.target.value)} required />
        </Field>
        <Field label="Department">
          <input minLength={2} maxLength={100} value={department} onChange={(e) => setDepartment(e.target.value)} required />
        </Field>
        <Field label="Assigned district">
          <select
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setTehsil("");
            }}
            required
          >
            <option value="" disabled>
              Choose a district
            </option>
            {opts?.districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        <Field label="Assigned tehsil">
          <select value={tehsil} onChange={(e) => setTehsil(e.target.value)} required disabled={!district}>
            <option value="" disabled>
              {district ? "Choose a tehsil" : "Choose a district first"}
            </option>
            {tehsils.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      <ErrorNote message={error} />
      {created && <Created account={created} />}
      <div>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Creating" : "Create official"}
        </button>
      </div>
    </form>
  );
}

function AdminForm() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [designation, setDesignation] = useState("Administrator");
  const [department, setDepartment] = useState("Disaster Management");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ManagedAccount | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const full = normalizePhone(phone);
    if (!PHONE_RE.test(full)) return setError("Enter the phone number like +91 98xxxxxxxx.");
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const r = await api<ManagedAccount>("/api/v1/admin/admins", {
        method: "POST",
        body: { phone: full, password, designation: designation.trim(), department: department.trim() },
      });
      setCreated(r);
      setPhone("");
      setPassword("");
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel pad stack" onSubmit={submit}>
      <h2>Add an administrator</h2>
      <div className="grid-2">
        <Field label="Phone number">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98xxxxxxxx" required />
        </Field>
        <Field label="Temporary password" hint="At least 12 characters.">
          <input type="text" autoComplete="off" minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Field label="Designation">
          <input minLength={2} maxLength={100} value={designation} onChange={(e) => setDesignation(e.target.value)} required />
        </Field>
        <Field label="Department">
          <input minLength={2} maxLength={100} value={department} onChange={(e) => setDepartment(e.target.value)} required />
        </Field>
      </div>
      <ErrorNote message={error} />
      {created && <Created account={created} />}
      <div>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Creating" : "Create administrator"}
        </button>
      </div>
    </form>
  );
}
