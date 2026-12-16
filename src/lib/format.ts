import { ApiError } from "./client";

export const PHONE_RE = /^\+[1-9]\d{7,14}$/;

/** Accepts 98xxxxxxxx, 098xxxxxxxx, 91 98xxxxxxxx or +91 98xxxxxxxx. */
export function normalizePhone(input: string): string {
  const s = input.replace(/[\s\-()]/g, "");
  if (s.startsWith("+")) return s;
  if (/^0?\d{10}$/.test(s)) return "+91" + s.replace(/^0/, "");
  if (/^91\d{10}$/.test(s)) return "+" + s;
  return s;
}

export function errMsg(e: unknown): string {
  return e instanceof ApiError ? e.message : "Something went wrong. Try again.";
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
}

/** Value for <input type="datetime-local"> in the user's own time zone. */
export function localInputNow(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export const DEPARTMENTS: [key: string, label: string][] = [
  ["medical_care_public_health", "Medical care and public health"],
  ["sanitation_sewerage", "Sanitation and sewerage"],
  ["power_electricity", "Power and electricity"],
  ["transport", "Transport"],
  ["search_and_rescue", "Search and rescue"],
  ["public_works_engineering", "Public works and engineering"],
  ["food_and_supplies", "Food and supplies"],
  ["drinking_water", "Drinking water"],
  ["relief_camps", "Relief camps"],
  ["law_order_traffic", "Law, order and traffic"],
  ["flood_water_control", "Flood and water control"],
  ["evacuation", "Evacuation"],
];

export const COUNT_FIELDS: [key: string, label: string][] = [
  ["casualties", "Casualties"],
  ["people_missing", "People missing"],
  ["minor_injuries", "Minor injuries"],
  ["major_injuries", "Major injuries"],
  ["houses_completely_damaged", "Houses completely damaged"],
  ["houses_partially_damaged", "Houses partially damaged"],
  ["roads_damaged_over_50_percent", "Roads damaged over 50%"],
];

export const ROLE_LABEL: Record<string, string> = {
  CITIZEN: "Citizen",
  OFFICIAL: "Field official",
  ADMIN: "Administrator",
  SUPER_ADMIN: "Super administrator",
};

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft, needs photos",
  REPORTED: "Reported",
  ACKNOWLEDGED: "Acknowledged",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
};

/** Mirrors the backend's allowed moves, so the screen only offers valid ones. */
export const NEXT_STATUS: Record<string, { to: string; label: string }[]> = {
  REPORTED: [{ to: "ACKNOWLEDGED", label: "Acknowledge" }],
  ACKNOWLEDGED: [
    { to: "IN_PROGRESS", label: "Start work" },
    { to: "RESOLVED", label: "Mark resolved" },
  ],
  IN_PROGRESS: [{ to: "RESOLVED", label: "Mark resolved" }],
  RESOLVED: [{ to: "IN_PROGRESS", label: "Reopen" }],
};

export const STAFF_ROLES = ["OFFICIAL", "ADMIN", "SUPER_ADMIN"];
