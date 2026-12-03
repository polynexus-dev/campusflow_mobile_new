export type ClearanceCadence = "semester_end" | "year_end";
export type ClearancePurpose = "periodic" | "final_exit";
export type ClearanceApprovalMode = "sequential" | "parallel";
export type ClearanceFlowStatus = "draft" | "published";

export interface ClearanceDesk {
  id: number;
  name: string;
  code: string;
  responsible_group: string;
  linked_module?: string | null;
  order: number;
  is_active: boolean;
}

export interface ClearanceDeskPayload {
  name: string;
  code: string;
  responsible_group: string;
  linked_module?: string | null;
  order?: number;
  is_active?: boolean;
}

export interface ClearanceSettings {
  cadence: ClearanceCadence;
}

export interface ApproverCandidate {
  id: number;
  username: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;
  role?: string;
}

export interface ClearanceFlowStep {
  id?: number;
  order: number;
  title: string;
  instructions?: string;
  approver_type: "desk" | "hod" | "user" | string;
  desk?: number | null;
  desk_name?: string | null;
  approver_user?: number | null;
  linked_module?: string | null;
}

export interface ClearanceFlow {
  id: number;
  name: string;
  description?: string;
  department?: number | null;
  department_name?: string | null;
  purpose: ClearancePurpose;
  approval_mode: ClearanceApprovalMode;
  status: ClearanceFlowStatus;
  allow_student_apply: boolean;
  applies_to_programs?: number[];
  applies_to_semesters?: number[];
  steps?: ClearanceFlowStep[];
  is_applied?: boolean;
  has_applied?: boolean;
  request_id?: number | null;
  created_at?: string;
}

export interface ClearanceFlowPayload {
  name: string;
  description?: string;
  department?: number | null;
  purpose: ClearancePurpose;
  approval_mode: ClearanceApprovalMode;
  status: ClearanceFlowStatus;
  allow_student_apply: boolean;
  applies_to_programs?: number[];
  applies_to_semesters?: number[];
  steps: ClearanceFlowStep[];
}

export interface LaunchFlowPayload {
  department_id?: number;
  program_id?: number;
  semester?: number;
  student_ids?: number[];
}

export interface ClearanceItem {
  id: number;
  request_id?: number;
  desk_name: string;
  step_title?: string;
  order?: number;
  status: "pending" | "cleared" | "rejected" | string;
  remarks: string | null;
  resubmission_note?: string | null;
  cleared_by_name: string | null;
  cleared_at: string | null;
  student_name?: string;
  student_id?: string;
  department?: string;
  flow_name?: string;
}

export interface ClearanceRequest {
  id: number;
  student?: number;
  student_id?: string;
  student_name?: string;
  department?: string | null;
  flow?: number | null;
  flow_name?: string | null;
  purpose?: ClearancePurpose;
  cycle_type?: string;
  status: string;
  term_name: string | null;
  academic_year_name: string | null;
  items: ClearanceItem[];
  completed_at: string | null;
  submitted_at?: string | null;
  received_at?: string | null;
}

export interface ClearanceStatus {
  is_cleared: boolean;
  cycle_type: string;
  request: ClearanceRequest | null;
}

export interface ClearanceCertificate {
  student_id: string;
  student_name: string;
  department: string | null;
  cleared_on: string;
  verification_token?: string;
  qr_url?: string;
  desks: {
    desk: string;
    cleared_by: string | null;
    cleared_at: string | null;
    remarks: string | null;
  }[];
}

export interface ClearanceSubmission {
  id: number;
  request_id?: number;
  student_id?: string;
  student_name?: string;
  department?: string | null;
  flow_name?: string | null;
  status: string;
  note?: string | null;
  submitted_at?: string | null;
  received_at?: string | null;
}

export interface ClearanceInboxSummary {
  pending_count: number;
}
