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
