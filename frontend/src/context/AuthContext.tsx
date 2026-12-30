// The purpose of this file is to manage the signed-in user session and currency formatting across the app.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as authApi from "../api/auth";
import type { LoginPayload, RegisterPayload, UserDto } from "../api/auth";
import { ApiError } from "../api/client";
import { formatCurrency } from "../utils/currency";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  user: UserDto | null;
  status: AuthStatus;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<UserDto>;
  register: (payload: RegisterPayload) => Promise<UserDto>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<UserDto | null>;
  setUser: (user: UserDto | null) => void;
  formatAmount: (amount: number) => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUserState] = useState<UserDto | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const setUser = useCallback((nextUser: UserDto | null) => {
    setUserState(nextUser);
    setStatus(nextUser ? "authenticated" : "unauthenticated");
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadSession = async () => {
      try {
        const currentUser = await authApi.getMe();
        if (!cancelled) {
          setUserState(currentUser);
          setStatus("authenticated");
        }
      } catch {
        if (!cancelled) {
          setUserState(null);
          setStatus("unauthenticated");
        }
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshUser = useCallback(async (): Promise<UserDto | null> => {
    try {
      const currentUser = await authApi.getMe();
      setUser(currentUser);
      return currentUser;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        return null;
      }
      throw err;
    }
  }, [setUser]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<UserDto> => {
      const authenticatedUser = await authApi.login(payload);
      setUser(authenticatedUser);
      return authenticatedUser;
    },
    [setUser],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<UserDto> => {
      const registeredUser = await authApi.register(payload);
      setUser(registeredUser);
      return registeredUser;
    },
    [setUser],
  );

  // Treat 401 on logout as already signed out so stale sessions still clear local state.
  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        throw err;
      }
    }
    setUser(null);
  }, [setUser]);

  const logoutAll = useCallback(async (): Promise<void> => {
    try {
      await authApi.logoutAll();
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        throw err;
      }
    }
    setUser(null);
  }, [setUser]);

  const currencyCode = user?.currencyCode ?? "USD";
  const formatAmount = useCallback(
    (amount: number) => formatCurrency(amount, currencyCode),
    [currencyCode],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isLoading: status === "loading",
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      setUser,
      formatAmount,
    }),
    [
      user,
      status,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      setUser,
      formatAmount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
};
