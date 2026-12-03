import httpClient from "@services/api/httpClient";
import type {
  DriverDashboardData,
  EndTripResponse,
  LiveBusData,
  ScanStudentPayload,
  ScanStudentResponse,
  StartTripResponse,
  TripStats,
  TripSummaryData,
} from "../types";

export const busApi = {
  // Driver / Conductor endpoints
  getDriverDashboard: async (): Promise<DriverDashboardData> => {
    const res = await httpClient.get("api/bus/driver/dashboard/");
    return res.data;
  },

  startTrip: async (): Promise<StartTripResponse> => {
    const res = await httpClient.post("api/bus/driver/trip/start/");
    return res.data;
  },

  endTrip: async (): Promise<EndTripResponse> => {
    const res = await httpClient.post("api/bus/driver/trip/end/");
    return res.data;
  },

  getTripSummary: async (tripId: number): Promise<TripSummaryData> => {
    const res = await httpClient.get(`api/bus/driver/trip/${tripId}/summary/`);
    return res.data;
  },

  getTripStats: async (): Promise<TripStats> => {
    const res = await httpClient.get("api/bus/driver/trip-stats/");
    return res.data;
  },

  scanStudent: async (payload: ScanStudentPayload): Promise<ScanStudentResponse> => {
    const res = await httpClient.post("api/bus/conductor/scan-student/", payload);
    return res.data;
  },

  getRouteQrDataUri: async (routeId: number): Promise<string> => {
    const res = await httpClient.get(`api/bus/routes/${routeId}/qr/`, {
      responseType: "arraybuffer",
    });
    const bytes = new Uint8Array(res.data);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = globalThis.btoa ? globalThis.btoa(binary) : "";
    return `data:image/png;base64,${base64}`;
  },

  // Student endpoints
  getLiveBuses: async (): Promise<LiveBusData[]> => {
    const res = await httpClient.get("api/bus/live/");
    return res.data;
  },

  scanBoardingQR: async (qrToken: string, deviceId: string) => {
    const res = await httpClient.post("api/bus/scan/", {
      qr_token: qrToken,
      device_id: deviceId,
    });
    return res.data;
  },

  getSubscriptions: async () => {
    const res = await httpClient.get("api/bus/subscriptions/");
    return res.data;
  },
};
