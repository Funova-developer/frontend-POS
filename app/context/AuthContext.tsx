"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../lib/api/authApi";
import { IdentityUser, LoginResponse } from "../lib/api/types";
import { ApiError, tokenStorage } from "../lib/apiClient";

interface AuthContextValue {
  user: IdentityUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  backendReachable: boolean;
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
      if (err instanceof ApiError && err.status === 0) {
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

  const login = async (payload: {
    email: string;
    password: string;
    device_name?: string;
    sign_out_session_id?: string;
  }) => {
    const res = await authApi.login(payload);
    setBackendReachable(true);
    if (res.access_token) {
      if (res.user) {
        setUser(res.user);
      } else {
        await refreshUser();
      }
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
      } else {
        await refreshUser();
      }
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

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && tokenStorage.getAccessToken()),
        isLoading,
        backendReachable,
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
