import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import httpClient from "@services/api/httpClient";
import { buildUrl } from "@services/api/buildUrl";
import { useAuthStore } from "@store/authStore";

// Clearance (No-Dues) built from flows: a student can have several requests at
// once (college-wide + department), each with ordered steps. Approvers (subject
// teachers, mentors, HODs, office staff) work from an inbox.

export type ItemStatus = "waiting" | "pending" | "rejected" | "cleared";

export interface ClearanceStep {
  id: number;
  step_order: number;
  title: string;
  desk_name: string;
  approver_name: string | null;
  approver_type: string;
  instructions: string;
  status: ItemStatus;
  remarks: string | null;
  student_note: string | null;
  resubmit_count: number;
  cleared_by_name: string | null;
  cleared_at: string | null;
}

export interface ClearanceRequest {
  id: number;
  flow: number | null;
  flow_name: string;
  approval_mode: "parallel" | "sequential";
  cycle_type: string;
  term_name: string | null;
  academic_year_name: string | null;
  status: "pending" | "rejected" | "cleared";
  items: ClearanceStep[];
  created_at: string;
  completed_at: string | null;
  submitted_at: string | null;
  submission_note: string;
  received_at: string | null;
  received_by_name: string | null;
}

export interface ClearanceGate {
  is_cleared: boolean;
  cycle_type: string;
  not_started_flows: { id: number; name: string }[];
}

export interface OpenFlow {
  id: number;
  name: string;
  description: string;
  purpose: string;
  department_name: string | null;
  already_applied: boolean;
}

export interface ClearanceCertificate {
  student_id: string;
  student_name: string;
  department: string | null;
  cleared_on: string;
  desks: { desk: string; cleared_by: string | null; cleared_at: string | null; remarks: string | null }[];
}

export interface InboxItem extends ClearanceStep {
  student_name: string;
  student_display_id: string;
  department_name: string | null;
  flow_name: string;
  term_name: string | null;
  academic_year_name: string | null;
}

const PDF = "application/pdf";

export type DownloadResult =
  | { status: "saved"; folderName: string; open: () => Promise<void> }
  | { status: "opened" }
  | { status: "cancelled" };

// List endpoints may be paginated ({results}) or plain arrays.
const list = <T,>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : ((data as { results?: T[] })?.results ?? []);

export const clearanceApi = {
  // Student
  getMyRequests: async (): Promise<ClearanceRequest[]> =>
    list<ClearanceRequest>((await httpClient.get("api/clearance/requests/")).data),
  getMyGate: async (): Promise<ClearanceGate> => (await httpClient.get("api/clearance/me/status/")).data,
  getOpenFlows: async (): Promise<OpenFlow[]> => list<OpenFlow>((await httpClient.get("api/clearance/me/flows/")).data),
  apply: async (flowId: number) => (await httpClient.post(`api/clearance/flows/${flowId}/apply/`, {})).data,
  resubmit: async (itemId: number, note: string) =>
    (await httpClient.post(`api/clearance/items/${itemId}/resubmit/`, { note })).data,
  // 404s until a final-exit clearance is fully cleared.
  getCertificate: async (): Promise<ClearanceCertificate> => (await httpClient.get("api/clearance/me/certificate/")).data,

  submitToDepartment: async (requestId: number, note: string) =>
    (await httpClient.post(`api/clearance/requests/${requestId}/submit/`, { note })).data,

  /**
   * Download a cleared request's No-Dues PDF.
   *  - Android: the user picks a folder (e.g. Downloads) and the PDF is saved there.
   *  - iOS: there is no public Downloads folder, so it opens in Quick Look, whose
   *    toolbar offers "Save to Files".
   * The detail call first lets httpClient refresh an expired token and confirms
   * the request is cleared.
   */
  downloadPdf: async (requestId: number, label: string): Promise<DownloadResult> => {
    const detail = (await httpClient.get(`api/clearance/requests/${requestId}/`)).data as ClearanceRequest;
    if (detail.status !== "cleared") {
      throw new Error("The No-Dues PDF is available once every step is cleared.");
    }
    const { token, collegeSchema } = useAuthStore.getState();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (collegeSchema) headers["X-Tenant"] = collegeSchema;
    const fileName = `NoDues_${label.replace(/[^\w-]/g, "_")}_${requestId}.pdf`;
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    const file = await File.downloadFileAsync(buildUrl(`api/clearance/requests/${requestId}/pdf/`), target, { headers });

    if (Platform.OS !== "android") {
      await file.preview({ title: "No-Dues certificate", mimeType: PDF });
      return { status: "opened" };
    }

    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return { status: "cancelled" }; // user backed out of the folder picker
    }
    const saved = folder.createFile(fileName, PDF);
    await saved.write(await file.bytes());
    file.delete();
    return {
      status: "saved",
      folderName: folder.name,
      open: () => saved.preview({ title: "No-Dues certificate", mimeType: PDF }),
    };
  },

  // Approver
  getInbox: async (status: "pending" | "cleared" | "rejected"): Promise<InboxItem[]> =>
    list<InboxItem>((await httpClient.get("api/clearance/inbox/", { params: { status } })).data),
  getInboxSummary: async (): Promise<{ pending: number; rejected: number }> =>
    (await httpClient.get("api/clearance/inbox/summary/")).data,
  clear: async (itemId: number, remarks: string) =>
    (await httpClient.post(`api/clearance/items/${itemId}/clear/`, { remarks })).data,
  reject: async (itemId: number, remarks: string) =>
    (await httpClient.post(`api/clearance/items/${itemId}/reject/`, { remarks })).data,
};

export const STATUS_TONE = { cleared: "green", pending: "amber", rejected: "red", waiting: "gray" } as const;
export const STATUS_LABEL: Record<string, string> = {
  cleared: "CLEARED", pending: "PENDING", rejected: "ACTION NEEDED", waiting: "WAITING",
};
