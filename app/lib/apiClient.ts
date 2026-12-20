export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/identity";

const ACCESS_TOKEN_KEY = "foodpilot_access_token";
const REFRESH_TOKEN_KEY = "foodpilot_refresh_token";

type StepUpHandler = (maxAgeMinutes?: number) => Promise<boolean>;
let registeredStepUpHandler: StepUpHandler | null = null;

export function registerStepUpHandler(handler: StepUpHandler | null) {
  registeredStepUpHandler = handler;
}

export function extractFieldErrors(
  err: unknown,
  pathAliases: Record<string, string> = {}
): { fieldErrors: Record<string, string | undefined>; unmapped: string[] } {
  const fieldErrors: Record<string, string | undefined> = {};
  const unmapped: string[] = [];
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) {
    return { fieldErrors, unmapped };
  }
  for (const item of err.details) {
    if (!item || typeof item !== "object") continue;
    const rawPath = String((item as { path?: unknown }).path ?? "");
    const message = String((item as { message?: unknown }).message ?? "");
    if (!message) continue;
    const cleanKey = rawPath.replace(/^body\./, "");
    const targetKey = pathAliases[cleanKey] || cleanKey;
    if (targetKey && !fieldErrors[targetKey]) {
      fieldErrors[targetKey] = message;
    } else if (!targetKey) {
      unmapped.push(message);
    }
  }
  return { fieldErrors, unmapped };
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return localStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  },
  getRefreshToken(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return localStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  },
  setTokens(accessToken?: string | null, refreshToken?: string | null) {
    if (typeof window === "undefined") return;
    try {
      if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    } catch {
      // Ignore storage errors
    }
  },
  clear() {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  },
};

export function buildQueryString(
  params?: object
): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params as Record<string, unknown>)) {
    if (val === undefined || val === null || val === "") continue;
    sp.set(key, String(val));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        tokenStorage.clear();
        return null;
      }
      const data = (await res.json()) as {
        access_token?: string;
        refresh_token?: string;
      };
      if (data.access_token) {
        tokenStorage.setTokens(data.access_token, data.refresh_token);
        return data.access_token;
      }
      tokenStorage.clear();
      return null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: object;
  skipAuth?: boolean;
  headers?: Record<string, string>;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, query, skipAuth = false, headers = {} } = options;
  const url = `${API_BASE_URL}${path}${buildQueryString(query)}`;

  const makeFetch = async (token: string | null) => {
    const reqHeaders: Record<string, string> = {
      Accept: "application/json",
      ...headers,
    };
    if (body !== undefined) {
      reqHeaders["Content-Type"] = "application/json";
    }
    if (!skipAuth && token) {
      reqHeaders["Authorization"] = `Bearer ${token}`;
    }

    return fetch(url, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let res: Response;
  try {
    res = await makeFetch(tokenStorage.getAccessToken());
  } catch (err) {
    throw new ApiError(
      err instanceof Error
        ? `Cannot reach backend at ${API_BASE_URL}: ${err.message}`
        : `Cannot reach backend at ${API_BASE_URL}`,
      0,
      "NETWORK_ERROR"
    );
  }

  if (res.status === 401 && !skipAuth && path !== "/auth/refresh") {
    const peekJson = await res
      .clone()
      .json()
      .catch(() => null) as { code?: string; error?: string; message?: string } | null;
    if (peekJson?.code === "SESSION_REVOKED") {
      tokenStorage.clear();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("auth:session-revoked", {
            detail: {
              message:
                peekJson.error ||
                peekJson.message ||
                "Your session was signed out.",
            },
          })
        );
      }
    } else {
      const newToken = await refreshAccessToken();
      if (newToken) {
        res = await makeFetch(newToken);
      }
    }
  }

  // Handle 403 STEP_UP_REQUIRED by prompting once and retrying
  if (res.status === 403 && !skipAuth && path !== "/auth/2fa/step-up") {
    const peek403 = await res
      .clone()
      .json()
      .catch(() => null) as { code?: string; details?: { max_age_minutes?: number } } | null;
    if (peek403?.code === "STEP_UP_REQUIRED" && registeredStepUpHandler) {
      const ok = await registeredStepUpHandler(peek403.details?.max_age_minutes);
      if (ok) {
        res = await makeFetch(tokenStorage.getAccessToken());
      }
    } else if (
      peek403?.code === "PASSWORD_CHANGE_REQUIRED" ||
      peek403?.code === "MFA_SETUP_REQUIRED" ||
      peek403?.code === "PIN_CHANGE_REQUIRED"
    ) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("auth:forced-gate", { detail: { code: peek403.code } })
        );
      }
    }
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

  if (!res.ok) {
    const errObj = (payload && typeof payload === "object" ? payload : {}) as {
      message?: string;
      error?: string;
      code?: string;
      details?: unknown;
    };
    const detailMsgs = Array.isArray(errObj.details)
      ? errObj.details
          .map((d) =>
            d && typeof d === "object" && "message" in d
              ? String((d as { message?: unknown }).message ?? "")
              : ""
          )
          .filter(Boolean)
      : [];
    const baseMsg =
      errObj.message || errObj.error || `Request failed (${res.status})`;
    const fullMsg =
      detailMsgs.length > 0 ? `${baseMsg}: ${detailMsgs.join(", ")}` : baseMsg;
    throw new ApiError(
      fullMsg,
      res.status,
      errObj.code,
      errObj.details ?? payload
    );
  }

  return payload as T;
}

export interface ExportDownloadResult {
  filename: string;
  truncated: boolean;
  rows: number;
}

export async function apiDownload(
  path: string,
  query?: object,
  fallbackFilename = "export.csv"
): Promise<ExportDownloadResult> {
  const url = `${API_BASE_URL}${path}${buildQueryString(query)}`;
  const doFetch = (token: string | null) =>
    fetch(url, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

  let res = await doFetch(tokenStorage.getAccessToken());
  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await doFetch(newToken);
    }
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => null) as { error?: string; message?: string; code?: string } | null;
    throw new ApiError(
      payload?.error || payload?.message || `Export failed (${res.status})`,
      res.status,
      payload?.code
    );
  }

  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const truncated = res.headers.get("x-export-truncated") === "true";
  const rows = Number(res.headers.get("x-export-rows") || "0");

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);

  return { filename, truncated, rows };
}
