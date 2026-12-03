export interface TodayPeriod {
  id: number;
  name: string;
  subject: string;
  classroom?: string;
  classroom_name?: string;
  start_time: string;
  end_time: string;
  meeting_url?: string | null;
  meeting_provider?: string | null;
  attendance_marked_count?: number;
  attendance_pending?: boolean;
  code?: string;
}

export interface DepartmentItem {
  id: number;
  name: string;
  code: string;
}

export interface SectionItem {
  id: number;
  name?: string;
  section_division?: string;
  semester?: string;
  academic_year?: string;
}

export interface TodayScheduleResponse {
  date: string;
  periods: TodayPeriod[];
}

export interface ScheduleSlot {
  id?: number;
  course: number;
  course_code?: string;
  course_name?: string;
  faculty?: number;
  faculty_name?: string;
  classroom: number;
  classroom_name?: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  semester?: string;
  academic_year?: string;
  date?: string;
}

export interface LectureSession {
  id: number;
  schedule_id?: number;
  name: string;
  subject: string;
  faculty?: number;
  teacher_name?: string;
  classroom: number;
  classroom_name?: string;
  start_time: string;
  end_time: string;
  code?: string;
  meeting_url?: string | null;
  meeting_provider?: string | null;
}

export interface StudentRosterItem {
  id: number;
  user_id: number;
  student_id: string;
  user: {
    username: string;
    first_name: string;
    last_name: string;
    email: string;
  };
  department: string;
  section_division?: string;
}

export interface ManualAttendanceRequest {
  id: number;
  student_id: string;
  username: string;
  full_name: string;
  reason: string;
  requested_at: string;
}

export interface DeviceResetRequest {
  id: number;
  student_id: string;
  full_name: string;
  reason: string;
  requested_at: string;
}

export interface SyllabusTopic {
  id: number;
  title: string;
  unit_number?: number;
  unit_title?: string;
  is_completed: boolean;
  completion_date?: string | null;
}

export interface ValuationBundle {
  id: number;
  bundle_code: string;
  course_code: string;
  course_name: string;
  total_papers: number;
  graded_papers: number;
  deadline?: string;
  papers?: Array<{
    id: number;
    student_anonymous_code?: string;
    status: "pending" | "graded";
    total_marks?: number;
    document_url?: string;
  }>;
}

export interface LeaveApplicationPayload {
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  substitute_faculty_id?: number;
}

export interface SubstitutionRequest {
  id: number;
  applicant_name: string;
  applicant_department?: string;
  date_from: string;
  date_to: string;
  reason: string;
  course_details?: string;
  status: "pending" | "approved" | "rejected";
}
