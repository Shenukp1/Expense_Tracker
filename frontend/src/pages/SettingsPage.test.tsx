// The purpose of this file is to test SettingsPage currency switching, category CRUD, CSV modal trigger, password changes, and logout flows.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import SettingsPage from "./SettingsPage";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <AuthProvider>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/login" element={<div>Login View</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

describe("SettingsPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("switches display currency live and manages categories CRUD", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "USD",
        });
      }
      if (url === "/api/account/currency" && method === "PUT") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "CAD",
        });
      }
      if (url === "/api/categories" && method === "GET") {
        return mockJsonResponse([
          { id: "c1", name: "Groceries", createdAt: "2026-12-01T00:00:00Z" },
        ]);
      }
      if (url === "/api/categories" && method === "POST") {
        return mockJsonResponse(
          { id: "c2", name: "Pets", createdAt: "2026-12-02T00:00:00Z" },
          201,
        );
      }
      if (url === "/api/categories/c2" && method === "PUT") {
        return mockJsonResponse({
          id: "c2",
          name: "Veterinary",
          createdAt: "2026-12-02T00:00:00Z",
        });
      }
      if (url === "/api/categories/c2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return mockJsonResponse({ error: "Unexpected call" }, 500);
    });

    renderSettings();

    expect(await screen.findByText("Groceries")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Deleting a category keeps existing transactions as uncategorized.",
      ),
    ).toBeInTheDocument();

    // Switch currency to CAD
    await user.click(screen.getByRole("button", { name: "CAD" }));
    expect(
      await screen.findByText("Display currency switched to CAD."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CAD" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Add category
    await user.type(screen.getByLabelText("New category name"), "Pets");
    await user.click(screen.getByRole("button", { name: "Add Category" }));
    expect(await screen.findByText("Pets")).toBeInTheDocument();

    // Rename category
    const renameButtons = screen.getAllByRole("button", { name: "Rename" });
    await user.click(renameButtons[1]);
    const renameInput = screen.getByLabelText("Rename category");
    await user.clear(renameInput);
    await user.type(renameInput, "Veterinary");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Veterinary")).toBeInTheDocument();

    // Delete category
    const deleteButtons = screen.getAllByRole("button", { name: "Delete" });
    await user.click(deleteButtons[1]);
    await waitFor(() => {
      expect(screen.queryByText("Veterinary")).not.toBeInTheDocument();
    });
  });

  it("opens CSV modal, validates password changes, and logs out", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "USD",
        });
      }
      if (url === "/api/categories") {
        return mockJsonResponse([]);
      }
      if (url === "/api/account/password" && method === "PUT") {
        return new Response(null, { status: 204 });
      }
      if (url === "/api/auth/logout-all" && method === "POST") {
        return new Response(null, { status: 204 });
      }
      return mockJsonResponse({ error: "Unexpected call" }, 500);
    });

    renderSettings();

    // Open and close CSV modal
    await user.click(
      await screen.findByRole("button", { name: "Import / Export CSV" }),
    );
    expect(
      screen.getByRole("dialog", { name: "CSV Import & Export" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close CSV dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Mismatched password validation
    await user.type(screen.getByLabelText("Current password"), "oldpassword1");
    await user.type(screen.getByLabelText("New password"), "newpassword1");
    await user.type(
      screen.getByLabelText("Confirm new password"),
      "differentpass",
    );
    await user.click(screen.getByRole("button", { name: "Change Password" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "New passwords do not match.",
    );

    // Matching password succeeds
    await user.clear(screen.getByLabelText("Confirm new password"));
    await user.type(
      screen.getByLabelText("Confirm new password"),
      "newpassword1",
    );
    await user.click(screen.getByRole("button", { name: "Change Password" }));
    expect(
      await screen.findByText("Password updated. Other devices were signed out."),
    ).toBeInTheDocument();

    // Log out all devices navigates to /login
    await user.click(
      screen.getByRole("button", { name: "Log Out All Devices" }),
    );
    expect(await screen.findByText("Login View")).toBeInTheDocument();
  });
});
