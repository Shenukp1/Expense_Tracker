// The purpose of this file is to wrap the CSV export, preview, and import API endpoints.
import { ApiError, apiFetch } from "./client";

export interface CsvColumnMapping {
  dateColumn: string | null;
  nameColumn: string | null;
  amountColumn: string | null;
  typeColumn?: string | null;
  categoryColumn?: string | null;
  notesColumn?: string | null;
  invertAmounts?: boolean;
}

export interface CsvTransactionRow {
  rowNumber: number;
  date: string;
  name: string;
  amount: number;
  type: "expense" | "deposit";
  categoryName: string | null;
  notes: string | null;
}

export interface CsvSkippedRow extends CsvTransactionRow {
  reason: string;
}

export interface CsvErrorRow {
  rowNumber: number;
  rawLine: string;
  reason: string;
}

export interface CsvPreviewResponse {
  headers: string[];
  isAppFormat: boolean;
  mapping: CsvColumnMapping;
  readyRows: CsvTransactionRow[];
  skippedRows: CsvSkippedRow[];
  errorRows: CsvErrorRow[];
}

export interface CsvImportResponse {
  importedCount: number;
  skippedCount: number;
}

export const previewCsv = (
  csvContent: string,
  mapping?: CsvColumnMapping | null,
): Promise<CsvPreviewResponse> =>
  apiFetch<CsvPreviewResponse>("/api/csv/preview", {
    method: "POST",
    body: JSON.stringify({ csvContent, mapping: mapping ?? undefined }),
  });

export const importCsv = (
  rows: CsvTransactionRow[],
): Promise<CsvImportResponse> =>
  apiFetch<CsvImportResponse>("/api/csv/import", {
    method: "POST",
    body: JSON.stringify({ rows }),
  });

export const buildExportCsvUrl = (from?: string, to?: string): string => {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  return query ? `/api/csv/export?${query}` : "/api/csv/export";
};

export const downloadCsvExport = async (
  from?: string,
  to?: string,
): Promise<Blob> => {
  const response = await fetch(buildExportCsvUrl(from, to), {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    let message = response.statusText || `Export failed (${response.status})`;
    const text = await response.text();
    if (text) {
      try {
        const parsed = JSON.parse(text) as { error?: unknown };
        if (typeof parsed.error === "string" && parsed.error.trim().length > 0) {
          message = parsed.error;
        }
      } catch {
        // Ignore non-JSON bodies
      }
    }
    throw new ApiError(response.status, message);
  }

  return response.blob();
};
