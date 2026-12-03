import httpClient from "@services/api/httpClient";
import type { TimetableQueryParams } from "../types";

export const timetableApi = {
  getSchedules: async (params?: TimetableQueryParams | string) => {
    // Support either params object or single dayOfWeek string for backwards compatibility
    const queryParams = typeof params === "string"
      ? (params && params !== "All" ? { day_of_week: params } : {})
      : (params || {});
    try {
      const response = await httpClient.get("/schedules/", { params: queryParams });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response = await httpClient.get("/schedules", { params: queryParams });
        return response.data;
      }
      throw err;
    }
  },
};
