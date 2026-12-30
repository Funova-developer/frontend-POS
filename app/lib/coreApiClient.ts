import { API_BASE_URL, ApiError, buildQueryString, tokenStorage } from "./apiClient";
import { newUuid } from "./api/posTypes";
import { terminalStorage } from "./terminalCrypto";

export const CORE_API_BASE_URL =
  process.env.NEXT_PUBLIC_CORE_API_BASE_URL?.replace(/\/$/, "") ||
  API_BASE_URL.replace(/\/api\/identity$/, "/api/core");

const ACTIVE_OUTLET_KEY = "funova_active_outlet_id";

export const outletStorage = {
  getOutletId(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return localStorage.getItem(ACTIVE_OUTLET_KEY);
    } catch {
      return null;
    }
  },
  setOutletId(id: string | null) {
    if (typeof window === "undefined") return;
    try {
      if (id) localStorage.setItem(ACTIVE_OUTLET_KEY, id);
      else localStorage.removeItem(ACTIVE_OUTLET_KEY);
    } catch {
      // Ignore storage errors
    }
  },
};

interface CoreRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, unknown>;
  outletId?: string | null;
  idempotencyKey?: string;
}

async function tryRefreshAccessToken(): Promise<string | null> {
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.access_token) {
      tokenStorage.setTokens(data.access_token, data.refresh_token);
      return data.access_token as string;
    }
    return null;
  } catch {
    return null;
  }
}

export async function coreRequest<T>(
  path: string,
  options: CoreRequestOptions = {}
): Promise<T> {
  const { method = "GET", body, query, outletId, idempotencyKey } = options;
  const qs = query ? buildQueryString(query) : "";
  const url = `${CORE_API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}${qs}`;

  const resolvedOutlet = outletId ?? outletStorage.getOutletId();
  const idemKey =
    method === "POST" ? idempotencyKey || newUuid() : idempotencyKey;

  const exec = async (token: string | null) => {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (resolvedOutlet) {
      headers["X-Outlet-Id"] = resolvedOutlet;
    }
    const termId = terminalStorage.get()?.device_id;
    if (termId) {
      headers["X-Terminal-Id"] = termId;
    }
    if (idemKey) {
      headers["Idempotency-Key"] = idemKey;
    }
    return fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let response: Response;
  try {
    response = await exec(tokenStorage.getAccessToken());
  } catch {
    throw new ApiError(
      "Cannot reach gateway at localhost:4000. Switched to offline-ready mode.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (response.status === 401) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      response = await exec(refreshed);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const msg =
      (data?.error as string) ||
      (data?.message as string) ||
      `Request failed (${response.status})`;
    const code = data?.code as string | undefined;
    if (response.status === 401 && code === "SESSION_REVOKED" && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("auth:session-revoked", { detail: { reason: code, message: msg } })
      );
    }
    throw new ApiError(msg, response.status, code, data?.details ?? data);
  }

  return (data as T) ?? (undefined as T);
}

/**
 * Fetches a file (PDF, picture, HTML) from the core API with the person's sign-in and outlet.
 * Returns the bytes and the file name the server suggests, so the page can show it or save it.
 */
export async function coreBlob(
  path: string,
  options: { query?: Record<string, unknown>; outletId?: string | null; method?: "GET" | "POST"; body?: unknown } = {}
): Promise<{ blob: Blob; filename: string }> {
  const qs = options.query ? buildQueryString(options.query) : "";
  const url = `${CORE_API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}${qs}`;
  const outlet = options.outletId ?? outletStorage.getOutletId();
  const exec = (token: string | null) => {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (outlet) headers["X-Outlet-Id"] = outlet;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(url, { method: options.method ?? "GET", headers, ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}) });
  };
  let res: Response;
  try { res = await exec(tokenStorage.getAccessToken()); }
  catch { throw new ApiError("Cannot reach the server. Check the internet and try again.", 0, "NETWORK_ERROR"); }
  if (res.status === 401) {
    const fresh = await tryRefreshAccessToken();
    if (fresh) res = await exec(fresh);
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string; message?: string; code?: string } | null;
    throw new ApiError(data?.error || data?.message || `Request failed (${res.status})`, res.status, data?.code);
  }
  const blob = await res.blob();
  const match = (res.headers.get("content-disposition") || "").match(/filename="?([^"]+)"?/i);
  return { blob, filename: match?.[1] || "document" };
}

/**
 * Sends one file (a bill photo or PDF) as the request body, the way the server expects it: the bytes themselves, not JSON.
 * The file name travels in a header and is made safe first (letters, digits and . _ - only).
 */
export async function coreUpload<T>(
  path: string,
  file: Blob,
  options: { name: string; outletId?: string | null; method?: "POST" | "PUT" }
): Promise<T> {
  const url = `${CORE_API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const outlet = options.outletId ?? outletStorage.getOutletId();
  const safeName = options.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-80) || "bill";
  const exec = (token: string | null) => {
    const headers: Record<string, string> = { "Content-Type": file.type, "X-File-Name": safeName };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (outlet) headers["X-Outlet-Id"] = outlet;
    return fetch(url, { method: options.method ?? "POST", headers, body: file });
  };
  let res: Response;
  try { res = await exec(tokenStorage.getAccessToken()); }
  catch { throw new ApiError("Cannot reach the server. Check the internet and try again.", 0, "NETWORK_ERROR"); }
  if (res.status === 401) {
    const fresh = await tryRefreshAccessToken();
    if (fresh) res = await exec(fresh);
  }
  const data = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: string; message?: string; code?: string }) | null;
  if (!res.ok) throw new ApiError(data?.error || data?.message || `Request failed (${res.status})`, res.status, data?.code, data?.details ?? data);
  return data as T;
}
