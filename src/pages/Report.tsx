import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ErrorNote, Field, SeverityScale, Stepper, StatusBadge } from "../components/ui";
import { DictateButton, dictationSupported } from "../components/Dictate";
import { VoiceRecorder, voiceExtension } from "../components/VoiceRecorder";
import { ApiError, api } from "../lib/client";
import { COUNT_FIELDS, DEPARTMENTS, errMsg, localInputNow } from "../lib/format";
import { useFetch, useIncidentOptions, useSession, useTehsils } from "../lib/hooks";
import { deletePending, refreshPending, savePending, sendNow } from "../lib/pending";
import type { IncidentSummary, IncidentVoiceNote, PhotoUploadResult } from "../lib/types";
import { CameraCapture, MAX_DISTANCE_M, cameraSupported, type CapturedPhoto } from "../components/CameraCapture";


type Pair = { k: string; v: string };

/* ---------- step 1: describe the incident ---------- */

export function ReportPage() {
  const navigate = useNavigate();
  const { opts, error: optsError } = useIncidentOptions();

  const [category, setCategory] = useState("");
  const [isDrill, setIsDrill] = useState(false);
  const [when, setWhen] = useState(localInputNow);
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState("");
  const session = useSession();
  const [district, setDistrict] = useState(session?.assignedDistrict ?? "");
  const [tehsil, setTehsil] = useState(session?.assignedTehsil ?? "");
  const [village, setVillage] = useState("");
  const [place, setPlace] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [damage, setDamage] = useState("");
  const [severity, setSeverity] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState("");
  const [voice, setVoice] = useState(false);
  const [voiceNote, setVoiceNote] = useState<Blob | null>(null);
  const [recordingNow, setRecordingNow] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [speechLang, setSpeechLang] = useState("en-IN");
  const [dictated, setDictated] = useState(false);
  const baseText = useRef("");
  const attempt = useRef<{ key: string; sig: string } | null>(null);
  const [medical, setMedical] = useState(false);
  const [dept, setDept] = useState<Record<string, Pair[]>>({});
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tehsils = useTehsils(district);

  function locate() {
    if (!navigator.geolocation) return setError("This browser can't share your location. Enter the coordinates by hand.");
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude.toFixed(6));
        setLng(p.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError("Couldn't get your location. Allow location access, or enter the coordinates by hand.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!severity) return setError("Choose a severity level.");
    if (!damage) return setError("Choose the damage situation.");
    if (recordingNow || dictating) return setError("Stop the recording or dictation before you save the report.");
    if (!session) return setError("Your session has ended. Sign in again.");
    setBusy(true);
    setError(null);

    const departmental_details: Record<string, Record<string, string>> = {};
    for (const [key, pairs] of Object.entries(dept)) {
      const filled = pairs.filter((p) => p.k.trim() && p.v.trim());
      if (filled.length) departmental_details[key] = Object.fromEntries(filled.map((p) => [p.k.trim(), p.v.trim()]));
    }

    const body = {
      incident_category: category,
      is_drill: isDrill,
      incident_datetime: new Date(when).toISOString(),
      district,
      tehsil,
      incident_location: place.trim() || null,
      description: description.trim(),
      incident_details: details.trim() || null,
      village_or_ward: village.trim() || null,
      latitude: Number(lat),
      longitude: Number(lng),
      damage_situation: damage,
      severity_level: severity,
      ...Object.fromEntries(COUNT_FIELDS.map(([k]) => [k, Number(counts[k] || 0)])),
      additional_remarks: remarks.trim(),
      voice_message_required: voice || voiceNote !== null,
      medical_support_required: medical,
      departmental_details,
    };

    // One key per report. The same report keeps its key across retries. If the
    // person edits it, it is a different report: it gets a new key and the old
    // saved copy is discarded so it cannot be sent later as a duplicate.
    const sig = JSON.stringify(body);
    if (attempt.current && attempt.current.sig !== sig) {
      await deletePending(attempt.current.key).catch(() => undefined);
      attempt.current = null;
    }
    if (!attempt.current) attempt.current = { key: crypto.randomUUID(), sig };
    const key = attempt.current.key;

    const pending = { key, userId: session.userId, body, voice: voiceNote, createdAt: Date.now() };
    // Saved before sending, so a dropped connection or a closed app cannot lose it.
    await savePending(pending).catch(() => undefined);

    const result = await sendNow(pending);

    if (result.kind === "sent") {
      await deletePending(key).catch(() => undefined);
      navigate(`/report/${result.incidentId}/photos`, {
        replace: true,
        state: result.voiceFailed ? { voiceFailed: true } : undefined,
      });
      return;
    }

    if (result.kind === "rejected") {
      await deletePending(key).catch(() => undefined);
      attempt.current = null;
      setError(result.message);
      setBusy(false);
      return;
    }

    // No connection: the report stays saved on this phone and is sent automatically.
    await refreshPending(session.userId);
    navigate("/reports", { replace: true, state: { savedOffline: true } });
  }

  return (
    <div className="narrow-page">
      <h1 className="h1">Report an incident</h1>
      <Stepper step={1} />
      <ErrorNote message={optsError} />

      <form onSubmit={submit} className="form">
        <section className="form-section">
          <h2>What happened</h2>
          <div className="grid-2">
            <Field label="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value)} required>
                <option value="" disabled>
                  Choose a category
                </option>
                {opts?.incident_categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="When it happened">
              <input type="datetime-local" value={when} max={localInputNow()} onChange={(e) => setWhen(e.target.value)} required />
            </Field>
          </div>
          <Field label="What happened" hint="At least 10 characters.">
            <textarea
              rows={3}
              minLength={10}
              maxLength={2000}
              value={description}
              readOnly={dictating}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </Field>

          {dictationSupported() && (
            <div className="stack">
              <Field label="Language you will speak">
                <select value={speechLang} onChange={(e) => setSpeechLang(e.target.value)} disabled={dictating}>
                  <option value="en-IN">English (India)</option>
                  <option value="hi-IN">Hindi</option>
                  <option value="ur-IN">Urdu</option>
                </select>
              </Field>
              <DictateButton
                lang={speechLang}
                disabled={recordingNow}
                onActiveChange={setDictating}
                onStart={() => {
                  baseText.current = description.trim();
                }}
                onText={(text) => {
                  setDescription([baseText.current, text].filter(Boolean).join(" ").slice(0, 2000));
                  setDictated(true);
                }}
              />
              {dictated && <p className="muted">Filled in from your voice. Please check it and fix any mistakes.</p>}
            </div>
          )}

          <Field label="More detail (optional)">
            <textarea rows={3} maxLength={5000} value={details} onChange={(e) => setDetails(e.target.value)} />
          </Field>

          <div className="stack">
            <h3>Voice message (optional)</h3>
            <p className="muted">
              Record what is happening and officials can listen to it with your report. Dictating and recording can't run at the same time.
            </p>
            <VoiceRecorder value={voiceNote} onChange={setVoiceNote} onRecordingChange={setRecordingNow} disabled={dictating} />
          </div>

          <label className="check">
            <input type="checkbox" checked={isDrill} onChange={(e) => setIsDrill(e.target.checked)} />
            This is a drill, not a real incident
          </label>
        </section>

        <section className="form-section">
          <h2>Where</h2>
          <div className="grid-2">
            <Field label="District">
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
            <Field label="Tehsil">
              <select value={tehsil} onChange={(e) => setTehsil(e.target.value)} required disabled={!district}>
                <option value="" disabled>
                  {district ? "Choose a tehsil" : "Choose a district first"}
                </option>
                {tehsils.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Village or ward (optional)">
              <input maxLength={200} value={village} onChange={(e) => setVillage(e.target.value)} />
            </Field>
            <Field label="Landmark or address (optional)">
              <input maxLength={500} value={place} onChange={(e) => setPlace(e.target.value)} />
            </Field>
            <Field label="Latitude">
              <input type="number" step="any" min={-90} max={90} value={lat} onChange={(e) => setLat(e.target.value)} required />
            </Field>
            <Field label="Longitude">
              <input type="number" step="any" min={-180} max={180} value={lng} onChange={(e) => setLng(e.target.value)} required />
            </Field>
          </div>
          <div className="row">
            <button type="button" className="btn btn-quiet" onClick={locate} disabled={locating}>
              {locating ? "Finding your location" : "Use my current location"}
            </button>
            <span className="muted">
              Your photos must be taken within {MAX_DISTANCE_M} metres of these coordinates. Never go closer to danger to get a photo.
            </span>
          </div>
        </section>

        <section className="form-section">
          <h2>Impact</h2>
          <fieldset className="fieldset">
            <legend>Damage situation</legend>
            <div className="segment segment-inline">
              {opts?.damage_situations.map((d) => (
                <label key={d} className={damage === d ? "is-on" : ""}>
                  <input type="radio" name="damage" value={d} checked={damage === d} onChange={() => setDamage(d)} />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="fieldset">
            <legend>Severity level</legend>
            <SeverityScale value={severity} onChange={setSeverity} levels={opts?.severity_levels} />
          </fieldset>
          <div className="grid-3">
            {COUNT_FIELDS.map(([k, label]) => (
              <Field key={k} label={label}>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={10000000}
                  step={1}
                  placeholder="0"
                  value={counts[k] ?? ""}
                  onChange={(e) => setCounts({ ...counts, [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </section>

        <section className="form-section">
          <h2>Support needed</h2>
          <Field label="Remarks" hint="Anything responders should know. Required.">
            <textarea rows={3} maxLength={5000} value={remarks} onChange={(e) => setRemarks(e.target.value)} required />
          </Field>
          <label className="check">
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} />A voice message is required
          </label>
          <label className="check">
            <input type="checkbox" checked={medical} onChange={(e) => setMedical(e.target.checked)} />
            Medical support is required
          </label>

          <div className="depts">
            <h3>Department details (optional)</h3>
            {DEPARTMENTS.map(([key, label]) => (
              <DeptEditor key={key} label={label} pairs={dept[key] ?? []} onChange={(p) => setDept({ ...dept, [key]: p })} />
            ))}
          </div>
        </section>

        <ErrorNote message={error} />
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy || !opts || recordingNow || dictating}>
            {busy ? (voiceNote ? "Saving the report and voice message" : "Saving the report") : "Save and add photos"}
          </button>
          <span className="muted">
            {recordingNow || dictating
              ? "Stop the recording or dictation first."
              : "Next you add 3 to 10 photos. The report reaches officials after that."}
          </span>
        </div>
      </form>
    </div>
  );
}

function DeptEditor({ label, pairs, onChange }: { label: string; pairs: Pair[]; onChange: (p: Pair[]) => void }) {
  const count = pairs.filter((p) => p.k.trim() && p.v.trim()).length;
  return (
    <details className="dept-editor">
      <summary>
        {label}
        {count > 0 && <span className="badge badge-plain">{count} added</span>}
      </summary>
      <div className="stack">
        {pairs.map((p, i) => (
          <div className="pair" key={i}>
            <input aria-label={`${label}: item`} placeholder="Item, e.g. Ambulances needed" value={p.k} onChange={(e) => onChange(pairs.map((q, j) => (j === i ? { ...q, k: e.target.value } : q)))} />
            <input aria-label={`${label}: detail`} placeholder="Detail, e.g. 2" value={p.v} onChange={(e) => onChange(pairs.map((q, j) => (j === i ? { ...q, v: e.target.value } : q)))} />
            <button type="button" className="btn btn-quiet" onClick={() => onChange(pairs.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-quiet" onClick={() => onChange([...pairs, { k: "", v: "" }])}>
          Add an item
        </button>
      </div>
    </details>
  );
}

/* ---------- step 2: photos ---------- */

const MIN_PHOTOS = 3;
const MAX_PHOTOS = 10;

const mb = (n: number) => (n / 1024 / 1024).toFixed(1) + " MB";

export function AddPhotosPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const voiceFailed = (location.state as { voiceFailed?: boolean } | null)?.voiceFailed === true;
  const { data: incident, error: loadError, loading } = useFetch(() => api<IncidentSummary>(`/api/v1/incidents/${id}`), [id]);
  const [shots, setShots] = useState<CapturedPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [voiceSent, setVoiceSent] = useState(false);
  const { data: existingVoice } = useFetch(() => api<IncidentVoiceNote[]>(`/api/v1/incidents/${id}/voice`), [id]);
  const hasVoice = voiceSent || (existingVoice?.length ?? 0) > 0;

  const previews = useMemo(() => shots.map((s) => URL.createObjectURL(s.file)), [shots]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  const total = shots.reduce((sum, s) => sum + s.file.size, 0);
  const ready = shots.length >= MIN_PHOTOS && shots.length <= MAX_PHOTOS;

  async function upload() {
    setBusy(true);
    setError(null);
    try {
      // A voice message recorded here goes first. If the photos then fail, a retry skips it.
      if (voice && !hasVoice) {
        const vform = new FormData();
        vform.append("file", voice, `voice.${voiceExtension(voice)}`);
        try {
          await api(`/api/v1/incidents/${id}/voice`, { method: "POST", form: vform });
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 409)) throw err;
        }
        setVoiceSent(true);
      }

      // The capture details go in the same order as the files.
      const form = new FormData();
      shots.forEach((s) => form.append("files", s.file));
      form.append(
        "captures",
        JSON.stringify(
          shots.map((s) => ({
            latitude: s.latitude,
            longitude: s.longitude,
            accuracy_m: s.accuracy_m,
            captured_at: s.captured_at,
          })),
        ),
      );
      const r = await api<PhotoUploadResult>(`/api/v1/incidents/${id}/photos`, { method: "POST", form });
      navigate("/reports", { replace: true, state: { justReported: r.incident_id } });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  if (loading) return <p className="muted">Loading the report</p>;
  if (loadError || !incident) {
    return (
      <div className="narrow-page">
        <ErrorNote message={loadError ?? "Report not found."} />
        <Link to="/reports" className="btn btn-quiet">
          Back to my reports
        </Link>
      </div>
    );
  }

  if (incident.status !== "DRAFT") {
    return (
      <div className="narrow-page">
        <h1 className="h1">Photos already added</h1>
        <p className="muted">Incident #{incident.id} has its photos and is already reported.</p>
        <Link to="/reports" className="btn btn-primary">
          Back to my reports
        </Link>
      </div>
    );
  }

  return (
    <div className="narrow-page">
      <h1 className="h1">Add photos</h1>
      <Stepper step={2} />
      <div className="panel pad stack">
        <p>
          <strong>Incident #{incident.id}</strong> <StatusBadge status={incident.status} />
          <br />
          <span className="muted">
            {incident.incident_category}, {incident.tehsil}, {incident.district}
          </span>
        </p>
        <ul className="rules">
          <li>
            Take {MIN_PHOTOS} to {MAX_PHOTOS} photos with the camera here. Photos from your gallery are not accepted.
          </li>
          <li>
            Stand within {MAX_DISTANCE_M} metres of {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}. Never go closer to danger. Each photo is stamped with where and when you took it. Allow camera and location access when your browser asks.
          </li>
        </ul>

        {cameraSupported() ? (
          <div className="row">
            <CameraCapture
              incident={incident}
              label={`Incident #${incident.id}`}
              count={shots.length}
              max={MAX_PHOTOS}
              disabled={busy}
              onCapture={(shot) => {
                setShots((cur) => [...cur, shot]);
                setError(null);
              }}
            />
          </div>
        ) : (
          <ErrorNote message="This browser can't open the camera and location here. Open the app over https in Chrome or Safari on your phone." />
        )}

        {shots.length > 0 && (
          <ul className="thumbs" role="list">
            {shots.map((s, i) => (
              <li key={s.captured_at + i}>
                <img src={previews[i]} alt="" />
                <span className="thumb-name">Photo {i + 1}</span>
                <span className="muted">
                  accurate to {Math.round(s.accuracy_m)} m, {mb(s.file.size)}
                </span>
                <button type="button" className="btn btn-quiet" onClick={() => setShots(shots.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        {hasVoice ? (
          <p className="muted">Your voice message is attached to this report.</p>
        ) : (
          <div className="stack">
            <h3>Voice message (optional)</h3>
            {voiceFailed && (
              <ErrorNote message="Your report was saved, but the voice message could not be uploaded. You can record it again here." />
            )}
            <VoiceRecorder value={voice} onChange={setVoice} />
          </div>
        )}

        <p className="muted" aria-live="polite">
          {shots.length} taken{shots.length > 0 ? `, ${mb(total)} in total` : ""}
          {shots.length > 0 && shots.length < MIN_PHOTOS ? `. Take ${MIN_PHOTOS - shots.length} more.` : ""}
        </p>
        <ErrorNote message={error} />
        <div className="row">
          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={upload}>
            {busy ? `Uploading ${shots.length} photos${voice && !hasVoice ? " and your voice message" : ""}` : "Upload and report"}
          </button>
          <Link to="/reports" className="btn btn-quiet">
            Finish later
          </Link>
        </div>
        <p className="muted">
          Take the photos and upload them within an hour. If you finish later, the report stays a draft under My reports and officials can't see it yet.
        </p>
      </div>
    </div>
  );
}