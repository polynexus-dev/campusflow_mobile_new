// import axios from "axios";
// import { buildUrl } from "./buildUrl";
// import { useAuthStore } from "@store/authStore";
// import { ApiError } from "@/errors/ApiError";
// import { logError } from "@/errors/errorHandler";

// export const httpClient = axios.create({
//   timeout: 15000,
//   headers: {
//     "Content-Type": "application/json",
//     "Accept": "application/json",
//   },
// });

// // Interceptor for resolving URLs dynamically and attaching authorization tokens
// httpClient.interceptors.request.use(
//   (config) => {
//     if (config.url && !config.url.startsWith("http")) {
//       config.url = buildUrl(config.url);
//     }

//     const token = useAuthStore.getState().token;
//     if (token) {
//       config.headers.Authorization = `Bearer ${token}`;
//     }

//     // Attach tenant schema header for local IP routing
//     // The backend CampusFlowTenantMiddleware uses this to switch to the correct tenant schema
//     const collegeSchema = useAuthStore.getState().collegeSchema;
//     if (collegeSchema) {
//       config.headers['X-Tenant'] = collegeSchema;
//     }

//     return config;
//   },
//   (error) => {
//     return Promise.reject(error);
//   }
// );

// // Interceptor for normalizing errors
// httpClient.interceptors.response.use(
//   (response) => response,
//   async (error) => {
//     const statusCode: number = error?.response?.status ?? 500;
//     const endpoint: string = error?.config?.url ?? "unknown";
//     let message = "An unexpected error occurred.";

//     if (error.response) {
//       const data = error.response.data;
//       if (data && typeof data === "object") {
//         if (data.error) message = data.error;
//         else if (data.detail) message = data.detail;
//         else if (data.message) message = data.message;
//         else {
//           // Flatten standard DRF serializer errors
//           const values = Object.values(data);
//           if (values.length > 0) {
//             message = String(values[0]);
//           }
//         }
//       }
//     } else if (error.request) {
//       message = "No response received from the server. Check your network connection.";
//     } else if (error.message) {
//       message = error.message;
//     }

//     const responseData = error?.response?.data;
//     const apiError = ApiError.fromResponse(statusCode, message, endpoint, responseData);
//     logError(apiError, `httpClient:response [${endpoint}]`);

//     // Handle session expiry / token invalidation
//     if (statusCode === 401) {
//       const isLoginRequest = endpoint.includes("/login/");
//       if (!isLoginRequest) {
//         try {
//           await useAuthStore.getState().logout();
//         } catch (logoutError) {
//           console.error("Failed to automatically logout after 401 error", logoutError);
//         }
//       }
//     }

//     return Promise.reject(apiError);
//   }
// );
// export default httpClient;



import axios from "axios";
import { buildUrl } from "./buildUrl";
import { useAuthStore } from "@store/authStore";
import { useUiStatusStore } from "@store/uiStatusStore";
import { ApiError } from "@/errors/ApiError";
import { logError } from "@/errors/errorHandler";
import { emitAppEvent, parseRetryAfter } from "@/services/appEvents";
export const httpClient = axios.create({
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
});
// Interceptor for resolving URLs dynamically and attaching authorization tokens
httpClient.interceptors.request.use(
  (config) => {
    if (config.url && !config.url.startsWith("http")) {
      config.url = buildUrl(config.url);
    }
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // Attach tenant schema header for local IP routing
    // The backend CampusFlowTenantMiddleware uses this to switch to the correct tenant schema
    const collegeSchema = useAuthStore.getState().collegeSchema;
    if (collegeSchema) {
      config.headers['X-Tenant'] = collegeSchema;
      config.headers['X-Tenant-Schema'] = collegeSchema;
    }
    // Auto-remove static Content-Type header for FormData so React Native/Axios generates boundary
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    // Long-wait state: flag requests still running after 8s.
    const cfg = config as any;
    if (!cfg._slowTimer && !cfg.silent) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      cfg._reqId = id;
      cfg._slowTimer = setTimeout(() => emitAppEvent("request-slow", { id }), 8000);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);
// ── Session renewal ──────────────────────────────────────────────────────
// Access tokens last 8 hours. On a 401 we swap the refresh token for a new
// pair once (concurrent 401s share one refresh call) and retry the request;
// only if that fails does the user get logged out below.
const NO_REFRESH_ENDPOINTS = ["/login/", "/token/refresh/", "/token/verify/"];
let refreshInFlight: Promise<string> | null = null;
let logoutInFlight: Promise<void> | null = null;

const refreshAccessToken = (): Promise<string> => {
  const { refreshToken, collegeSchema, setTokens } = useAuthStore.getState();
  if (!refreshToken) return Promise.reject(new Error("No refresh token"));
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(
        buildUrl("api/token/refresh/"),
        { refresh: refreshToken },
        { headers: collegeSchema ? { "X-Tenant": collegeSchema, "X-Tenant-Schema": collegeSchema } : {}, timeout: 15000 }
      )
      .then(async (res) => {
        await setTokens(res.data.access, res.data.refresh);
        return res.data.access as string;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
};

const settle = (config: any) => {
  if (config?._slowTimer) {
    clearTimeout(config._slowTimer);
    config._slowTimer = null;
    emitAppEvent("request-settled", { id: config._reqId });
  }
};

// Interceptor for normalizing errors
httpClient.interceptors.response.use(
  (response) => {
    settle(response.config);
    emitAppEvent("request-ok");
    return response;
  },
  async (error) => {
    settle(error?.config);
    const statusCode: number = error?.response?.status ?? 500;
    const endpoint: string = error?.config?.url ?? "unknown";
    const originalConfig = error?.config;
    if (
      statusCode === 401 &&
      originalConfig &&
      !originalConfig._retried &&
      !NO_REFRESH_ENDPOINTS.some((e) => endpoint.includes(e))
    ) {
      originalConfig._retried = true;
      try {
        const access = await refreshAccessToken();
        originalConfig.headers = { ...originalConfig.headers, Authorization: `Bearer ${access}` };
        return httpClient(originalConfig);
      } catch {
        // fall through: normal error handling + logout below
      }
    }
    let message = "";
    if (error.response) {
      const data = error.response.data;
      if (data && typeof data === "object") {
        if (data.error) message = String(data.error);
        else if (data.detail) message = String(data.detail);
        else if (data.message) message = String(data.message);
        else {
          // Flatten standard DRF serializer errors (e.g. { field: ["error message"] })
          const values = Object.values(data);
          if (values.length > 0) {
            const first = values[0];
            message = Array.isArray(first) ? String(first[0]) : String(first);
          }
        }
      } else if (typeof data === "string" && data.trim().length > 0 && !data.includes("<!DOCTYPE")) {
        message = data.trim().slice(0, 150);
      }

      if (!message) {
        switch (statusCode) {
          case 400:
            message = "Bad request. Please check your input.";
            break;
          case 401:
            message = "Authentication credentials were not provided or have expired.";
            break;
          case 403:
            message = "You do not have permission to access this resource.";
            break;
          case 404:
            message = "The requested endpoint or resource was not found.";
            break;
          case 500:
          case 502:
          case 503:
          case 504:
            message = "Server error. Please try again later.";
            break;
          default:
            message = `HTTP request failed with status ${statusCode}.`;
        }
      }
    } else if (error.request) {
      message = "No response received from the server. Check your network connection.";
    } else if (error.message) {
      message = error.message;
    } else {
      message = "An unexpected error occurred.";
    }

    const responseData = error?.response?.data;
    const apiError = ApiError.fromResponse(statusCode, message, endpoint, responseData);
    logError(apiError, `httpClient:response [${endpoint}]`);

    // Publish the outcome so <GlobalStatus /> can show the right state.
    if (axios.isCancel(error)) {
      // user cancelled (e.g. "Cancel upload") — not an error state
    } else if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
      emitAppEvent("timeout", { endpoint });
    } else if (!error?.response) {
      emitAppEvent("network-error", { endpoint });
    } else if (statusCode === 503) {
      emitAppEvent("maintenance", {
        retryAfter: parseRetryAfter(error.response.headers?.["retry-after"]),
        message: responseData?.error || responseData?.message,
      });
    } else if (statusCode === 429) {
      emitAppEvent("rate-limited", { retryAfter: parseRetryAfter(error.response.headers?.["retry-after"]) });
    } else {
      emitAppEvent("request-ok"); // server answered, so we're online
    }

    // Handle session expiry / token invalidation. Concurrent 401s share one
    // logout instead of each wiping storage and resetting the store again.
    if (statusCode === 401) {
      const isLoginRequest = endpoint.includes("login");
      if (!isLoginRequest && useAuthStore.getState().isAuthenticated) {
        // Session-expired state: the login screen reads this to explain why
        // the user was signed out.
        useUiStatusStore.getState().setSessionExpired(true);
        emitAppEvent("session-expired");
        if (!logoutInFlight) {
          logoutInFlight = useAuthStore
            .getState()
            .logout()
            .catch((logoutError) => {
              console.error("Failed to automatically logout after 401 error", logoutError);
            })
            .finally(() => {
              logoutInFlight = null;
            });
        }
        await logoutInFlight;
      }
    }
    return Promise.reject(apiError);
  }
);
export default httpClient;