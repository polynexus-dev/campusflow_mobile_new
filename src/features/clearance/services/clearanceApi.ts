import httpClient from "@services/api/httpClient";
import { buildUrl } from "@services/api/buildUrl";
import type {
  ApproverCandidate,
  ClearanceCadence,
  ClearanceCertificate,
  ClearanceDesk,
  ClearanceDeskPayload,
  ClearanceFlow,
  ClearanceFlowPayload,
  ClearanceInboxSummary,
  ClearanceItem,
  ClearanceRequest,
  ClearanceSettings,
  ClearanceStatus,
  ClearanceSubmission,
  LaunchFlowPayload,
} from "../types";

const unwrapList = <T>(data: any): T[] =>
  Array.isArray(data) ? data : data?.results || [];

export const clearanceApi = {
  // 1-2. Clearance Desks
  getDesks: async (): Promise<ClearanceDesk[]> => {
    const res = await httpClient.get("api/clearance/desks/");
    return unwrapList<ClearanceDesk>(res.data);
  },

  createDesk: async (payload: ClearanceDeskPayload): Promise<ClearanceDesk> => {
    const res = await httpClient.post("api/clearance/desks/", payload);
    return res.data;
  },

  getDesk: async (id: number): Promise<ClearanceDesk> => {
    const res = await httpClient.get(`api/clearance/desks/${id}/`);
    return res.data;
  },

  updateDesk: async (
    id: number,
    payload: ClearanceDeskPayload
  ): Promise<ClearanceDesk> => {
    const res = await httpClient.put(`api/clearance/desks/${id}/`, payload);
    return res.data;
  },

  patchDesk: async (
    id: number,
    payload: Partial<ClearanceDeskPayload>
  ): Promise<ClearanceDesk> => {
    const res = await httpClient.patch(`api/clearance/desks/${id}/`, payload);
    return res.data;
  },

  deleteDesk: async (id: number): Promise<void> => {
    await httpClient.delete(`api/clearance/desks/${id}/`);
  },

  // 3. Clearance Settings
  getSettings: async (): Promise<ClearanceSettings> => {
    const res = await httpClient.get("api/clearance/settings/");
    return res.data;
  },

  updateSettings: async (
    cadence: ClearanceCadence
  ): Promise<ClearanceSettings> => {
    const res = await httpClient.patch("api/clearance/settings/", { cadence });
    return res.data;
  },

  // 4. Approver Candidates
  getApproverCandidates: async (q?: string): Promise<ApproverCandidate[]> => {
    const res = await httpClient.get("api/clearance/approver-candidates/", {
      params: q ? { q } : undefined,
    });
    return unwrapList<ApproverCandidate>(res.data);
  },

  // 5-9. Clearance Flows
  getFlows: async (): Promise<ClearanceFlow[]> => {
    const res = await httpClient.get("api/clearance/flows/");
    return unwrapList<ClearanceFlow>(res.data);
  },

  createFlow: async (payload: ClearanceFlowPayload): Promise<ClearanceFlow> => {
    const res = await httpClient.post("api/clearance/flows/", payload);
    return res.data;
  },

  getFlow: async (id: number): Promise<ClearanceFlow> => {
    const res = await httpClient.get(`api/clearance/flows/${id}/`);
    return res.data;
  },

  updateFlow: async (
    id: number,
    payload: ClearanceFlowPayload
  ): Promise<ClearanceFlow> => {
    const res = await httpClient.put(`api/clearance/flows/${id}/`, payload);
    return res.data;
  },

  patchFlow: async (
    id: number,
    payload: Partial<ClearanceFlowPayload>
  ): Promise<ClearanceFlow> => {
    const res = await httpClient.patch(`api/clearance/flows/${id}/`, payload);
    return res.data;
  },

  deleteFlow: async (id: number): Promise<void> => {
    await httpClient.delete(`api/clearance/flows/${id}/`);
  },

  launchFlow: async (id: number, payload: LaunchFlowPayload = {}): Promise<any> => {
    const res = await httpClient.post(`api/clearance/flows/${id}/launch/`, payload);
    return res.data;
  },

  getFlowProgress: async (
    id: number,
    params?: { term?: string | number; academic_year?: string | number }
  ): Promise<any> => {
    const res = await httpClient.get(`api/clearance/flows/${id}/progress/`, { params });
    return res.data;
  },

  applyToFlow: async (id: number): Promise<any> => {
    const res = await httpClient.post(`api/clearance/flows/${id}/apply/`, {});
    return res.data;
  },

  // 10-16. Clearance Requests
  getRequests: async (params?: { status?: string; purpose?: string }): Promise<ClearanceRequest[]> => {
    const res = await httpClient.get("api/clearance/requests/", { params });
    return unwrapList<ClearanceRequest>(res.data);
  },

  getRequest: async (id: number): Promise<ClearanceRequest> => {
    const res = await httpClient.get(`api/clearance/requests/${id}/`);
    return res.data;
  },

  bulkGenerateRequests: async (payload?: {
    department_id?: number;
    term?: string | number;
    academic_year?: string | number;
  }): Promise<any> => {
    const res = await httpClient.post("api/clearance/requests/bulk-generate/", payload || {});
    return res.data;
  },

  requestFinalExit: async (studentId?: number): Promise<ClearanceRequest> => {
    const res = await httpClient.post(
      "api/clearance/requests/final-exit/",
      studentId ? { student_id: studentId } : {}
    );
    return res.data;
  },

  submitRequest: async (id: number, note?: string): Promise<any> => {
    const res = await httpClient.post(`api/clearance/requests/${id}/submit/`, {
      note: note || "All desks cleared, submitting to department",
    });
    return res.data;
  },

  receiveRequest: async (id: number): Promise<any> => {
    const res = await httpClient.post(`api/clearance/requests/${id}/receive/`, {});
    return res.data;
  },

  getRequestPdfUrl: (id: number): string => {
    return buildUrl(`api/clearance/requests/${id}/pdf/`);
  },

  // 17. Department Submissions
  getSubmissions: async (params?: { status?: string; q?: string }): Promise<ClearanceSubmission[]> => {
    const res = await httpClient.get("api/clearance/submissions/", { params });
    return unwrapList<ClearanceSubmission>(res.data);
  },

  // 18-23. Approver Inbox & Items
  getInbox: async (params?: {
    status?: "pending" | "cleared" | "rejected" | string;
    flow?: number;
    q?: string;
  }): Promise<ClearanceItem[]> => {
    const res = await httpClient.get("api/clearance/inbox/", { params });
    return unwrapList<ClearanceItem>(res.data);
  },

  getInboxSummary: async (): Promise<ClearanceInboxSummary> => {
    const res = await httpClient.get("api/clearance/inbox/summary/");
    return {
      pending_count: res.data?.pending_count ?? res.data?.count ?? 0,
    };
  },

  getItem: async (id: number): Promise<ClearanceItem> => {
    const res = await httpClient.get(`api/clearance/items/${id}/`);
    return res.data;
  },

  clearItem: async (id: number, remarks?: string): Promise<any> => {
    const res = await httpClient.post(`api/clearance/items/${id}/clear/`, {
      remarks: remarks || "All dues cleared",
    });
    return res.data;
  },

  rejectItem: async (id: number, remarks: string): Promise<any> => {
    const res = await httpClient.post(`api/clearance/items/${id}/reject/`, {
      remarks,
    });
    return res.data;
  },

  resubmitItem: async (id: number, note: string): Promise<any> => {
    const res = await httpClient.post(`api/clearance/items/${id}/resubmit/`, {
      note,
    });
    return res.data;
  },

  // 24-26. Student Self-Service
  getMyFlows: async (): Promise<ClearanceFlow[]> => {
    const res = await httpClient.get("api/clearance/me/flows/");
    return unwrapList<ClearanceFlow>(res.data);
  },

  getMyStatus: async (params?: {
    cycle?: "periodic" | "final_exit";
    term?: string | number;
  }): Promise<ClearanceStatus> => {
    const res = await httpClient.get("api/clearance/me/status/", { params });
    return res.data;
  },

  getMyCertificate: async (): Promise<ClearanceCertificate> => {
    const res = await httpClient.get("api/clearance/me/certificate/");
    return res.data;
  },

  // 27-29. Admin/HOD Student Status & Public QR Verification
  getStudentStatus: async (studentId: number | string): Promise<ClearanceStatus> => {
    const res = await httpClient.get(`api/clearance/students/${studentId}/status/`);
    return res.data;
  },

  getStudentCertificate: async (
    studentId: number | string
  ): Promise<ClearanceCertificate> => {
    const res = await httpClient.get(
      `api/clearance/students/${studentId}/certificate/`
    );
    return res.data;
  },

  verifyCertificate: async (
    schema: string,
    token: string
  ): Promise<ClearanceCertificate & { valid?: boolean }> => {
    const res = await httpClient.get(`api/clearance/verify/${schema}/${token}/`);
    return res.data;
  },
};
