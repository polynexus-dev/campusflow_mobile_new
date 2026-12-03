import httpClient from "@services/api/httpClient";
import { clearanceApi } from "@/features/clearance/services/clearanceApi";
import type { ClearanceCertificate, ClearanceStatus, Transcript } from "../types";

export const academicsApi = {
  // Only published term grade sheets are returned.
  getMyTranscript: async (): Promise<Transcript> => {
    const response = await httpClient.get("api/academics/my-transcript/");
    return response.data;
  },

  getMyClearance: async (cycle: "periodic" | "final_exit"): Promise<ClearanceStatus> => {
    return clearanceApi.getMyStatus({ cycle });
  },

  // 404s until a final-exit clearance is fully cleared.
  getMyClearanceCertificate: async (): Promise<ClearanceCertificate> => {
    return clearanceApi.getMyCertificate();
  },
};
