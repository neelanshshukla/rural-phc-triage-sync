export type SyncState = 'QUEUED' | 'SENDING' | 'ACKED' | 'FAILED' | 'REJECTED';

export type TriageLevel = 'ROUTINE' | 'NEEDS_REVIEW' | 'REFER_24H' | 'REFER_NOW';

export type VisitType = 'ANC' | 'CHILD_HEALTH' | 'GENERAL_REFERRAL';

export interface VisitRecord {
  record_id: string;
  device_id: string;
  schema_version: string;
  seq?: number;
  created_at: string;
  state: SyncState;
  payload_sha256: string;
  consent: boolean;
  patient_name: string;
  age_years: number | null;
  village: string;
  visit_type: VisitType;
  pregnant: boolean;
  severe_headache: boolean;
  blurred_vision: boolean;
  high_fever: boolean;
  follow_up_24h: boolean;
  notes: string;
  triage: TriageLevel;
  triage_reasons: string[];
  qr_token: string;
  token_expires_at: string;
  reject_reason?: string;
}

export interface ServerAuditEntry {
  seq: number;
  record_id: string;
  event: 'UPSERT' | 'CONFLICT_LOGGED' | 'DUPLICATE_SKIPPED';
  triage: TriageLevel;
  timestamp: string;
  prev_hash: string;
  entry_hash: string;
}
