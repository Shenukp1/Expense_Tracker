// The purpose of this file is to define typed API helpers and DTOs for auth and account settings.

import { apiFetch } from "./client";

export type CurrencyCode = "USD" | "CAD";

export interface UserDto {
  id: string;
  username: string;
  currencyCode: CurrencyCode;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  password: string;
  inviteCode: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export const getMe = (): Promise<UserDto> => apiFetch<UserDto>("/api/auth/me");

export const login = (payload: LoginPayload): Promise<UserDto> =>
  apiFetch<UserDto>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const register = (payload: RegisterPayload): Promise<UserDto> =>
  apiFetch<UserDto>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const logout = (): Promise<void> =>
  apiFetch<void>("/api/auth/logout", { method: "POST" });

export const logoutAll = (): Promise<void> =>
  apiFetch<void>("/api/auth/logout-all", { method: "POST" });

export const changePassword = (payload: ChangePasswordPayload): Promise<void> =>
  apiFetch<void>("/api/account/password", {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const updateCurrency = (currencyCode: CurrencyCode): Promise<UserDto> =>
  apiFetch<UserDto>("/api/account/currency", {
    method: "PUT",
    body: JSON.stringify({ currencyCode }),
  });
