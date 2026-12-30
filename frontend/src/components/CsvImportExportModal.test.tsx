// The purpose of this file is to test CSV file upload preview, column remapping, import, and export download behavior.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { CsvImportExportModal } from "./CsvImportExportModal";

const mockJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("CsvImportExportModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uploads CSV, previews ready/skipped/error rows, re-previews on mapping change, and imports", async () => {
    const user = userEvent.setup();
    const onImported = vi.fn();
    const previewBodies: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          id: "u1",
          username: "alex",
          currencyCode: "USD",
        });
      }
      if (url === "/api/csv/preview") {
        previewBodies.push(JSON.parse(String(init?.body)));
        return mockJsonResponse({
          headers: ["Posting Date", "Merchant", "Amount", "Memo"],
          isAppFormat: false,
          mapping: {
            dateColumn: "Posting Date",
            nameColumn: "Merchant",
            amountColumn: "Amount",
            typeColumn: null,
            categoryColumn: null,
            notesColumn: "Memo",
            invertAmounts: false,
          },
          readyRows: [
            {
              rowNumber: 2,
              date: "2026-12-03",
              name: "Corner Market",
              amount: 42.5,
              type: "expense",
              categoryName: null,
              notes: "Weekly run",
            },
          ],
          skippedRows: [
            {
              rowNumber: 3,
              date: "2026-09-10",
              name: "Old Cafe",
              amount: 9.5,
              type: "expense",
              categoryName: null,
              notes: null,
              reason: "No budget tracker covers 2026-09",
            },
          ],
          errorRows: [
            {
              rowNumber: 4,
              rawLine: "bad-date,Broken,0",
              reason: "Invalid date 'bad-date'.",
            },
          ],
        });
      }
      if (url === "/api/csv/import") {
        return mockJsonResponse({ importedCount: 1, skippedCount: 0 });
      }
      return mockJsonResponse({ error: "Not found" }, 404);
    });

    render(
      <AuthProvider>
        <CsvImportExportModal
          isOpen
          onClose={vi.fn()}
          onImported={onImported}
        />
      </AuthProvider>,
    );

    const fileInput = screen.getByLabelText("Choose CSV file");
    const file = new File(
      ["Posting Date,Merchant,Amount,Memo\n2026-12-03,Corner Market,-42.50,Run"],
      "statement.csv",
      { type: "text/csv" },
    );
    await user.upload(fileInput, file);

    expect(await screen.findByText("Custom bank CSV")).toBeInTheDocument();
    expect(screen.getByText("Ready: 1")).toBeInTheDocument();
    expect(screen.getByText("Skipped: 1")).toBeInTheDocument();
    expect(screen.getByText("Errors: 1")).toBeInTheDocument();
    expect(
      screen.getByText("No budget tracker covers 2026-09"),
    ).toBeInTheDocument();

    // Toggling invert amounts triggers a re-preview with invertAmounts: true
    await user.click(screen.getByRole("checkbox"));
    await waitFor(() => {
      expect(previewBodies.length).toBe(2);
    });
    expect(
      (previewBodies[1].mapping as { invertAmounts: boolean }).invertAmounts,
    ).toBe(true);

    // Import ready rows
    await user.click(
      screen.getByRole("button", { name: "Import 1 Transaction" }),
    );
    expect(
      await screen.findByText("Imported 1 transaction."),
    ).toBeInTheDocument();
    expect(onImported).toHaveBeenCalledWith({
      importedCount: 1,
      skippedCount: 0,
    });
  });

  it("triggers CSV export download", async () => {
    const user = userEvent.setup();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const createObjectUrl = vi.fn().mockReturnValue("blob:test-export");
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectUrl,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectUrl,
      configurable: true,
      writable: true,
    });
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url === "/api/auth/me") {
          return mockJsonResponse({
            id: "u1",
            username: "alex",
            currencyCode: "USD",
          });
        }
        if (url.startsWith("/api/csv/export")) {
          return new Response("Date,Name,Amount,Type,Category,Notes\n", {
            status: 200,
            headers: { "Content-Type": "text/csv" },
          });
        }
        return mockJsonResponse({ error: "Not found" }, 404);
      });

      render(
        <AuthProvider>
          <CsvImportExportModal isOpen onClose={vi.fn()} />
        </AuthProvider>,
      );

      await user.click(screen.getByRole("button", { name: "Export CSV" }));

      expect(
        await screen.findByText("CSV export downloaded."),
      ).toBeInTheDocument();
      expect(createObjectUrl).toHaveBeenCalledTimes(1);
      expect(anchorClick).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrl).toHaveBeenCalledWith("blob:test-export");
    } finally {
      Object.defineProperty(URL, "createObjectURL", {
        value: originalCreateObjectUrl,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        value: originalRevokeObjectUrl,
        configurable: true,
        writable: true,
      });
    }
  });
});
