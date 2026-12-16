import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/client";
import { COUNT_FIELDS, DEPARTMENTS, NEXT_STATUS, ROLE_LABEL, STAFF_ROLES, STATUS_LABEL, errMsg, formatDate } from "../lib/format";
import { useFetch, useSession } from "../lib/hooks";
import { isAdminIncident, type AnyIncident, type IncidentPhoto, type IncidentUpdate, type IncidentVoiceNote } from "../lib/types";
import { Drawer, ErrorNote, SeverityMark, StatusBadge } from "./ui";

/* ---------- list ---------- */

export function IncidentRows({
  items,
  onOpen,
  admin,
  severityLevels,
}: {
  items: AnyIncident[];
  onOpen: (i: AnyIncident) => void;
  admin?: boolean;
  severityLevels?: string[];
}) {
  return (
    <ul className={"rows" + (admin ? " rows-admin" : "")} role="list">
      {items.map((i) => (
        <li key={i.id} className="row-item">
          <button type="button" className="row-main" onClick={() => onOpen(i)}>
            <span className="cell cell-title">
              <strong>{i.incident_category ?? "Uncategorised"}</strong>
              <span className="muted clamp">{i.description}</span>
            </span>
            <span className="cell">
              {i.district ?? "Unknown district"}
              <span className="muted">{i.tehsil}</span>
            </span>
            {admin && isAdminIncident(i) && (
              <>
                <span className="cell">
                  <SeverityMark level={i.severity_level} levels={severityLevels} />
                </span>
                <span className="cell">
                  {i.reporter_phone ?? "No phone"}
                  <span className="muted">{ROLE_LABEL[i.reporter_role] ?? i.reporter_role}</span>
                </span>
              </>
            )}
            <span className="cell">
              {formatDate(i.created_at)}
              <span className="muted">Incident #{i.id}</span>
            </span>
            <span className="cell cell-status">
              <StatusBadge status={i.status} />
              {i.is_drill && <span className="badge badge-plain">Drill</span>}
            </span>
          </button>
          {i.status === "DRAFT" && !admin && (
            <Link className="btn btn-quiet row-action" to={`/report/${i.id}/photos`}>
              Add photos
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

/* ---------- detail panel ---------- */

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const yesNo = (v: boolean | null) => (v === null ? "Not recorded" : v ? "Yes" : "No");

function captureNote(p: IncidentPhoto): string {
  if (p.source !== "camera" || p.capture_latitude === null || p.capture_longitude === null) {
    return "Location came from the file's own data, not from the app camera.";
  }
  const when = p.captured_at ? new Date(p.captured_at).toLocaleString() : "an unknown time";
  const acc = p.capture_accuracy_m !== null ? `, accurate to ${Math.round(p.capture_accuracy_m)} m` : "";
  return `Taken with the app camera at ${p.capture_latitude.toFixed(5)}, ${p.capture_longitude.toFixed(5)}${acc}, on ${when}.`;
}
/* ---------- photos: the image route needs the bearer token, so fetch and show as blobs ---------- */

function Photos({ incidentId }: { incidentId: number }) {
  const { data, error } = useFetch(() => api<IncidentPhoto[]>(`/api/v1/incidents/${incidentId}/photos`), [incidentId]);
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [big, setBig] = useState<number | null>(null);

  useEffect(() => {
    if (!data) return;
    let alive = true;
    const made: string[] = [];
    data.forEach((p) => {
      api<Blob>(`/api/v1/incidents/${incidentId}/photos/${p.id}/image`, { responseType: "blob" })
        .then((b) => {
          const u = URL.createObjectURL(b);
          if (!alive) return URL.revokeObjectURL(u);
          made.push(u);
          setUrls((x) => ({ ...x, [p.id]: u }));
        })
        .catch(() => alive && setFailed((x) => ({ ...x, [p.id]: true })));
    });
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [data, incidentId]);

  useEffect(() => {
    if (big === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setBig(null);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [big]);

  return (
    <>
      <h4>Photos{data ? ` (${data.length})` : ""}</h4>
      <ErrorNote message={error} />
      {data && data.length === 0 && <p className="muted">No photos were added to this incident.</p>}
      {data && data.length > 0 && (
        <div className="gallery">
          {data.map((p) => (
            <button key={p.id} type="button" onClick={() => urls[p.id] && setBig(p.id)} aria-label={`Open photo ${p.original_filename}`}>
              {urls[p.id] ? (
                <img src={urls[p.id]} alt={p.original_filename} />
              ) : (
                <span className="gallery-empty">{failed[p.id] ? "Could not load" : "Loading"}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {big !== null && urls[big] && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setBig(null)}>
          <img src={urls[big]} alt="" />
          {data?.find((p) => p.id === big) && <p className="lightbox-note">{captureNote(data.find((p) => p.id === big)!)}</p>}
          <button type="button" className="btn btn-quiet" onClick={() => setBig(null)}>
            Close photo
          </button>
        </div>
      )}
    </>
  );
}

/* ---------- voice message: fetched with the token and played from a blob ---------- */

function VoiceNote({ incidentId }: { incidentId: number }) {
  const { data, error } = useFetch(() => api<IncidentVoiceNote[]>(`/api/v1/incidents/${incidentId}/voice`), [incidentId]);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const note = data?.[0];

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function load() {
    if (!note) return;
    setLoading(true);
    setFailed(null);
    try {
      const blob = await api<Blob>(`/api/v1/incidents/${incidentId}/voice/${note.id}/audio`, { responseType: "blob" });
      setUrl(URL.createObjectURL(blob));
    } catch (err) {
      setFailed(errMsg(err));
    } finally {
      setLoading(false);
    }
  }

  if (!note && !error) return null;

  return (
    <>
      <h4>Voice message</h4>
      <ErrorNote message={error ?? failed} />
      {note && !url && (
        <button type="button" className="btn btn-quiet" disabled={loading} onClick={load}>
          {loading ? "Loading audio" : `Play voice message (${Math.max(1, Math.round(note.size_bytes / 1024))} KB)`}
        </button>
      )}
      {url && <audio controls autoPlay src={url} />}
    </>
  );
}

/* ---------- staff: move the incident along and keep notes ---------- */

function WorkPanel({ incident, onChanged, onStatus }: { incident: AnyIncident; onChanged: () => void; onStatus: (s: string) => void }) {
  const [status, setStatus] = useState(incident.status);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data, error: loadError, reload } = useFetch(
    () => api<IncidentUpdate[]>(`/api/v1/incidents/${incident.id}/updates`),
    [incident.id],
  );
  const moves = NEXT_STATUS[status] ?? [];

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await run();
      setNote("");
      reload();
      onChanged();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const move = (to: string) =>
    act(async () => {
      const r = await api<{ status: string }>(`/api/v1/incidents/${incident.id}/status`, {
        method: "POST",
        body: { status: to, note: note.trim() || null },
      });
      setStatus(r.status);
      onStatus(r.status);
    });

  const addNote = (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    void act(async () => {
      await api(`/api/v1/incidents/${incident.id}/notes`, { method: "POST", body: { note: note.trim() } });
    });
  };

  return (
    <>
      <h4>Work on this incident</h4>
      <form className="work" onSubmit={addNote}>
        <p>
          Current status: <StatusBadge status={status} />
        </p>
        <label className="field">
          <span className="field-label">Note (optional for a status change)</span>
          <textarea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <ErrorNote message={error} />
        <div className="work-actions">
          {moves.map((m) => (
            <button key={m.to} type="button" className="btn btn-primary" disabled={busy} onClick={() => move(m.to)}>
              {m.label}
            </button>
          ))}
          <button className="btn btn-quiet" disabled={busy || !note.trim()}>
            Add note only
          </button>
        </div>
        {moves.length === 0 && <p className="muted">{status === "DRAFT" ? "This incident is a draft with no photos yet." : "No further status changes."}</p>}
      </form>

      <h4>History</h4>
      <ErrorNote message={loadError} />
      {data && data.length === 0 && <p className="muted">No notes or status changes yet.</p>}
      {data && data.length > 0 && (
        <ol className="timeline">
          {data.map((u) => (
            <li key={u.id}>
              <strong>
                {u.kind === "STATUS_CHANGE"
                  ? `${STATUS_LABEL[u.from_status ?? ""] ?? u.from_status} to ${STATUS_LABEL[u.to_status ?? ""] ?? u.to_status}`
                  : "Note"}
              </strong>
              {u.note && <p className="prewrap">{u.note}</p>}
              <span className="when">
                {u.author_designation ?? ROLE_LABEL[u.author_role] ?? u.author_role}, {formatDate(u.created_at)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

export function IncidentDrawer({
  incident,
  onClose,
  severityLevels,
  onChanged,
}: {
  incident: AnyIncident;
  onClose: () => void;
  severityLevels?: string[];
  onChanged?: () => void;
}) {
  const session = useSession();
  const isStaff = !!session && STAFF_ROLES.includes(session.role);
  const [liveStatus, setLiveStatus] = useState(incident.status);
  const osm = `https://www.openstreetmap.org/?mlat=${incident.latitude}&mlon=${incident.longitude}#map=15/${incident.latitude}/${incident.longitude}`;
  const full = isAdminIncident(incident) ? incident : null;

  return (
    <Drawer title={`Incident #${incident.id}`} onClose={onClose}>
      <div className="drawer-tags">
        <StatusBadge status={liveStatus} />
        {incident.is_drill && <span className="badge badge-plain">Drill</span>}
        {full && <SeverityMark level={full.severity_level} levels={severityLevels} />}
      </div>

      <h3 className="drawer-h">{incident.incident_category ?? "Uncategorised"}</h3>
      <p className="prewrap">{incident.description}</p>
      {full?.incident_details && <p className="prewrap muted">{full.incident_details}</p>}

      <Photos incidentId={incident.id} />
      <VoiceNote incidentId={incident.id} />
      {isStaff && <WorkPanel incident={incident} onChanged={() => onChanged?.()} onStatus={setLiveStatus} />}

      <h4>Where and when</h4>
      <Facts
        rows={[
          ["District", incident.district ?? "Not recorded"],
          ["Tehsil", incident.tehsil ?? "Not recorded"],
          ...(full?.village_or_ward ? ([["Village or ward", full.village_or_ward]] as [string, string][]) : []),
          ...(full?.incident_location ? ([["Location", full.incident_location]] as [string, string][]) : []),
          [
            "Coordinates",
            <a key="osm" href={osm} target="_blank" rel="noopener noreferrer">
              {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)} (open map)
            </a>,
          ],
          ["Happened", formatDate(incident.incident_datetime)],
          ["Reported", formatDate(incident.created_at)],
        ]}
      />

      {full && (
        <>
          <h4>Reporter</h4>
          <Facts
            rows={[
              ["Phone", full.reporter_phone ?? "Not recorded"],
              ["Role", ROLE_LABEL[full.reporter_role] ?? full.reporter_role],
              ...(full.reporter_designation ? ([["Designation", full.reporter_designation]] as [string, string][]) : []),
            ]}
          />

          <h4>Impact</h4>
          <Facts
            rows={[
              ["Damage situation", full.damage_situation ?? "Not recorded"],
              ...COUNT_FIELDS.map(([k, label]) => [label, String((full as unknown as Record<string, number | null>)[k] ?? 0)] as [string, string]),
            ]}
          />

          <h4>Support</h4>
          <Facts
            rows={[
              ["Voice message required", yesNo(full.voice_message_required)],
              ["Medical support required", yesNo(full.medical_support_required)],
              ["Remarks", <span key="r" className="prewrap">{full.additional_remarks ?? "None"}</span>],
            ]}
          />

          {DEPARTMENTS.some(([k]) => Object.keys(full.departmental_details?.[k] ?? {}).length > 0) && (
            <>
              <h4>Department details</h4>
              {DEPARTMENTS.map(([k, label]) => {
                const entries = Object.entries(full.departmental_details?.[k] ?? {});
                if (entries.length === 0) return null;
                return (
                  <div key={k} className="dept">
                    <strong>{label}</strong>
                    <Facts rows={entries.map(([a, b]) => [a, typeof b === "string" ? b : JSON.stringify(b)] as [string, string])} />
                  </div>
                );
              })}
            </>
          )}
        </>
      )}
    </Drawer>
  );
}