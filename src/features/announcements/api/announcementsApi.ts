import httpClient from "@services/api/httpClient";
import type { CreateAnnouncementPayload } from "../types";

export const announcementsApi = {
  getAnnouncements: async () => {
    const response = await httpClient.get("/announcements/");
    return response.data;
  },

  createAnnouncement: async (data: CreateAnnouncementPayload) => {
    const response = await httpClient.post("/announcements/", data);
    return response.data;
  },
};
