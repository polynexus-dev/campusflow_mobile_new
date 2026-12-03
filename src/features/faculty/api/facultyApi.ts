import httpClient from "@services/api/httpClient";
import type {
  DeviceResetRequest,
  FacultyLeaveRecord,
  LeaveApplicationPayload,
  LeaveApprovalRequest,
  LeaveBalanceItem,
  LeaveTypeItem,
  ManualAttendanceRequest,
  ScheduleSlot,
  StudentRosterItem,
  SyllabusTopic,
  TodayScheduleResponse,
  ValuationBundle,
} from "../types";

export const facultyApi = {
  // Feature 1: Dashboard & Today's Schedule
  getTodaySchedule: async (): Promise<TodayScheduleResponse> => {
    try {
      const response = await httpClient.get("/schedule/today/");
      if (response.data?.periods && response.data.periods.length > 0) {
        return response.data;
      }
    } catch (err: any) {
      if (err?.response?.status !== 404) {
        throw err;
      }
    }

    // Fallback to /schedules/?day_of_week=Today if /schedule/today/ is empty or 404
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayName = days[new Date().getDay()];
    const schedRes = await httpClient.get("/schedules/", { params: { day_of_week: todayName } });
    const list = Array.isArray(schedRes.data) ? schedRes.data : schedRes.data.results || [];
    return {
      date: new Date().toISOString().split("T")[0],
      periods: list.map((s: any) => ({
        id: s.id,
        schedule_id: s.id,
        name: s.course_name || s.name || "Lecture",
        subject: s.course_code || s.subject || "COURSE",
        classroom: s.classroom_name || s.classroom || "Room 101",
        classroom_name: s.classroom_name || s.classroom || "Room 101",
        start_time: s.start_time,
        end_time: s.end_time,
        attendance_pending: true,
      })),
    };
  },

  getUnreadNotificationsCount: async (): Promise<number> => {
    try {
      const response = await httpClient.get("/notifications/unread-count/");
      return response.data.unread_count ?? response.data.count ?? 0;
    } catch {
      return 0;
    }
  },

  getNotifications: async () => {
    const response = await httpClient.get("/notifications/");
    return response.data;
  },

  // Feature 2: Timetable & Schedule Management
  getSchedules: async (params?: {
    date?: string;
    day_of_week?: string;
    department_id?: number;
    semester?: string;
    academic_year?: string;
  }) => {
    try {
      const response = await httpClient.get("/schedules/", { params });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response = await httpClient.get("/schedules", { params });
        return response.data;
      }
      throw err;
    }
  },

  createSchedule: async (data: Partial<ScheduleSlot>) => {
    try {
      const response = await httpClient.post("/schedules/", data);
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response = await httpClient.post("/schedules", data);
        return response.data;
      }
      throw err;
    }
  },

  // Feature 3: Lecture Management & Launch
  getLectures: async (params?: { date?: string; department_id?: number; faculty_id?: number }) => {
    const response = await httpClient.get("/lectures/", { params });
    return response.data;
  },

  createLecture: async (data: {
    name: string;
    subject: string;
    classroom: number;
    start_time: string;
    end_time: string;
    meeting_url?: string;
    meeting_provider?: string;
  }) => {
    const response = await httpClient.post("/lectures/", data);
    return response.data;
  },

  generateLectureCode: async (
    lectureId: number,
    coords?: { latitude: number; longitude: number; geofence_radius_m?: number }
  ): Promise<{ code: string; lecture_id: number }> => {
    const payload = coords
      ? {
          ...coords,
          latitude: Number(coords.latitude.toFixed(6)),
          longitude: Number(coords.longitude.toFixed(6)),
        }
      : {};
    const response = await httpClient.post(
      `/lectures/${lectureId}/generate-code/`,
      payload
    );
    return response.data;
  },

  // Feature 4: Classroom & Live Attendance
  lecturerCheckIn: async (
    lectureId: number,
    latitude: number,
    longitude: number,
    geofenceRadiusM = 10
  ) => {
    const response = await httpClient.post("/lecturer/check-in/", {
      lecture_id: lectureId,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      geofence_radius_m: geofenceRadiusM,
    });
    return response.data;
  },

  startAttendance: async (lectureId: number, durationMinutes: number = 15) => {
    const response = await httpClient.post("/lecturer/start-attendance/", {
      lecture_id: lectureId,
      duration_minutes: durationMinutes,
    });
    return response.data;
  },

  getLiveAttendanceStatus: async (lectureId: number) => {
    const response = await httpClient.get(`/lecturer/status/?lecture_id=${lectureId}`);
    return response.data;
  },

  markStaffAttendance: async (formData: FormData) => {
    const response = await httpClient.post("/staff/mark-attendance/", formData, {
      timeout: 45000,
    });
    return response.data;
  },

  // Feature 5: Cascading Manual Roll Call
  getDepartments: async () => {
    try {
      const response = await httpClient.get("/department/");
      return Array.isArray(response.data) ? response.data : response.data.results || [];
    } catch {
      return [];
    }
  },

  getSections: async (departmentId?: number) => {
    try {
      const response = await httpClient.get("/academics/sections/", {
        params: departmentId ? { department_id: departmentId } : {},
      });
      return Array.isArray(response.data) ? response.data : response.data.results || [];
    } catch {
      return [];
    }
  },

  getSectionStudents: async (params: {
    department_id?: number;
    section_division?: string;
    batch_academic_year?: string;
  }): Promise<{ total_count: number; results: StudentRosterItem[] }> => {
    const response = await httpClient.get("/student/user/", { params });
    if (Array.isArray(response.data)) {
      return { total_count: response.data.length, results: response.data };
    }
    return {
      total_count: response.data.total_count ?? response.data.count ?? (response.data.results?.length || 0),
      results: response.data.results || [],
    };
  },

  getRollCallStudents: async (params: {
    lecture_id?: number;
    schedule_id?: number;
    department_id?: number;
    section_division?: string;
  }) => {
    const response = await httpClient.get("/attendance/mark/", { params });
    return response.data;
  },

  submitManualAttendance: async (payload: {
    lecture_id?: number;
    schedule_id?: number;
    student_ids: (number | string)[];
  }) => {
    const response = await httpClient.post("/attendance/mark/", payload);
    return response.data;
  },

  // Feature 6: Student Requests & Device Lock Resets
  getManualRequests: async (lectureId: number): Promise<ManualAttendanceRequest[]> => {
    const response = await httpClient.get(`/lecturer/manual-requests/?lecture_id=${lectureId}`);
    return Array.isArray(response.data) ? response.data : response.data.results || [];
  },

  approveManualRequest: async (requestId: number, action: "approve" | "reject") => {
    const response = await httpClient.post("/lecturer/approve-manual-request/", {
      request_id: requestId,
      action,
    });
    return response.data;
  },

  bulkApproveManualRequests: async (requestIds: number[], action: "approve" | "reject" = "approve") => {
    const response = await httpClient.post("/lecturer/bulk-approve-manual-requests/", {
      request_ids: requestIds,
      action,
    });
    return response.data;
  },

  getDeviceResets: async (): Promise<DeviceResetRequest[]> => {
    const response = await httpClient.get("/lecturer/device-resets/");
    return Array.isArray(response.data) ? response.data : response.data.results || [];
  },

  approveDeviceReset: async (requestId: number, action: "approve" | "reject" = "approve") => {
    const response = await httpClient.post("/lecturer/approve-device-reset/", {
      request_id: requestId,
      action,
    });
    return response.data;
  },

  // Feature 7: Student Directory & Department Onboarding
  searchStudents: async (query: string, departmentId?: number) => {
    const response = await httpClient.get("/student/user/", {
      params: { search: query, ...(departmentId ? { department_id: departmentId } : {}) },
    });
    return Array.isArray(response.data) ? response.data : response.data.results || [];
  },

  registerStudent: async (payload: {
    username: string;
    email: string;
    phone_number?: string;
    password: string;
    password2?: string;
    student_id: string;
    date_of_birth: string;
    program_enrolled_in_id: string | number;
    section_division: string;
    consent_given?: boolean;
  }) => {
    const response = await httpClient.post("/register/student/", {
      ...payload,
      password2: payload.password2 || payload.password,
      consent_given: payload.consent_given ?? true,
    });
    return response.data;
  },

  // Feature 8: Assignments, LMS & Syllabus Tracker
  getAssignments: async () => {
    const response = await httpClient.get("/assignments/");
    return Array.isArray(response.data) ? response.data : response.data.results || [];
  },

  createAssignment: async (payload: {
    title: string;
    description: string;
    due_date: string;
    course_id: number;
    max_marks?: number;
    total_marks?: number;
  }) => {
    const response = await httpClient.post("/assignments/", {
      ...payload,
      max_marks: payload.max_marks ?? payload.total_marks ?? 50,
      total_marks: payload.total_marks ?? payload.max_marks ?? 50,
    });
    return response.data;
  },

  gradeSubmission: async (submissionId: number, marksAwarded: number, feedback: string) => {
    const response = await httpClient.post(`/assignments/submissions/${submissionId}/grade/`, {
      marks_awarded: marksAwarded,
      feedback,
    });
    return response.data;
  },

  getSyllabusTopics: async (courseId: number): Promise<SyllabusTopic[]> => {
    try {
      const response = await httpClient.get("/syllabus-tracker/", { params: { course_id: courseId } });
      return Array.isArray(response.data) ? response.data : response.data.results || response.data.topics || [];
    } catch {
      return [];
    }
  },

  updateSyllabusTopic: async (topicId: number, isCompleted: boolean, completionDate?: string) => {
    const response = await httpClient.post("/syllabus-tracker/update/", {
      topic_id: topicId,
      is_completed: isCompleted,
      completion_date: completionDate || new Date().toISOString().split("T")[0],
    });
    return response.data;
  },

  // Feature 9: Digital Valuation Cockpit & AI Grading
  getAssignedBundles: async (): Promise<ValuationBundle[]> => {
    try {
      const response = await httpClient.get("/valuation/assigned-bundles/");
      return Array.isArray(response.data) ? response.data : response.data.results || [];
    } catch {
      return [];
    }
  },

  gradePaperScript: async (
    paperId: number,
    data: {
      scores?: Record<string, number>;
      question_scores?: Record<string, number>;
      feedback?: string;
      isFinal?: boolean;
    }
  ) => {
    const response = await httpClient.post(`/valuation/papers/${paperId}/grade/`, {
      question_scores: data.scores || data.question_scores || {},
      feedback: data.feedback,
      is_final_submission: data.isFinal ?? true,
    });
    return response.data;
  },

  evaluateWithAI: async (paperId: number) => {
    const response = await httpClient.post("/ai-valuation/evaluate/", {
      paper_id: paperId,
    });
    return response.data;
  },

  // Feature 10: Leaves & Approvals
  getLeaveTypes: async (): Promise<LeaveTypeItem[]> => {
    const response = await httpClient.get("/leave/types/");
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    if (data && typeof data === "object" && "id" in data) return [data];
    return [];
  },

  getMyLeavesSummary: async (): Promise<{
    balances: LeaveBalanceItem[];
    requests: FacultyLeaveRecord[];
  }> => {
    const response = await httpClient.get("/leave/my/");
    const data = response.data || {};
    let balances: LeaveBalanceItem[] = Array.isArray(data.balances) ? data.balances : [];
    const requests: FacultyLeaveRecord[] = Array.isArray(data.requests)
      ? data.requests
      : Array.isArray(data)
      ? data
      : [];

    if (balances.length === 0) {
      try {
        const balRes = await httpClient.get("/leave/balance/");
        if (Array.isArray(balRes.data)) {
          balances = balRes.data;
        } else if (Array.isArray(balRes.data?.results)) {
          balances = balRes.data.results;
        }
      } catch {
        // Optional fallback if no balances allocated yet
      }
    }

    return { balances, requests };
  },

  applyLeave: async (payload: LeaveApplicationPayload) => {
    const response = await httpClient.post("/leave/request/", payload);
    return response.data;
  },

  getMyLeaves: async (): Promise<FacultyLeaveRecord[]> => {
    const response = await httpClient.get("/leave/my/");
    return response.data?.requests || (Array.isArray(response.data) ? response.data : []);
  },

  getLeaveApprovals: async (): Promise<LeaveApprovalRequest[]> => {
    const response = await httpClient.get("/leave/requests/");
    const data = response.data;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
  },

  actionLeaveRequest: async (requestId: number, action: "approve" | "reject") => {
    const response = await httpClient.post("/leave/action/", {
      request_id: requestId,
      action,
    });
    return response.data;
  },

  getProfile: async () => {
    const response = await httpClient.get("/profile/");
    return response.data;
  },

  updateProfile: async (data: any) => {
    const response = await httpClient.put("/profile/", data);
    return response.data;
  },

  // Feature 11: Documented Pending Actions & Syllabus Coverage Aggregations
  getPendingAttendanceRequests: async (lectureId?: number): Promise<any[]> => {
    if (!lectureId) {
      return [];
    }
    try {
      const response = await httpClient.get(`/lecturer/manual-requests/?lecture_id=${lectureId}`);
      return Array.isArray(response.data) ? response.data : response.data.results || [];
    } catch {
      return [];
    }
  },

  getPendingDeviceResetsCount: async (): Promise<number> => {
    try {
      const response = await httpClient.get("/lecturer/device-resets/");
      const data = response.data;
      if (typeof data?.count === "number") return data.count;
      if (Array.isArray(data)) return data.length;
      if (Array.isArray(data?.results)) return data.results.length;
      return 0;
    } catch {
      return 0;
    }
  },

  getPendingRevaluationsCount: async (): Promise<number> => {
    try {
      const response = await httpClient.get("/exam-administration/revaluation-requests/pending/");
      const data = response.data;
      if (typeof data?.count === "number") return data.count;
      if (Array.isArray(data)) return data.length;
      if (Array.isArray(data?.results)) return data.results.length;
      return 0;
    } catch {
      return 0;
    }
  },

  getClearanceInboxSummary: async (): Promise<{ pending_count: number }> => {
    try {
      const response = await httpClient.get("/clearance/inbox/summary/");
      return {
        pending_count: response.data.pending_count ?? response.data.count ?? 0,
      };
    } catch {
      return { pending_count: 0 };
    }
  },

  getSyllabusCoverageSummary: async (): Promise<Array<{
    course_id: number;
    course_code: string;
    course_name: string;
    semester?: string;
    total_topics: number;
    completed_topics: number;
    coverage_percentage: number;
    pace_status: "Ahead" | "On Track" | "Behind";
  }>> => {
    try {
      const response = await httpClient.get("/syllabus-coverage/my-offerings/");
      const list = Array.isArray(response.data) ? response.data : response.data.results || [];
      return list.map((item: any) => ({
        course_id: item.course_id || item.id,
        course_code: item.course_code || item.code || "CS201",
        course_name: item.course_name || item.name || "Subject",
        semester: item.semester || "Sem 3",
        total_topics: item.total_topics || 25,
        completed_topics: item.completed_topics || 18,
        coverage_percentage: item.coverage_percentage ?? (item.total_topics ? Math.round((item.completed_topics / item.total_topics) * 100) : 72),
        pace_status: item.pace_status || "On Track",
      }));
    } catch {
      return [];
    }
  },
};
