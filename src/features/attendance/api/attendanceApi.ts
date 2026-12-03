// import httpClient from "@services/api/httpClient";

// export const attendanceApi = {
//   registerFace: async (formData: FormData) => {
//     // Multipart upload containing front, left, right image files
//     const response = await httpClient.post("/register-face/", formData, {
//       headers: {
//         "Content-Type": "multipart/form-data",
//       },
//     });
//     return response.data;
//   },

//   getLivenessChallenge: async () => {
//     // Fetch challenge: returns { challenge_id, challenge_type }
//     const response = await httpClient.get("/liveness-challenge/");
//     return response.data;
//   },

//   markAttendance: async (formData: FormData) => {
//     // Submit live photo, baseline photo (photo_prev), challenge_id, lecture_id
//     const response = await httpClient.post("/mark-attendance/", formData, {
//       headers: {
//         "Content-Type": "multipart/form-data",
//       },
//     });
//     return response.data;
//   },

//   getHistory: async () => {
//     // Get list of previous attendance logs
//     const response = await httpClient.get("/attendance-history/");
//     return response.data;
//   },

//   getLectures: async () => {
//     // Get all available lectures
//     const response = await httpClient.get("/lectures/");
//     return response.data;
//   },

//   requestBiometricReset: async (reason: string = "Request biometric reset") => {
//     const response = await httpClient.post("/student/request-biometric-reset/", { reason });
//     return response.data;
//   },

//   getResetRequestStatus: async () => {
//     const response = await httpClient.get("/student/request-biometric-reset/");
//     return response.data;
//   },

//   // ── Lecturer Attendance Session Control ──
//   lecturerCheckIn: async (lectureId: number, latitude: number, longitude: number) => {
//     const response = await httpClient.post("/lecturer/check-in/", {
//       lecture_id: lectureId,
//       latitude,
//       longitude
//     });
//     return response.data;
//   },

//   lecturerStartAttendance: async (lectureId: number) => {
//     const response = await httpClient.post("/lecturer/start-attendance/", {
//       lecture_id: lectureId
//     });
//     return response.data;
//   },

//   getLecturerAttendanceStatus: async (lectureId: number) => {
//     const response = await httpClient.get(`/lecturer/status/?lecture_id=${lectureId}`);
//     return response.data;
//   },

//   getLecturerManualRequests: async (lectureId: number) => {
//     const response = await httpClient.get(`/lecturer/manual-requests/?lecture_id=${lectureId}`);
//     return response.data;
//   },

//   lecturerApproveManualRequest: async (requestId: number, action: "approve" | "reject") => {
//     const response = await httpClient.post("/lecturer/approve-manual-request/", {
//       request_id: requestId,
//       action
//     });
//     return response.data;
//   },

//   // ── Student Manual Attendance Request ──
//   studentRequestManualAttendance: async (lectureId: number, reason: string) => {
//     const response = await httpClient.post("/student/request-manual-attendance/", {
//       lecture_id: lectureId,
//       reason
//     });
//     return response.data;
//   },

//   getStudentManualRequestStatus: async (lectureId: number) => {
//     const response = await httpClient.get(`/student/manual-request-status/?lecture_id=${lectureId}`);
//     return response.data;
//   },

//   getLecturerConductedHistory: async (filters?: { year?: number; month?: number; day?: number }) => {
//     let url = "/lecturer/conducted-history/";
//     const params = [];
//     if (filters?.year) params.push(`year=${filters.year}`);
//     if (filters?.month) params.push(`month=${filters.month}`);
//     if (filters?.day) params.push(`day=${filters.day}`);
//     if (params.length > 0) {
//       url += `?${params.join("&")}`;
//     }
//     const response = await httpClient.get(url);
//     return response.data;
//   },

//   lecturerBulkApproveManualRequests: async (requestIds: number[], action: "approve" | "reject") => {
//     const response = await httpClient.post("/lecturer/bulk-approve-manual-requests/", {
//       request_ids: requestIds,
//       action
//     });
//     return response.data;
//   },

//   getLecturerDeviceResetRequests: async () => {
//     const response = await httpClient.get("/lecturer/device-resets/");
//     return response.data;
//   },

//   lecturerApproveDeviceResetRequest: async (requestId: number, action: "approve" | "reject") => {
//     const response = await httpClient.post("/lecturer/approve-device-reset/", {
//       request_id: requestId,
//       action
//     });
//     return response.data;
//   },

//   checkInByCode: async (code: string, latitude: number, longitude: number, deviceId: string) => {
//     const response = await httpClient.post("/attendance/lecture-checkin/", {
//       code,
//       latitude,
//       longitude,
//       device_id: deviceId
//     });
//     return response.data;
//   },
// };

import httpClient from "@services/api/httpClient";
export const attendanceApi = {
  registerFace: async (formData: FormData) => {
    // Multipart upload containing front, left, right image files
    // Extended timeout (60s) for server-side InsightFace ONNX AI processing across 3 angles
    const response = await httpClient.post("/register-face/", formData, {
      timeout: 60000,
    });
    return response.data;
  },
  getLivenessChallenge: async () => {
    // Fetch challenge: returns { challenge_id, challenge_type }
    const response = await httpClient.get("/liveness-challenge/");
    return response.data;
  },
  markAttendance: async (formData: FormData) => {
    // Submit live photo, baseline photo (photo_prev), challenge_id, lecture_id
    // Extended timeout (45s) for liveness & embedding verification
    const response = await httpClient.post("/mark-attendance/", formData, {
      timeout: 45000,
    });
    return response.data;
  },
  getHistory: async () => {
    // Get list of previous attendance logs
    const response = await httpClient.get("/attendance-history/");
    return response.data;
  },
  getLectures: async () => {
    // Get all available lectures
    const response = await httpClient.get("/lectures/");
    return response.data;
  },
  requestBiometricReset: async (reason: string = "Request biometric reset") => {
    const response = await httpClient.post("/student/request-biometric-reset/", { reason });
    return response.data;
  },
  getResetRequestStatus: async () => {
    const response = await httpClient.get("/student/request-biometric-reset/");
    return response.data;
  },
  // ── Lecturer Attendance Session Control ──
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
  lecturerStartAttendance: async (lectureId: number, durationMinutes = 10) => {
    const response = await httpClient.post("/lecturer/start-attendance/", {
      lecture_id: lectureId,
      duration_minutes: durationMinutes,
    });
    return response.data;
  },
  getLecturerAttendanceStatus: async (lectureId: number) => {
    const response = await httpClient.get(`/lecturer/status/?lecture_id=${lectureId}`);
    return response.data;
  },
  getLecturerManualRequests: async (lectureId: number) => {
    const response = await httpClient.get(`/lecturer/manual-requests/?lecture_id=${lectureId}`);
    return response.data;
  },
  lecturerApproveManualRequest: async (requestId: number, action: "approve" | "reject") => {
    const response = await httpClient.post("/lecturer/approve-manual-request/", {
      request_id: requestId,
      action
    });
    return response.data;
  },
  // ── Student Manual Attendance Request ──
  studentRequestManualAttendance: async (lectureId: number, reason: string) => {
    const response = await httpClient.post("/student/request-manual-attendance/", {
      lecture_id: lectureId,
      reason
    });
    return response.data;
  },
  getStudentManualRequestStatus: async (lectureId: number) => {
    const response = await httpClient.get(`/student/manual-request-status/?lecture_id=${lectureId}`);
    return response.data;
  },
  getLecturerConductedHistory: async (filters?: { year?: number; month?: number; day?: number }) => {
    let url = "/lecturer/conducted-history/";
    const params = [];
    if (filters?.year) params.push(`year=${filters.year}`);
    if (filters?.month) params.push(`month=${filters.month}`);
    if (filters?.day) params.push(`day=${filters.day}`);
    if (params.length > 0) {
      url += `?${params.join("&")}`;
    }
    const response = await httpClient.get(url);
    return response.data;
  },
  lecturerBulkApproveManualRequests: async (requestIds: number[], action: "approve" | "reject") => {
    const response = await httpClient.post("/lecturer/bulk-approve-manual-requests/", {
      request_ids: requestIds,
      action
    });
    return response.data;
  },
  getLecturerDeviceResetRequests: async () => {
    const response = await httpClient.get("/lecturer/device-resets/");
    return response.data;
  },
  lecturerApproveDeviceResetRequest: async (requestId: number, action: "approve" | "reject") => {
    const response = await httpClient.post("/lecturer/approve-device-reset/", {
      request_id: requestId,
      action
    });
    return response.data;
  },
  verifyGeofence: async (
    lectureId: number,
    latitude: number,
    longitude: number,
    radiusMeters = 10
  ): Promise<{
    in_geofence: boolean;
    distance_meters?: number;
    allowed_radius_meters?: number;
    detail?: string;
  }> => {
    const response = await httpClient.post("/attendance/verify-geofence/", {
      lecture_id: lectureId,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      radius_meters: radiusMeters,
    });
    return response.data;
  },
  verifyCode: async (
    code: string,
    latitude: number,
    longitude: number,
    deviceId: string,
    lectureId?: number,
    scheduleId?: number
  ): Promise<{
    verified?: boolean;
    lecture_id?: number;
    schedule_id?: number;
    verification_token?: string;
    detail?: string;
    message?: string;
  }> => {
    const response = await httpClient.post("/attendance/verify-code/", {
      code,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      device_id: deviceId,
      ...(lectureId ? { lecture_id: lectureId } : {}),
      ...(scheduleId ? { schedule_id: scheduleId } : {}),
    });
    return response.data;
  },
  checkInByCode: async (
    code: string,
    latitude: number,
    longitude: number,
    deviceId: string,
    lectureId?: number,
    scheduleId?: number
  ) => {
    const response = await httpClient.post("/attendance/lecture-checkin/", {
      code,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      device_id: deviceId,
      ...(lectureId ? { lecture_id: lectureId } : {}),
      ...(scheduleId ? { schedule_id: scheduleId } : {}),
    });
    return response.data;
  },
};
