// The purpose of this file is to test AuthContext session flows and USD/CAD currency formatting.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { formatCurrency } from "../utils/currency";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const AuthProbe = () => {
  const { user, status, isLoading, login, register, logout, logoutAll, formatAmount } =
    useAuth();

  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="username">{user?.username ?? "none"}</span>
      <span data-testid="formatted">{formatAmount(1250)}</span>
      <span data-testid="formatted-cents">{formatAmount(42.5)}</span>
      <button
        type="button"
        onClick={() => void login({ username: "alex", password: "secretpassword" })}
      >
        Do Login
      </button>
      <button
        type="button"
        onClick={() =>
          void register({
            username: "sam",
            password: "secretpassword",
            inviteCode: "INV-1",
          })
        }
      >
        Do Register
      </button>
      <button type="button" onClick={() => void logout()}>
        Do Logout
      </button>
      <button type="button" onClick={() => void logoutAll()}>
        Do Logout All
      </button>
    </div>
  );
};

describe("AuthContext & formatCurrency", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("formats USD and CAD display values without decimals for integers", () => {
    expect(formatCurrency(1250, "USD")).toBe("$1,250");
    expect(formatCurrency(42.5, "USD")).toBe("$42.50");
    expect(formatCurrency(1250, "CAD")).toBe("CA$1,250");
    expect(formatCurrency(42.5, "CAD")).toBe("CA$42.50");
  });

  it("loads current user from /api/auth/me with credentials included", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse({ id: "u1", username: "alex", currencyCode: "CAD" }),
    );

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    expect(screen.getByTestId("status")).toHaveTextContent("loading");
    expect(screen.getByTestId("loading")).toHaveTextContent("true");

    await waitFor(() => {
      expect(screen.getByTestId("status")).toHaveTextContent("authenticated");
    });

    expect(screen.getByTestId("username")).toHaveTextContent("alex");
    expect(screen.getByTestId("formatted")).toHaveTextContent("CA$1,250");
    expect(screen.getByTestId("formatted-cents")).toHaveTextContent("CA$42.50");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/me",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("handles 401 on initial session load and supports login, register, logout, and logoutAll", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(mockJsonResponse({ error: "Unauthorized" }, 401))
      .mockResolvedValueOnce(
        mockJsonResponse({ id: "u1", username: "alex", currencyCode: "USD" }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        mockJsonResponse(
          { id: "u2", username: "sam", currencyCode: "CAD" },
          201,
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
    });
    expect(screen.getByTestId("username")).toHaveTextContent("none");

    await user.click(screen.getByRole("button", { name: "Do Login" }));
    await waitFor(() => {
      expect(screen.getByTestId("username")).toHaveTextContent("alex");
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/auth/login",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );

    await user.click(screen.getByRole("button", { name: "Do Logout" }));
    await waitFor(() => {
      expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/auth/logout",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );

    await user.click(screen.getByRole("button", { name: "Do Register" }));
    await waitFor(() => {
      expect(screen.getByTestId("username")).toHaveTextContent("sam");
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "/api/auth/register",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );

    await user.click(screen.getByRole("button", { name: "Do Logout All" }));
    await waitFor(() => {
      expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      "/api/auth/logout-all",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });
});
