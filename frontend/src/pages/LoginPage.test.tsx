// The purpose of this file is to test LoginPage and RegisterPage validation, error display, and redirects.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const renderAuthRoutes = (
  initialEntries: Array<string | { pathname: string; state?: unknown }>,
) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<div>Home View</div>} />
          <Route path="/budgets" element={<div>Budgets View</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

describe("LoginPage & RegisterPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows API error on invalid credentials and redirects to intended route on login", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(mockJsonResponse({ error: "Unauthorized" }, 401))
      .mockResolvedValueOnce(
        mockJsonResponse({ error: "Invalid username or password." }, 401),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({ id: "u1", username: "alex", currencyCode: "USD" }),
      );

    renderAuthRoutes([
      { pathname: "/login", state: { from: { pathname: "/budgets" } } },
    ]);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    });

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter both your username and password.",
    );

    await user.type(screen.getByLabelText("Username"), "alex");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password.",
    );

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "correctpass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Budgets View")).toBeInTheDocument();
  });

  it("validates password length, surfaces invite errors, and redirects after registration", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(mockJsonResponse({ error: "Unauthorized" }, 401))
      .mockResolvedValueOnce(
        mockJsonResponse({ error: "Invalid invite code." }, 403),
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          { id: "u2", username: "sam", currencyCode: "USD" },
          201,
        ),
      );

    renderAuthRoutes(["/register"]);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Create account" }),
      ).toBeEnabled();
    });

    await user.type(screen.getByLabelText("Username"), "sam");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Invite Code"), "BAD-CODE");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Password must be at least 8 characters.",
    );

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "longenough1");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid invite code.",
    );

    await user.clear(screen.getByLabelText("Invite Code"));
    await user.type(screen.getByLabelText("Invite Code"), "GOOD-CODE");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Home View")).toBeInTheDocument();
  });

  it("redirects already-authenticated users away from /login and /register", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse({ id: "u1", username: "alex", currencyCode: "USD" }),
    );

    renderAuthRoutes(["/login"]);
    expect(await screen.findByText("Home View")).toBeInTheDocument();
  });
});
