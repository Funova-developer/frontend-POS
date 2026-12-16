export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/identity";

const ACCESS_TOKEN_KEY = "foodpilot_access_token";
const REFRESH_TOKEN_KEY = "foodpilot_refresh_token";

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
      .catch(() => null) as { code?: string } | null;
    if (peekJson?.code === "SESSION_REVOKED") {
      tokenStorage.clear();
    } else {
      const newToken = await refreshAccessToken();
      if (newToken) {
        res = await makeFetch(newToken);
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

export async function apiDownload(
  path: string,
  query?: object,
  fallbackFilename = "export.csv"
): Promise<void> {
  const url = `${API_BASE_URL}${path}${buildQueryString(query)}`;
  const token = tokenStorage.getAccessToken();
  const res = await fetch(url, {
    method: "GET",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new ApiError(`Export failed (${res.status})`, res.status);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}
