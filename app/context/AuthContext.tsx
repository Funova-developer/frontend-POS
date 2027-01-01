"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { authApi } from "../lib/api/authApi";
import { IdentityUser, LoginResponse } from "../lib/api/types";
import { ApiError, tokenStorage } from "../lib/apiClient";

interface AuthContextValue {
  user: IdentityUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  backendReachable: boolean;
  sessionRevokedMessage: string | null;
  clearSessionRevokedMessage: () => void;
  hasPerm: (perm: string) => boolean;
  can: (permission: string, outletId?: string) => boolean;
  canAnywhere: (permission: string) => boolean;
  refreshUser: () => Promise<void>;
  login: (payload: {
    email: string;
    password: string;
    device_name?: string;
    sign_out_session_id?: string;
  }) => Promise<LoginResponse>;
  verify2FA: (payload: {
    mfa_token: string;
    code?: string;
    recovery_code?: string;
    sign_out_session_id?: string;
  }) => Promise<LoginResponse>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  setUser: (user: IdentityUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<IdentityUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [backendReachable, setBackendReachable] = useState(true);
  const lastGateRefresh = useRef(0);
  const [sessionRevokedMessage, setSessionRevokedMessage] = useState<string | null>(null);

  const clearSessionRevokedMessage = useCallback(() => {
    setSessionRevokedMessage(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccessToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const me = await authApi.getMe();
      setUser(me);
      setBackendReachable(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        // Too many requests for a moment: the tokens are still valid, so do not sign the person out. The next call works again.
      } else if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) {
        // Server down or failing: keep the person signed in, the tokens are still valid.
        setBackendReachable(false);
      } else {
        tokenStorage.clear();
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void refreshUser();
    }, 0);
    return () => clearTimeout(id);
  }, [refreshUser]);

  useEffect(() => {
    const handleRevoked = (ev: Event) => {
      const detail = (ev as CustomEvent<{ reason?: string; message?: string }>).detail;
      tokenStorage.clear();
      setUser(null);
      setSessionRevokedMessage(
        detail?.message ||
          "Your session was signed out from another device or by an administrator. Please sign in again."
      );
    };
    // A screen that is blocked until two-step sign-in (or a new password or PIN) is done gets a 403 on every call, and each 403 asks for
    // a refresh. Without a pause that is a loop: refresh, screens reload, 403, refresh... until the gateway answers 429. One refresh
    // every few seconds is enough to learn that the gate is open again.
    const handleForcedGate = () => {
      const now = Date.now();
      if (now - lastGateRefresh.current < 5000) return;
      lastGateRefresh.current = now;
      void refreshUser();
    };
    window.addEventListener("auth:session-revoked", handleRevoked);
    window.addEventListener("auth:forced-gate", handleForcedGate);
    return () => {
      window.removeEventListener("auth:session-revoked", handleRevoked);
      window.removeEventListener("auth:forced-gate", handleForcedGate);
    };
  }, [refreshUser]);

  const login = async (payload: {
    email: string;
    password: string;
    device_name?: string;
    sign_out_session_id?: string;
  }) => {
    setSessionRevokedMessage(null);
    const res = await authApi.login(payload);
    setBackendReachable(true);
    if (res.access_token) {
      if (res.user) {
        setUser(res.user);
      }
      await refreshUser();
    }
    return res;
  };

  const verify2FA = async (payload: {
    mfa_token: string;
    code?: string;
    recovery_code?: string;
    sign_out_session_id?: string;
  }) => {
    const res = await authApi.verify2FA(payload);
    setBackendReachable(true);
    if (res.access_token) {
      if (res.user) {
        setUser(res.user);
      }
      await refreshUser();
    }
    return res;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      tokenStorage.clear();
    }
    setUser(null);
  };

  const logoutAll = async () => {
    try {
      await authApi.logoutAll();
    } catch {
      tokenStorage.clear();
    }
    setUser(null);
  };

  const can = useCallback(
    (permission: string, outletId?: string) => {
      const perms = user?.access?.perms ?? user?.permissions;
      if (!perms) return false;
      if (perms.includes("*") || perms.includes(permission)) return true;
      if (outletId && user?.access?.outlets) {
        const outletPerms = user.access.outlets[outletId];
        if (Array.isArray(outletPerms) && outletPerms.includes(permission)) {
          return true;
        }
      }
      return false;
    },
    [user]
  );

  const canAnywhere = useCallback(
    (permission: string) => {
      if (can(permission)) return true;
      const outlets = user?.access?.outlets;
      if (!outlets) return false;
      return Object.values(outlets).some(
        (list) => Array.isArray(list) && list.includes(permission)
      );
    },
    [can, user]
  );

  const hasPerm = useCallback(
    (perm: string) => canAnywhere(perm),
    [canAnywhere]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && tokenStorage.getAccessToken()),
        isLoading,
        backendReachable,
        sessionRevokedMessage,
        clearSessionRevokedMessage,
        hasPerm,
        can,
        canAnywhere,
        refreshUser,
        login,
        verify2FA,
        logout,
        logoutAll,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
