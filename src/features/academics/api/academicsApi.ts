import httpClient from "@services/api/httpClient";

export interface CourseAward {
  id: number;
  course_code: string;
  course_name: string;
  credits: number;
  total_marks: number | null;
  max_marks: number | null;
  grade_letter: string;
  grade_points: number;
  is_pass: boolean;
  attempt_number: number;
}

export interface TermSheet {
  id: number;
  term_name: string;
  academic_year_name: string;
  semester_number: number | null;
  credits_registered: number;
  credits_earned: number;
  sgpa: number | null;
  backlog_count: number;
  result_status: string;
  courses: CourseAward[];
}

export interface Transcript {
  student_id: string;
  cgpa: number | null;
  credits_earned: number;
  active_backlog_count: number;
  highest_semester_cleared: number;
  terms: TermSheet[];
}

export const academicsApi = {
  // Only published term grade sheets are returned.
  getMyTranscript: async (): Promise<Transcript> => {
    const response = await httpClient.get("api/academics/my-transcript/");
    return response.data;
  },
};
