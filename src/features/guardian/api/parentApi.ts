import httpClient from "@services/api/httpClient";
import type {
  ChildAssignment,
  ChildAttendance,
  ChildExams,
  ChildFeeInvoice,
  ChildSummary,
} from "../types";

// Guardian-only endpoints. The backend rejects any child not linked to the caller.

export const parentApi = {
  getChildren: async (): Promise<ChildSummary[]> => {
    const res = await httpClient.get("api/parent/children/");
    return res.data.children || [];
  },

  // verification_key is the child's date of birth (YYYY-MM-DD) or admission number.
  linkChild: async (student_id: string, verification_key: string): Promise<string> => {
    const res = await httpClient.post("api/parent/children/link/", { student_id, verification_key });
    return res.data.message;
  },

  // Admin-reviewed fallback when the parent doesn't know the DOB / admission number.
  // Needs a CAPTCHA token when the server has Cap switched on (see useCaptcha).
  requestLink: async (
    student_code: string, contact_phone: string, claimed_relationship: string, cap_token?: string,
  ): Promise<void> => {
    await httpClient.post("api/parent-link-requests/", {
      student_code, contact_phone, claimed_relationship, ...(cap_token ? { cap_token } : {}),
    });
  },

  getAttendance: async (childId: number): Promise<ChildAttendance> =>
    (await httpClient.get(`api/parent/children/${childId}/attendance/`)).data,

  getFees: async (childId: number): Promise<ChildFeeInvoice[]> =>
    (await httpClient.get(`api/parent/children/${childId}/fees/`)).data.invoices || [],

  getExams: async (childId: number): Promise<ChildExams> =>
    (await httpClient.get(`api/parent/children/${childId}/exams/`)).data,

  getAssignments: async (childId: number): Promise<ChildAssignment[]> =>
    (await httpClient.get(`api/parent/children/${childId}/assignments/`)).data.assignments || [],
};
