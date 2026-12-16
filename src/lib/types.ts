export type Role = "CITIZEN" | "OFFICIAL" | "ADMIN" | "SUPER_ADMIN";

export interface Session {
  accessToken: string;
  refreshToken: string;
  userId: number;
  role: Role;
  designation?: string | null;
  department?: string | null;
  assignedDistrict?: string | null;
  assignedTehsil?: string | null;
  mustChangePassword?: boolean;
}

export interface IncidentOptions {
  incident_categories: string[];
  damage_situations: string[];
  severity_levels: string[];
  districts: string[];
}

export interface IncidentSummary {
  id: number;
  reporter_id: number;
  incident_category: string | null;
  is_drill: boolean | null;
  incident_datetime: string | null;
  district: string | null;
  tehsil: string | null;
  description: string;
  latitude: number;
  longitude: number;
  status: string;
  created_at: string;
}

export interface AdminIncident extends IncidentSummary {
  reporter_phone: string | null;
  reporter_role: string;
  reporter_designation: string | null;
  incident_location: string | null;
  incident_details: string | null;
  village_or_ward: string | null;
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
}

export interface AdminIncidentList {
  total: number;
  limit: number;
  offset: number;
  items: AdminIncident[];
}

export interface ManagedAccount {
  id: number;
  phone: string | null;
  role: string;
  designation: string | null;
  department: string | null;
  assigned_district: string | null;
  assigned_tehsil: string | null;
  must_change_password: boolean;
  is_active: boolean;
  created_by_id: number | null;
}

export interface PhotoUploadResult {
  incident_id: number;
  uploaded_count: number;
  photos: { id: number; original_filename: string; content_type: string; size_bytes: number }[];
}

export interface IncidentPhoto {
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
}

export interface IncidentVoiceNote {
  id: number;
  incident_id: number;
  content_type: string;
  size_bytes: number;
  created_at: string;
}

export interface IncidentUpdate {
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

export interface AccountItem extends ManagedAccount {
  created_at: string;
  can_manage: boolean;
}

export interface AccountList {
  total: number;
  limit: number;
  offset: number;
  items: AccountItem[];
}

export type AnyIncident = IncidentSummary | AdminIncident;

export function isAdminIncident(i: AnyIncident): i is AdminIncident {
  return "severity_level" in i;
}