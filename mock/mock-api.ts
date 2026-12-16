/*
 * ResQGrid demo backend.
 *
 * A Vite server plugin that answers every /api/v1 route the frontend uses,
 * with realistic seeded data. It exists so the government-styled frontend can
 * be demonstrated end to end without the real ResQGrid backend and without
 * receiving a real SMS OTP. Set VITE_PROXY_TARGET in .env to point the app at
 * a real ResQGrid backend instead; the plugin only installs itself when no
 * proxy target is configured.
 */

import type { Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";

type Role = "CITIZEN" | "OFFICIAL" | "ADMIN" | "SUPER_ADMIN";

interface Account {
  id: number;
  phone: string;
  role: Role;
  designation: string | null;
  department: string | null;
  assigned_district: string | null;
  assigned_tehsil: string | null;
  must_change_password: boolean;
  is_active: boolean;
  created_by_id: number | null;
  created_at: string;
  password: string;
}

interface PhotoRec {
  id: number;
  incident_id: number;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
  source: "camera" | "exif";
  capture_latitude: number | null;
  capture_longitude: number | null;
  capture_accuracy_m: number | null;
  captured_at: string | null;
  svg: string;
}

interface VoiceRec {
  id: number;
  incident_id: number;
  content_type: string;
  size_bytes: number;
  created_at: string;
}

interface UpdateRec {
  id: number;
  incident_id: number;
  kind: "NOTE" | "STATUS_CHANGE";
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  author_id: number;
  author_role: string;
  author_designation: string | null;
  created_at: string;
}

interface Incident {
  id: number;
  reporter_id: number;
  reporter_phone: string | null;
  reporter_role: string;
  reporter_designation: string | null;
  incident_category: string | null;
  is_drill: boolean | null;
  incident_datetime: string | null;
  district: string | null;
  tehsil: string | null;
  village_or_ward: string | null;
  incident_location: string | null;
  description: string;
  incident_details: string | null;
  latitude: number;
  longitude: number;
  damage_situation: string | null;
  severity_level: string | null;
  casualties: number | null;
  people_missing: number | null;
  minor_injuries: number | null;
  major_injuries: number | null;
  houses_completely_damaged: number | null;
  houses_partially_damaged: number | null;
  roads_damaged_over_50_percent: number | null;
  additional_remarks: string | null;
  voice_message_required: boolean | null;
  medical_support_required: boolean | null;
  departmental_details: Record<string, Record<string, unknown>>;
  status: string;
  created_at: string;
}

/* ---------------------------------- data ---------------------------------- */

const DISTRICT_TEHSILS: Record<string, string[]> = {
  Anantnag: ["Anantnag", "Bijbehara", "Pahalgam", "Kokernag"],
  Baramulla: ["Baramulla", "Sopore", "Uri", "Gulmarg", "Pattan"],
  Budgam: ["Budgam", "Chadoora", "Beerwah", "Khansahib"],
  Ganderbal: ["Ganderbal", "Kangan", "Lar"],
  Kulgam: ["Kulgam", "Devsar", "Qazigund"],
  Kupwara: ["Kupwara", "Handwara", "Karnah", "Langate"],
  Pulwama: ["Pulwama", "Tral", "Pampore"],
  Srinagar: ["Srinagar North", "Srinagar South", "Eidgah", "Khanyar", "Pantha Chowk"],
};

const CATEGORIES = [
  "Flood",
  "Flash flood / Cloudburst",
  "Landslide / Shooting stones",
  "Earthquake",
  "Snow avalanche",
  "Fire",
  "Structural collapse",
  "Road accident",
  "Snowstorm / Heavy snowfall",
  "Other",
];

const DAMAGE_SITUATIONS = ["No damage", "Partial damage", "Severe damage", "Destroyed"];
const SEVERITY_LEVELS = ["L0.5", "L1", "L1.5", "L2", "L3"];

const DEMO_CITIZEN_ID = 1001;
const DEMO_CITIZEN_PHONE = "+91 98XXXXXX01";

function iso(daysAgo: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const accounts: Account[] = [
  { id: DEMO_CITIZEN_ID, phone: DEMO_CITIZEN_PHONE, role: "CITIZEN", designation: null, department: null, assigned_district: null, assigned_tehsil: null, must_change_password: false, is_active: true, created_by_id: null, created_at: iso(-120), password: "" },
  { id: 2001, phone: "+91 90000 00101", role: "OFFICIAL", designation: "Tehsildar, Srinagar North", department: "Disaster Management", assigned_district: "Srinagar", assigned_tehsil: "Srinagar North", must_change_password: false, is_active: true, created_by_id: 4001, created_at: iso(-90), password: "official-demo-123" },
  { id: 2002, phone: "+91 90000 00104", role: "OFFICIAL", designation: "Tehsildar, Pahalgam", department: "Disaster Management", assigned_district: "Anantnag", assigned_tehsil: "Pahalgam", must_change_password: false, is_active: true, created_by_id: 4001, created_at: iso(-70), password: "official-demo-123" },
  { id: 2003, phone: "+91 90000 00105", role: "OFFICIAL", designation: "Block Officer, Kangan", department: "Rural Development", assigned_district: "Ganderbal", assigned_tehsil: "Kangan", must_change_password: false, is_active: true, created_by_id: 4001, created_at: iso(-45), password: "official-demo-123" },
  { id: 3001, phone: "+91 90000 00102", role: "ADMIN", designation: "Duty Officer, Control Room", department: "State Disaster Management Authority", assigned_district: null, assigned_tehsil: null, must_change_password: false, is_active: true, created_by_id: 4001, created_at: iso(-60), password: "admin-demo-123" },
  { id: 4001, phone: "+91 90000 00103", role: "SUPER_ADMIN", designation: "Secretary, Disaster Management", department: "State Disaster Management Authority", assigned_district: null, assigned_tehsil: null, must_change_password: false, is_active: true, created_by_id: null, created_at: iso(-200), password: "super-demo-123" },
];

const incidents: Incident[] = [];
const photos: PhotoRec[] = [];
const voices: VoiceRec[] = [];
const updates: UpdateRec[] = [];
const refreshTokens = new Map<string, number>(); // token -> account id
const idempotency = new Map<string, number>(); // key -> incident id
let nextId = 100;
let nextPhotoId = 1;
let nextVoiceId = 1;
let nextUpdateId = 1;

/* ------------------------------- seed content ------------------------------ */

// Photo placeholders generated as SVG so the demo needs no image files.
function photoSvg(n: number, label: string, hue: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="hsl(${hue},45%,38%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},40%,22%)"/>
  </linearGradient></defs>
  <rect width="640" height="480" fill="url(#g)"/>
  <circle cx="520" cy="90" r="46" fill="rgba(255,255,255,0.16)"/>
  <path d="M0 360 L120 260 220 330 320 210 430 300 520 240 640 320 640 480 0 480 Z" fill="rgba(0,0,0,0.28)"/>
  <path d="M0 400 L140 320 260 380 380 290 500 360 640 300 640 480 0 480 Z" fill="rgba(0,0,0,0.4)"/>
  <rect x="24" y="24" width="300" height="64" rx="6" fill="rgba(13,27,50,0.72)"/>
  <text x="40" y="66" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">${label} · photo ${n}</text>
  <text x="40" y="440" font-family="monospace" font-size="18" fill="rgba(255,255,255,0.75)">Geotagged evidence · ResQGrid demo</text>
</svg>`;
}

interface SeedSpec {
  cat: string;
  desc: string;
  details?: string;
  district: string;
  tehsil: string;
  place: string;
  lat: number;
  lng: number;
  sev: string;
  damage: string;
  status: string;
  reporterId?: number;
  reporterRole?: string;
  phone?: string | null;
  when: string;
  counts?: Partial<Pick<Incident, "casualties" | "people_missing" | "minor_injuries" | "major_injuries" | "houses_partially_damaged" | "houses_completely_damaged" | "roads_damaged_over_50_percent">>;
  remarks?: string;
  medical?: boolean;
  voice?: boolean;
  drill?: boolean;
  history?: Array<[string, string | null]>; // [to_status, note]
  withPhotos?: boolean;
  dept?: Record<string, Record<string, string>>;
}

const SEEDS: SeedSpec[] = [
  {
    cat: "Flash flood / Cloudburst",
    desc: "Sudden cloudburst flooded the main market stretch after 40 minutes of intense rain. Water entered ground-floor shops and is knee-deep on the road.",
    details: "Drain choked with debris near the bridge; water rising again as rain continues upstream.",
    district: "Srinagar", tehsil: "Srinagar North", place: "Main market, near old bridge, Srinagar North",
    lat: 34.0866, lng: 74.7973, sev: "L2", damage: "Severe damage", status: "IN_PROGRESS",
    when: iso(-2, 15, 30), counts: { minor_injuries: 2, houses_partially_damaged: 6, roads_damaged_over_50_percent: 1 },
    remarks: "Pumps needed for three shop basements; drainage crew requested before evening rain.",
    medical: false, voice: true, withPhotos: true,
    history: [
      ["ACKNOWLEDGED", "Control room received the report. Tehsildar Srinagar North assigned."],
      ["IN_PROGRESS", "Two dewatering pumps deployed; drainage clearing underway with municipal team."],
    ],
    dept: { flood_water_control: { "Pumps deployed": "2", "Crew size": "9" } },
  },
  {
    cat: "Snow avalanche",
    desc: "Avalanche buried the upper stretch of the road near the pass. Two vehicles were partially buried; occupants escaped with help of shepherds nearby.",
    district: "Kupwara", tehsil: "Karnah", place: "Road below Sadhna Top",
    lat: 34.4536, lng: 74.0975, sev: "L3", damage: "Severe damage", status: "RESOLVED",
    when: iso(-4, 8, 15), counts: { minor_injuries: 3, roads_damaged_over_50_percent: 1 },
    remarks: "Road cleared by BEACON; traffic restored under convoy.",
    withPhotos: true,
    history: [
      ["ACKNOWLEDGED", "SRTC and police informed."],
      ["IN_PROGRESS", "Two dozers and BEACON team at site."],
      ["RESOLVED", "Road cleared 18:40, single-lane convoy traffic restored."],
    ],
  },
  {
    cat: "Fire",
    desc: "Fire broke out in a timber store behind the bus stand. Three shops gutted before the fire brigade brought it under control.",
    details: "Stock of resin and thinner fed the fire; adjacent shops evacuated.",
    district: "Anantnag", tehsil: "Anantnag", place: "Timber market, behind general bus stand",
    lat: 33.7314, lng: 75.1512, sev: "L2", damage: "Destroyed", status: "ACKNOWLEDGED",
    when: iso(-5, 21, 5), counts: { houses_completely_damaged: 3, minor_injuries: 1 },
    remarks: "Cause inspection by F&ES tomorrow morning; owners need assessment team.",
    withPhotos: true,
    history: [["ACKNOWLEDGED", "F&ES Anantnag confirmed control. Assessment team being arranged."]],
  },
  {
    cat: "Landslide / Shooting stones",
    desc: "Shooting stones blocked one lane of the highway after last night's rain. Traffic moving in one direction only, long queue on the other side.",
    district: "Budgam", tehsil: "Chadoora", place: "Highway near Nagam chowk",
    lat: 33.9884, lng: 74.8236, sev: "L1.5", damage: "Partial damage", status: "IN_PROGRESS",
    when: iso(-3, 6, 45), counts: { roads_damaged_over_50_percent: 1 },
    remarks: "Men and machinery positioned; vulnerable slope being scaled in daylight.",
    withPhotos: true,
    history: [
      ["ACKNOWLEDGED", "NHIDCL informed."],
      ["IN_PROGRESS", "One lane restored; scaling of slope continues."],
    ],
  },
  {
    cat: "Road accident",
    desc: "A load carrier skidded on the wet road and hit the parapet. Driver had a bleeding head injury; 108 ambulance took him to the district hospital.",
    district: "Budgam", tehsil: "Chadoora", place: "Near Nagam chowk",
    lat: 33.9885, lng: 74.8237, sev: "L1", damage: "Partial damage", status: "RESOLVED",
    when: iso(-7, 17, 20), counts: { major_injuries: 1 },
    remarks: "Driver admitted, stable. Vehicle removed by crane.",
    withPhotos: true,
    history: [
      ["ACKNOWLEDGED", "Police party deputed."],
      ["IN_PROGRESS", "Injured shifted to DH Budgam; FSL team called for site."],
      ["RESOLVED", "Road restored; FIR lodged, vehicle cleared."],
    ],
  },
  {
    cat: "Structural collapse",
    desc: "A portion of a 40-year-old house's roof collapsed overnight. Family was sleeping on the ground floor and escaped; upper room is unsafe.",
    district: "Srinagar", tehsil: "Khanyar", place: "Nallah Mar road, Noor Bagh",
    lat: 34.0779, lng: 74.8129, sev: "L1.5", damage: "Severe damage", status: "REPORTED",
    when: iso(-1, 5, 50), counts: { houses_partially_damaged: 1 },
    remarks: "Family shifted to a neighbour's house; structural inspection needed urgently.",
    withPhotos: true,
  },
  {
    cat: "Snowstorm / Heavy snowfall",
    desc: "Heavy snowfall has cut power to the village since yesterday evening. About 40 houses affected; no road clearance yet.",
    district: "Ganderbal", tehsil: "Kangan", place: "Village Wanipora, Kangan",
    lat: 34.2164, lng: 75.0112, sev: "L1", damage: "Partial damage", status: "REPORTED",
    when: iso(-1, 9, 10), counts: { houses_partially_damaged: 3 },
    remarks: "PDD pole damaged by a falling tree; requests for restoration team.",
    medical: true, withPhotos: true,
    dept: { power_electricity: { "Transformer": "Damaged", "Poles down": "3" }, drinking_water: { "Supply": "Interrupted since evening" } },
  },
  {
    cat: "Flood",
    desc: "Jhelum flowing half a metre below the danger mark at Sangam. Low-lying orchards inundated; families shifting cattle to the road side.",
    district: "Pulwama", tehsil: "Pampore", place: "Sangam stretch of Jhelum",
    lat: 33.9393, lng: 74.9074, sev: "L1.5", damage: "Partial damage", status: "ACKNOWLEDGED",
    when: iso(-6, 11, 0), counts: { houses_partially_damaged: 2, roads_damaged_over_50_percent: 1 },
    remarks: "I&FC monitoring gauge; evacuation plan ready for two hamlets.",
    withPhotos: true,
    history: [["ACKNOWLEDGED", "I&FC control room tracking the gauge every 2 hours."]],
  },
  // --- the demo citizen's own reports ---
  {
    cat: "Fire",
    desc: "Dry grass fire spreading towards the orchard boundary wall. Smoke visible from the link road. I called the fire station as well.",
    district: "Srinagar", tehsil: "Srinagar North", place: "Behind Green Valley school, Burzahama",
    lat: 34.1482, lng: 74.8544, sev: "L1", damage: "No damage", status: "RESOLVED",
    reporterId: DEMO_CITIZEN_ID, reporterRole: "CITIZEN", phone: DEMO_CITIZEN_PHONE,
    when: iso(-9, 13, 40), remarks: "Fire tender reached in 25 minutes and stopped it at the wall.",
    withPhotos: true,
    history: [
      ["ACKNOWLEDGED", "Fire station informed; tender on the way."],
      ["IN_PROGRESS", "Crew dousing the fire along the wall."],
      ["RESOLVED", "Fire extinguished, orchard saved. Thanks for the quick report."],
    ],
  },
  {
    cat: "Landslide / Shooting stones",
    desc: "Stones falling on the walking path every evening since the rain last week. School children use this path twice a day.",
    district: "Srinagar", tehsil: "Srinagar South", place: "Footpath below Dhara slope, Balgarden",
    lat: 34.0349, lng: 74.8006, sev: "L1.5", damage: "No damage", status: "DRAFT",
    reporterId: DEMO_CITIZEN_ID, reporterRole: "CITIZEN", phone: DEMO_CITIZEN_PHONE,
    when: iso(0, 8, 55), remarks: "Barricading tape requested before the evening school return.",
    withPhotos: false,
  },
];

function seedAll() {
  for (const s of SEEDS) {
    const id = ++nextId;
    const incident: Incident = {
      id,
      reporter_id: s.reporterId ?? 2001,
      reporter_phone: s.phone ?? "+91 90000 00101",
      reporter_role: s.reporterRole ?? "OFFICIAL",
      reporter_designation: s.reporterId ? null : "Tehsildar, Srinagar North",
      incident_category: s.cat,
      is_drill: s.drill ?? false,
      incident_datetime: s.when,
      district: s.district,
      tehsil: s.tehsil,
      village_or_ward: null,
      incident_location: s.place,
      description: s.desc,
      incident_details: s.details ?? null,
      latitude: s.lat,
      longitude: s.lng,
      damage_situation: s.damage,
      severity_level: s.sev,
      casualties: s.counts?.casualties ?? 0,
      people_missing: s.counts?.people_missing ?? 0,
      minor_injuries: s.counts?.minor_injuries ?? 0,
      major_injuries: s.counts?.major_injuries ?? 0,
      houses_completely_damaged: s.counts?.houses_completely_damaged ?? 0,
      houses_partially_damaged: s.counts?.houses_partially_damaged ?? 0,
      roads_damaged_over_50_percent: s.counts?.roads_damaged_over_50_percent ?? 0,
      additional_remarks: s.remarks ?? null,
      voice_message_required: s.voice ?? false,
      medical_support_required: s.medical ?? false,
      departmental_details: s.dept ?? {},
      status: s.status,
      created_at: s.when,
    };
    incidents.push(incident);

    if (s.withPhotos) {
      const count = 3 + (id % 2);
      for (let p = 1; p <= count; p++) {
        photos.push({
          id: nextPhotoId++,
          incident_id: id,
          original_filename: `photo-${p}.jpg`,
          content_type: "image/svg+xml",
          size_bytes: 48000 + p * 1200,
          created_at: s.when,
          source: "camera",
          capture_latitude: s.lat + (p - 2) * 0.0002,
          capture_longitude: s.lng + (p - 2) * 0.0002,
          capture_accuracy_m: 8 + p,
          captured_at: s.when,
          svg: photoSvg(p, s.cat.split(" ")[0], (id * 47 + p * 90) % 360),
        });
      }
    }
    if (s.voice) {
      voices.push({ id: nextVoiceId++, incident_id: id, content_type: "audio/wav", size_bytes: 64128, created_at: s.when });
    }
    const statusFlow: Array<[string, string | null]> = [["REPORTED", null], ...(s.history ?? [])];
    let prev: string | null = null;
    let step = 0;
    for (const [to, note] of statusFlow) {
      updates.push({
        id: nextUpdateId++,
        incident_id: id,
        kind: "STATUS_CHANGE",
        from_status: prev,
        to_status: to,
        note,
        author_id: prev === null ? (s.reporterId ?? 2001) : 2001,
        author_role: prev === null ? (s.reporterRole ?? "OFFICIAL") : "OFFICIAL",
        author_designation: prev === null ? null : "Tehsildar, Srinagar North",
        created_at: new Date(new Date(s.when).getTime() + step++ * 50 * 60000).toISOString(),
      });
      prev = to;
    }
  }
  incidents.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

seedAll();

/* --------------------------------- helpers -------------------------------- */

const STAFF_ROLES = ["OFFICIAL", "ADMIN", "SUPER_ADMIN"];

function summary(i: Incident) {
  const {
    id, reporter_id, incident_category, is_drill, incident_datetime, district, tehsil,
    description, latitude, longitude, status, created_at,
  } = i;
  return { id, reporter_id, incident_category, is_drill, incident_datetime, district, tehsil, description, latitude, longitude, status, created_at };
}

function adminView(i: Incident) {
  return { ...summary(i), reporter_phone: i.reporter_phone, reporter_role: i.reporter_role, reporter_designation: i.reporter_designation, incident_location: i.incident_location, incident_details: i.incident_details, village_or_ward: i.village_or_ward, damage_situation: i.damage_situation, severity_level: i.severity_level, casualties: i.casualties, people_missing: i.people_missing, minor_injuries: i.minor_injuries, major_injuries: i.major_injuries, houses_completely_damaged: i.houses_completely_damaged, houses_partially_damaged: i.houses_partially_damaged, roads_damaged_over_50_percent: i.roads_damaged_over_50_percent, additional_remarks: i.additional_remarks, voice_message_required: i.voice_message_required, medical_support_required: i.medical_support_required, departmental_details: i.departmental_details };
}

function bearerUser(req: IncomingMessage): Account | null {
  const h = req.headers.authorization ?? "";
  const m = /^Bearer demo\.(\d+)\./.exec(h);
  if (!m) return null;
  const acc = accounts.find((a) => a.id === Number(m[1]));
  return acc && acc.is_active ? acc : null;
}

function issueTokens(acc: Account) {
  const access = `demo.${acc.id}.${Math.random().toString(36).slice(2)}`;
  const refresh = `ref.${acc.id}.${Math.random().toString(36).slice(2)}`;
  refreshTokens.set(refresh, acc.id);
  return { access_token: access, refresh_token: refresh };
}

// A short voice note as a real, playable WAV file (2 s, 8 kHz, 16-bit).
function voiceWav(): Buffer {
  const rate = 8000;
  const seconds = 2;
  const n = rate * seconds;
  const data = Buffer.alloc(44 + n * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + n * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); // PCM
  data.writeUInt16LE(1, 22); // mono
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = Math.min(1, t * 4, (seconds - t) * 4);
    const v = Math.sin(2 * Math.PI * 440 * t) * 0.55 * env + Math.sin(2 * Math.PI * 660 * t) * 0.25 * env;
    data.writeInt16LE(Math.round(v * 32767 * 0.6), 44 + i * 2);
  }
  return data;
}
const VOICE = voiceWav();

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

async function readJson(req: IncomingMessage): Promise<any> {
  const raw = (await readBody(req)).toString("utf8");
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(text);
}

function sendError(res: ServerResponse, status: number, detail: string) {
  sendJson(res, status, { detail });
}

/** Minimal multipart/form-data parser (files + fields). */
async function readForm(req: IncomingMessage): Promise<{ fields: Record<string, string>; files: { name: string; type: string; data: Buffer }[] }> {
  const type = req.headers["content-type"] ?? "";
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
  if (!m) return { fields: {}, files: [] };
  const boundary = Buffer.from("--" + (m[1] ?? m[2]));
  const buf = await readBody(req);
  const fields: Record<string, string> = {};
  const files: { name: string; type: string; data: Buffer }[] = [];

  let pos = buf.indexOf(boundary);
  while (pos !== -1) {
    const next = buf.indexOf(boundary, pos + boundary.length);
    if (next === -1) break;
    const part = buf.subarray(pos + boundary.length + 2, next - 2); // strip CRLF around
    if (part.length) {
      const headerEnd = part.indexOf("\r\n\r\n");
      if (headerEnd !== -1) {
        const head = part.subarray(0, headerEnd).toString("utf8");
        const body = part.subarray(headerEnd + 4);
        const nameM = /name="([^"]*)"/i.exec(head);
        const fileM = /filename="([^"]*)"/i.exec(head);
        const typeM = /content-type:\s*([^\r\n]+)/i.exec(head);
        if (fileM) files.push({ name: fileM[1], type: typeM?.[1]?.trim() ?? "application/octet-stream", data: body });
        else if (nameM) fields[nameM[1]] = body.toString("utf8");
      }
    }
    pos = next;
  }
  return { fields, files };
}

function page(list: Incident[], url: URL) {
  const limit = Number(url.searchParams.get("limit") ?? 20);
  const offset = Number(url.searchParams.get("offset") ?? 0);
  return list.slice(offset, offset + limit).map(summary);
}

function digits(s: string): string {
  return s.replace(/\D/g, "");
}

/* --------------------------------- routing -------------------------------- */

interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  user: Account | null;
  params: Record<string, string>;
}

type Handler = (ctx: Ctx) => Promise<void>;

const routes: Array<{ method: string; test: RegExp; names: string[]; handle: Handler }> = [];

function route(method: string, pattern: string, handle: Handler) {
  const names = [...pattern.matchAll(/:([a-zA-Z]+)/g)].map((m) => m[1]);
  const re = new RegExp("^" + pattern.replace(/:[^/]+/g, "([^/]+)") + "$");
  routes.push({
    method,
    test: re,
    handle,
    names,
  });
}

/* ---- auth ---- */

route("POST", "/api/v1/auth/citizen/request-otp", async ({ res }) => {
  sendJson(res, 200, { detail: "Demo mode: any 6-digit code will sign you in." });
});

route("POST", "/api/v1/auth/citizen/verify-otp", async ({ res }) => {
  const acc = accounts.find((a) => a.id === DEMO_CITIZEN_ID)!;
  const t = issueTokens(acc);
  sendJson(res, 200, { ...t, user_id: acc.id, role: acc.role });
});

route("POST", "/api/v1/auth/staff/login", async ({ req, res }) => {
  const { phone, password } = await readJson(req);
  const acc = accounts.find((a) => STAFF_ROLES.includes(a.role) && digits(a.phone) === digits(String(phone ?? "")));
  if (!acc || acc.password !== password) return sendError(res, 401, "Wrong phone number or password.");
  if (!acc.is_active) return sendError(res, 403, "This account has been deactivated.");
  const t = issueTokens(acc);
  sendJson(res, 200, {
    ...t,
    user_id: acc.id,
    role: acc.role,
    designation: acc.designation,
    department: acc.department,
    assigned_district: acc.assigned_district,
    assigned_tehsil: acc.assigned_tehsil,
    must_change_password: acc.must_change_password,
  });
});

route("POST", "/api/v1/auth/refresh", async ({ req, res }) => {
  const { refresh_token } = await readJson(req);
  const id = refreshTokens.get(String(refresh_token));
  if (!id) return sendError(res, 401, "Session expired. Sign in again.");
  refreshTokens.delete(String(refresh_token));
  const acc = accounts.find((a) => a.id === id)!;
  const t = issueTokens(acc);
  sendJson(res, 200, { ...t, role: acc.role });
});

route("POST", "/api/v1/auth/logout", async ({ req, res }) => {
  const { refresh_token } = await readJson(req);
  refreshTokens.delete(String(refresh_token));
  sendJson(res, 200, { ok: true });
});

route("POST", "/api/v1/auth/staff/change-password", async ({ req, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const { current_password, new_password } = await readJson(req);
  if (current_password !== user.password) return sendError(res, 400, "The current password is wrong.");
  if (String(new_password ?? "").length < 12) return sendError(res, 400, "The new password must be at least 12 characters.");
  user.password = String(new_password);
  user.must_change_password = false;
  sendJson(res, 200, { ok: true });
});

/* ---- options ---- */

route("GET", "/api/v1/incidents/options", async ({ res }) => {
  sendJson(res, 200, { incident_categories: CATEGORIES, damage_situations: DAMAGE_SITUATIONS, severity_levels: SEVERITY_LEVELS, districts: Object.keys(DISTRICT_TEHSILS) });
});

route("GET", "/api/v1/incidents/options/tehsils", async ({ url, res }) => {
  const district = url.searchParams.get("district") ?? "";
  sendJson(res, 200, { tehsils: DISTRICT_TEHSILS[district] ?? [] });
});

/* ---- public (landing page) ---- */

route("GET", "/api/v1/public/stats", async ({ res }) => {
  const visible = incidents.filter((i) => i.status !== "DRAFT");
  sendJson(res, 200, {
    total: visible.length,
    resolved: visible.filter((i) => i.status === "RESOLVED").length,
    in_progress: visible.filter((i) => ["ACKNOWLEDGED", "IN_PROGRESS"].includes(i.status)).length,
    districts: Object.keys(DISTRICT_TEHSILS).length,
    recent: visible.slice(0, 5).map((i) => ({
      id: i.id,
      category: i.incident_category,
      district: i.district,
      tehsil: i.tehsil,
      status: i.status,
      created_at: i.created_at,
    })),
  });
});

/* ---- incidents ---- */

route("POST", "/api/v1/incidents", async ({ req, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const body = await readJson(req);
  const key = String(req.headers["idempotency-key"] ?? "");
  if (key && idempotency.has(key)) {
    const existing = incidents.find((i) => i.id === idempotency.get(key));
    if (existing) return sendJson(res, 200, summary(existing));
  }
  if (!body.description || String(body.description).trim().length < 10) {
    return sendError(res, 422, "Description must be at least 10 characters.");
  }
  const now = new Date().toISOString();
  const incident: Incident = {
    id: ++nextId,
    reporter_id: user.id,
    reporter_phone: user.phone,
    reporter_role: user.role,
    reporter_designation: user.designation,
    incident_category: body.incident_category || null,
    is_drill: !!body.is_drill,
    incident_datetime: body.incident_datetime ?? now,
    district: body.district ?? null,
    tehsil: body.tehsil ?? null,
    village_or_ward: body.village_or_ward ?? null,
    incident_location: body.incident_location ?? null,
    description: String(body.description).trim(),
    incident_details: body.incident_details ?? null,
    latitude: Number(body.latitude) || 34.0837,
    longitude: Number(body.longitude) || 74.7973,
    damage_situation: body.damage_situation ?? null,
    severity_level: body.severity_level ?? null,
    casualties: Number(body.casualties ?? 0),
    people_missing: Number(body.people_missing ?? 0),
    minor_injuries: Number(body.minor_injuries ?? 0),
    major_injuries: Number(body.major_injuries ?? 0),
    houses_completely_damaged: Number(body.houses_completely_damaged ?? 0),
    houses_partially_damaged: Number(body.houses_partially_damaged ?? 0),
    roads_damaged_over_50_percent: Number(body.roads_damaged_over_50_percent ?? 0),
    additional_remarks: body.additional_remarks ?? null,
    voice_message_required: !!body.voice_message_required,
    medical_support_required: !!body.medical_support_required,
    departmental_details: body.departmental_details ?? {},
    status: "DRAFT",
    created_at: now,
  };
  incidents.unshift(incident);
  if (key) idempotency.set(key, incident.id);
  sendJson(res, 200, summary(incident));
});

route("GET", "/api/v1/incidents/my", async ({ url, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const mine = incidents.filter((i) => i.reporter_id === user.id);
  sendJson(res, 200, page(mine, url));
});

route("GET", "/api/v1/incidents/assigned", async ({ url, res, user }) => {
  if (!user || user.role !== "OFFICIAL" || !user.assigned_district || !user.assigned_tehsil) {
    sendJson(res, 200, []);
    return;
  }
  const mine = incidents.filter(
    (i) => i.status !== "DRAFT" && i.district === user.assigned_district && i.tehsil === user.assigned_tehsil,
  );
  sendJson(res, 200, page(mine, url));
});

route("GET", "/api/v1/incidents/:id", async ({ params, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const id = Number(params.id);
  const i = incidents.find((x) => x.id === id);
  if (!i || (i.status === "DRAFT" && i.reporter_id !== user.id)) return sendError(res, 404, "Report not found.");
  sendJson(res, 200, summary(i));
});

route("GET", "/api/v1/incidents/:id/photos", async ({ params, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const id = Number(params.id);
  const list = photos.filter((p) => p.incident_id === id).map(({ svg: _svg, ...rest }) => rest);
  sendJson(res, 200, list);
});

route("GET", "/api/v1/incidents/:id/photos/:pid/image", async ({ params, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const pid = Number(params.pid);
  const p = photos.find((x) => x.id === pid);
  if (!p) return sendError(res, 404, "No such photo.");
  const buf = Buffer.from(p.svg, "utf8");
  res.writeHead(200, { "Content-Type": "image/svg+xml; charset=utf-8", "Content-Length": buf.length, "Cache-Control": "no-store" });
  res.end(buf);
});

route("POST", "/api/v1/incidents/:id/photos", async ({ params, req, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const id = Number(params.id);
  const incident = incidents.find((i) => i.id === id);
  if (!incident) return sendError(res, 404, "Report not found.");
  if (incident.status !== "DRAFT") return sendError(res, 409, "Photos were already added.");
  const form = await readForm(req);
  const files = form.files.filter((f) => f.name !== "captures");
  const captures = JSON.parse(form.fields.captures ?? "[]") as Array<{ latitude: number; longitude: number; accuracy_m: number; captured_at: string }>;
  if (files.length < 3) return sendError(res, 422, "At least 3 photos are required.");
  const made = files.map((f, idx) => {
    const rec: PhotoRec = {
      id: nextPhotoId++,
      incident_id: id,
      original_filename: f.name,
      content_type: f.type,
      size_bytes: f.data.length,
      created_at: new Date().toISOString(),
      source: "camera",
      capture_latitude: captures[idx]?.latitude ?? incident.latitude,
      capture_longitude: captures[idx]?.longitude ?? incident.longitude,
      capture_accuracy_m: captures[idx]?.accuracy_m ?? 12,
      captured_at: captures[idx]?.captured_at ?? new Date().toISOString(),
      svg: photoSvg(idx + 1, incident.incident_category?.split(" ")[0] ?? "Incident", (id * 47 + idx * 90) % 360),
    };
    photos.push(rec);
    return { id: rec.id, original_filename: rec.original_filename, content_type: rec.content_type, size_bytes: rec.size_bytes };
  });
  incident.status = "REPORTED";
  updates.push({ id: nextUpdateId++, incident_id: id, kind: "STATUS_CHANGE", from_status: "DRAFT", to_status: "REPORTED", note: `${files.length} photos verified and submitted.`, author_id: user.id, author_role: user.role, author_designation: user.designation, created_at: new Date().toISOString() });
  sendJson(res, 200, { incident_id: id, uploaded_count: files.length, photos: made });
});

route("GET", "/api/v1/incidents/:id/voice", async ({ params, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const id = Number(params.id);
  sendJson(res, 200, voices.filter((v) => v.incident_id === id));
});

route("POST", "/api/v1/incidents/:id/voice", async ({ params, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const id = Number(params.id);
  if (voices.some((v) => v.incident_id === id)) return sendError(res, 409, "A voice note is already attached.");
  voices.push({ id: nextVoiceId++, incident_id: id, content_type: "audio/webm", size_bytes: 51200, created_at: new Date().toISOString() });
  sendJson(res, 200, { ok: true });
});

route("GET", "/api/v1/incidents/:id/voice/:vid/audio", async ({ res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": VOICE.length, "Cache-Control": "no-store" });
  res.end(VOICE);
});

route("POST", "/api/v1/incidents/:id/status", async ({ params, req, res, user }) => {
  if (!user || !STAFF_ROLES.includes(user.role)) return sendError(res, 403, "Only officials can do that.");
  const id = Number(params.id);
  const incident = incidents.find((i) => i.id === id);
  if (!incident) return sendError(res, 404, "Report not found.");
  const { status, note } = await readJson(req);
  const allowed: Record<string, string[]> = {
    REPORTED: ["ACKNOWLEDGED"],
    ACKNOWLEDGED: ["IN_PROGRESS", "RESOLVED"],
    IN_PROGRESS: ["RESOLVED"],
    RESOLVED: ["IN_PROGRESS"],
  };
  if (!(allowed[incident.status] ?? []).includes(status)) {
    return sendError(res, 422, `Cannot move from ${incident.status} to ${status}.`);
  }
  const from = incident.status;
  incident.status = status;
  updates.push({ id: nextUpdateId++, incident_id: id, kind: "STATUS_CHANGE", from_status: from, to_status: status, note: note ?? null, author_id: user.id, author_role: user.role, author_designation: user.designation, created_at: new Date().toISOString() });
  sendJson(res, 200, { status });
});

route("POST", "/api/v1/incidents/:id/notes", async ({ params, req, res, user }) => {
  if (!user || !STAFF_ROLES.includes(user.role)) return sendError(res, 403, "Only officials can add notes.");
  const id = Number(params.id);
  const { note } = await readJson(req);
  if (!note) return sendError(res, 422, "The note is empty.");
  updates.push({ id: nextUpdateId++, incident_id: id, kind: "NOTE", from_status: null, to_status: null, note, author_id: user.id, author_role: user.role, author_designation: user.designation, created_at: new Date().toISOString() });
  sendJson(res, 200, { ok: true });
});

route("GET", "/api/v1/incidents/:id/updates", async ({ params, res, user }) => {
  if (!user) return sendError(res, 401, "Sign in first.");
  const id = Number(params.id);
  sendJson(res, 200, updates.filter((u) => u.incident_id === id).sort((a, b) => (a.created_at > b.created_at ? 1 : -1)));
});

/* ---- admin ---- */

route("GET", "/api/v1/admin/incidents", async ({ url, res, user }) => {
  if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")) return sendError(res, 403, "Administrators only.");
  const q = url.searchParams;
  let list = incidents.slice();
  if (q.get("status")) list = list.filter((i) => i.status === q.get("status"));
  if (q.get("district")) list = list.filter((i) => i.district === q.get("district"));
  if (q.get("tehsil")) list = list.filter((i) => i.tehsil === q.get("tehsil"));
  if (q.get("category")) list = list.filter((i) => i.incident_category === q.get("category"));
  if (q.get("date_from")) list = list.filter((i) => (i.created_at ?? "") >= q.get("date_from")!);
  if (q.get("date_to")) list = list.filter((i) => (i.created_at ?? "") <= q.get("date_to")!);
  const total = list.length;
  const limit = Number(q.get("limit") ?? 20);
  const offset = Number(q.get("offset") ?? 0);
  sendJson(res, 200, { total, limit, offset, items: list.slice(offset, offset + limit).map(adminView) });
});

route("GET", "/api/v1/admin/accounts", async ({ url, res, user }) => {
  if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")) return sendError(res, 403, "Administrators only.");
  const q = url.searchParams;
  let list = accounts.slice();
  if (user.role === "ADMIN") list = list.filter((a) => a.role !== "ADMIN" && a.role !== "SUPER_ADMIN");
  if (q.get("role")) list = list.filter((a) => a.role === q.get("role"));
  if (q.get("is_active")) list = list.filter((a) => String(a.is_active) === q.get("is_active"));
  if (q.get("q")) {
    const t = q.get("q")!.toLowerCase();
    list = list.filter((a) => [a.phone, a.designation, a.department, a.assigned_district, a.assigned_tehsil].some((v) => v?.toLowerCase().includes(t)));
  }
  const total = list.length;
  const limit = Number(q.get("limit") ?? 20);
  const offset = Number(q.get("offset") ?? 0);
  const items = list.slice(offset, offset + limit).map((a) => ({
    id: a.id, phone: a.phone, role: a.role, designation: a.designation, department: a.department,
    assigned_district: a.assigned_district, assigned_tehsil: a.assigned_tehsil,
    must_change_password: a.must_change_password, is_active: a.is_active,
    created_by_id: a.created_by_id, created_at: a.created_at,
    can_manage: user.role === "SUPER_ADMIN" || a.role === "OFFICIAL",
  }));
  sendJson(res, 200, { total, limit, offset, items });
});

route("POST", "/api/v1/admin/officials", async ({ req, res, user }) => {
  if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")) return sendError(res, 403, "Administrators only.");
  const b = await readJson(req);
  const acc: Account = {
    id: ++nextId + 100000,
    phone: b.phone,
    role: "OFFICIAL",
    designation: b.designation ?? null,
    department: b.department ?? null,
    assigned_district: b.assigned_district ?? null,
    assigned_tehsil: b.assigned_tehsil ?? null,
    must_change_password: true,
    is_active: true,
    created_by_id: user.id,
    created_at: new Date().toISOString(),
    password: b.password ?? "temporary-password-1",
  };
  accounts.push(acc);
  const { password: _p, ...pub } = acc;
  sendJson(res, 200, pub);
});

route("POST", "/api/v1/admin/admins", async ({ req, res, user }) => {
  if (!user || user.role !== "SUPER_ADMIN") return sendError(res, 403, "Only the super administrator can create administrators.");
  const b = await readJson(req);
  const acc: Account = {
    id: ++nextId + 100000,
    phone: b.phone,
    role: "ADMIN",
    designation: b.designation ?? null,
    department: b.department ?? null,
    assigned_district: null,
    assigned_tehsil: null,
    must_change_password: true,
    is_active: true,
    created_by_id: user.id,
    created_at: new Date().toISOString(),
    password: b.password ?? "temporary-password-1",
  };
  accounts.push(acc);
  const { password: _p, ...pub } = acc;
  sendJson(res, 200, pub);
});

route("PATCH", "/api/v1/admin/accounts/:id/active", async ({ req, params, res, user }) => {
  if (!user || user.role !== "SUPER_ADMIN") return sendError(res, 403, "Only the super administrator can do that.");
  const id = Number(params.id);
  const acc = accounts.find((a) => a.id === id);
  if (!acc) return sendError(res, 404, "No such account.");
  const { is_active } = await readJson(req);
  acc.is_active = !!is_active;
  sendJson(res, 200, { ok: true });
});

route("POST", "/api/v1/admin/accounts/:id/reset-password", async ({ req, params, res, user }) => {
  if (!user || user.role !== "SUPER_ADMIN") return sendError(res, 403, "Only the super administrator can do that.");
  const id = Number(params.id);
  const acc = accounts.find((a) => a.id === id);
  if (!acc) return sendError(res, 404, "No such account.");
  const { temporary_password } = await readJson(req);
  acc.password = String(temporary_password);
  acc.must_change_password = true;
  sendJson(res, 200, { ok: true });
});

/* --------------------------------- plugin --------------------------------- */

function install(server: { middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void) => unknown } }) {
  // A connect middleware ahead of Vite's own stack: /api requests are
  // answered here and never passed on; anything else falls through.
  server.middlewares.use((req, res, next) => {
    void (async () => {
      let handled = true;
      try {
        const url = new URL(req.url ?? "/", "http://demo.local");
        if (!url.pathname.startsWith("/api/")) {
          handled = false;
          next();
          return;
        }
        const match = routes.find((r) => r.method === req.method && r.test.test(url.pathname));
        if (!match) {
          sendError(res, 404, `No such endpoint: ${req.method} ${url.pathname}`);
          return;
        }
        const values = match.test.exec(url.pathname)!.slice(1);
        const params = Object.fromEntries(match.names.map((n, i) => [n, values[i]]));
        await match.handle({ req, res, url, user: bearerUser(req), params });
        if (!res.writableEnded) sendError(res, 500, "The demo backend failed to answer.");
      } catch (e) {
        if (!res.writableEnded) sendError(res, 500, "The demo backend had a problem. Try again.");
        console.error("[mock]", req.method, req.url, e);
      } finally {
        // Drain any unread request body so the socket can be reused cleanly.
        if (handled && !req.readableEnded) req.resume();
      }
    })();
  });
}

export function mockApiPlugin(): Plugin {
  return {
    name: "resqgrid-demo-backend",
    configureServer(server) {
      install(server);
    },
    configurePreviewServer(server) {
      install(server);
    },
  };
}
