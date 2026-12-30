// The purpose of this file is to render the CSV export and column-mapped import preview dialog.
import { useEffect, useState, type ChangeEvent } from "react";
import type { CurrencyCode } from "../api/auth";
import { ApiError } from "../api/client";
import {
  downloadCsvExport,
  importCsv,
  previewCsv,
  type CsvColumnMapping,
  type CsvImportResponse,
  type CsvPreviewResponse,
} from "../api/csv";
import { formatCurrency } from "../utils/currency";

interface CsvImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported?: (result: CsvImportResponse) => void;
  currencyCode?: CurrencyCode;
}

const EMPTY_MAPPING: CsvColumnMapping = {
  dateColumn: null,
  nameColumn: null,
  amountColumn: null,
  typeColumn: null,
  categoryColumn: null,
  notesColumn: null,
  invertAmounts: false,
};

const MAPPING_FIELDS: Array<{
  key: Exclude<keyof CsvColumnMapping, "invertAmounts">;
  label: string;
  required: boolean;
}> = [
  { key: "dateColumn", label: "Date", required: true },
  { key: "nameColumn", label: "Name", required: true },
  { key: "amountColumn", label: "Amount", required: true },
  { key: "typeColumn", label: "Type (optional)", required: false },
  { key: "categoryColumn", label: "Category (optional)", required: false },
  { key: "notesColumn", label: "Notes (optional)", required: false },
];

const readFileAsText = (file: File): Promise<string> => {
  if (typeof file.text === "function") {
    return file.text();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read file."));
    reader.readAsText(file);
  });
};

export const CsvImportExportModal = ({
  isOpen,
  onClose,
  onImported,
  currencyCode = "USD",
}: CsvImportExportModalProps) => {
  const formatAmount = (amount: number) => formatCurrency(amount, currencyCode);

  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [csvContent, setCsvContent] = useState("");
  const [mapping, setMapping] = useState<CsvColumnMapping>(EMPTY_MAPPING);
  const [preview, setPreview] = useState<CsvPreviewResponse | null>(null);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const runPreview = async (
    content: string,
    nextMapping?: CsvColumnMapping | null,
  ) => {
    setError(null);
    setNotice(null);
    setIsPreviewing(true);
    try {
      const result = await previewCsv(content, nextMapping);
      setPreview(result);
      setMapping({
        dateColumn: result.mapping.dateColumn ?? null,
        nameColumn: result.mapping.nameColumn ?? null,
        amountColumn: result.mapping.amountColumn ?? null,
        typeColumn: result.mapping.typeColumn ?? null,
        categoryColumn: result.mapping.categoryColumn ?? null,
        notesColumn: result.mapping.notesColumn ?? null,
        invertAmounts: Boolean(result.mapping.invertAmounts),
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to preview CSV file right now.",
      );
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const text = await readFileAsText(file);
    setCsvContent(text);
    await runPreview(text, null);
  };

  const handleMappingChange = async (
    key: Exclude<keyof CsvColumnMapping, "invertAmounts">,
    value: string,
  ) => {
    const nextMapping: CsvColumnMapping = {
      ...mapping,
      [key]: value === "" ? null : value,
    };
    setMapping(nextMapping);
    if (csvContent) {
      await runPreview(csvContent, nextMapping);
    }
  };

  const handleInvertChange = async (checked: boolean) => {
    const nextMapping: CsvColumnMapping = {
      ...mapping,
      invertAmounts: checked,
    };
    setMapping(nextMapping);
    if (csvContent) {
      await runPreview(csvContent, nextMapping);
    }
  };

  const handleExport = async () => {
    setError(null);
    setNotice(null);
    setIsExporting(true);
    try {
      const blob = await downloadCsvExport(
        exportFrom || undefined,
        exportTo || undefined,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "budget-tracker-export.csv";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setNotice("CSV export downloaded.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to export CSV right now.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleImport = async () => {
    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Only send previewed readyRows; skipped rows lack a budget month_allocation and must not be auto-imported.
    if (!preview || preview.readyRows.length === 0) return;
    setError(null);
    setNotice(null);
    setIsImporting(true);
    try {
      const result = await importCsv(preview.readyRows);
      setNotice(
        `Imported ${result.importedCount} transaction${result.importedCount === 1 ? "" : "s"}${
          result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ""
        }.`,
      );
      setPreview(null);
      setCsvContent("");
      setFileName(null);
      setMapping(EMPTY_MAPPING);
      onImported?.(result);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to import transactions right now.",
      );
    } finally {
      setIsImporting(false);
    }
  };

  const readyCount = preview?.readyRows.length ?? 0;
  const skippedCount = preview?.skippedRows.length ?? 0;
  const errorCount = preview?.errorRows.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="csv-modal-title"
        className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto bg-ivory border border-sand rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 pb-4 border-b border-sand">
          <div className="flex flex-col gap-1">
            <h2
              id="csv-modal-title"
              className="font-serif text-2xl text-ink tracking-tight"
            >
              CSV Import & Export
            </h2>
            <p className="text-xs sm:text-sm text-stone-muted">
              Download your transactions or import an app or bank CSV into
              existing budget months.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV dialog"
            className="min-h-10 min-w-10 rounded-full border border-sand bg-cream-subtle hover:bg-sand text-ink-soft text-sm font-medium transition-colors cursor-pointer"
          >
            ✕
          </button>
        </header>

        {error && (
          <div
            role="alert"
            className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="bg-olive-soft border border-olive-border text-olive rounded-xl px-4 py-3 text-sm"
          >
            {notice}
          </div>
        )}

        <section className="bg-cream-subtle border border-sand rounded-xl p-4 flex flex-col gap-3">
          <h3 className="font-serif text-lg text-ink">Export CSV</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
              <span>From month (optional)</span>
              <input
                type="month"
                value={exportFrom}
                onChange={(event) => setExportFrom(event.target.value)}
                className="min-h-11 rounded-xl border border-sand bg-ivory px-3 py-2 text-sm text-ink"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
              <span>To month (optional)</span>
              <input
                type="month"
                value={exportTo}
                onChange={(event) => setExportTo(event.target.value)}
                className="min-h-11 rounded-xl border border-sand bg-ivory px-3 py-2 text-sm text-ink"
              />
            </label>
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft disabled:opacity-60 text-ivory text-sm font-medium transition-colors cursor-pointer"
            >
              {isExporting ? "Exporting…" : "Export CSV"}
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg text-ink">Import CSV</h3>
            {preview && (
              <span className="px-3 py-1 rounded-full bg-cream-subtle border border-sand text-xs font-medium text-ink-soft">
                {preview.isAppFormat
                  ? "App CSV format detected"
                  : "Custom bank CSV"}
              </span>
            )}
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
            <span>Choose CSV file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => void handleFileChange(event)}
              className="min-h-11 rounded-xl border border-sand bg-cream-subtle px-3 py-2 text-sm text-ink file:border-0 file:rounded-full file:bg-ink file:text-ivory file:px-3 file:py-1 file:text-xs file:font-medium cursor-pointer"
            />
            {fileName && (
              <span className="text-xs text-stone-muted">
                Loaded: {fileName}
              </span>
            )}
          </label>

          {isPreviewing && (
            <p className="text-xs text-stone-muted">Parsing CSV preview…</p>
          )}

          {preview && preview.headers.length > 0 && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {MAPPING_FIELDS.map(({ key, label, required }) => (
                  <label
                    key={key}
                    className="flex flex-col gap-1 text-xs font-medium text-ink-soft"
                  >
                    <span>{label}</span>
                    <select
                      value={mapping[key] ?? ""}
                      onChange={(event) =>
                        void handleMappingChange(key, event.target.value)
                      }
                      className="min-h-10 rounded-xl border border-sand bg-ivory px-3 py-2 text-sm text-ink"
                    >
                      <option value="">
                        {required ? "Select column…" : "— None —"}
                      </option>
                      {preview.headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs sm:text-sm text-ink-soft cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(mapping.invertAmounts)}
                  onChange={(event) =>
                    void handleInvertChange(event.target.checked)
                  }
                  className="h-4 w-4 accent-ink"
                />
                <span>
                  Invert amount signs (treat positive amounts as expenses when
                  no Type column is mapped)
                </span>
              </label>

              <div className="flex flex-wrap gap-2">
                <span className="px-3 py-1 rounded-full bg-olive-soft border border-olive-border text-xs font-medium text-olive">
                  Ready: {readyCount}
                </span>
                <span className="px-3 py-1 rounded-full bg-cream-subtle border border-sand text-xs font-medium text-ink-soft">
                  Skipped: {skippedCount}
                </span>
                <span className="px-3 py-1 rounded-full bg-terracotta-soft border border-terracotta-border text-xs font-medium text-terracotta">
                  Errors: {errorCount}
                </span>
              </div>

              {(readyCount > 0 || skippedCount > 0 || errorCount > 0) && (
                <div className="overflow-x-auto border border-sand rounded-xl">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead className="bg-cream-subtle border-b border-sand text-stone-muted">
                      <tr>
                        <th className="px-3 py-2 font-medium">Row</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Date</th>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium">Amount</th>
                        <th className="px-3 py-2 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.readyRows.map((row) => (
                        <tr
                          key={`ready-${row.rowNumber}`}
                          className="border-b border-sand/60"
                        >
                          <td className="px-3 py-2 text-stone-muted">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2 text-olive font-medium">
                            Ready
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="px-3 py-2">{row.name}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {row.type === "expense" ? "-" : "+"}
                            {formatAmount(row.amount)}
                          </td>
                          <td className="px-3 py-2 text-stone-muted">
                            {row.categoryName ?? "Uncategorized"}
                          </td>
                        </tr>
                      ))}
                      {preview.skippedRows.map((row) => (
                        <tr
                          key={`skipped-${row.rowNumber}`}
                          className="border-b border-sand/60 bg-cream-subtle/50"
                        >
                          <td className="px-3 py-2 text-stone-muted">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2 text-ink-soft font-medium">
                            Skipped
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="px-3 py-2">{row.name}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {formatAmount(row.amount)}
                          </td>
                          <td className="px-3 py-2 text-stone-muted">
                            {row.reason}
                          </td>
                        </tr>
                      ))}
                      {preview.errorRows.map((row) => (
                        <tr
                          key={`error-${row.rowNumber}`}
                          className="border-b border-sand/60 bg-terracotta-soft/40"
                        >
                          <td className="px-3 py-2 text-stone-muted">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2 text-terracotta font-medium">
                            Error
                          </td>
                          <td className="px-3 py-2 text-stone-muted">—</td>
                          <td className="px-3 py-2 truncate max-w-44">
                            {row.rawLine}
                          </td>
                          <td className="px-3 py-2 text-stone-muted">—</td>
                          <td className="px-3 py-2 text-terracotta">
                            {row.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-11 px-5 py-2.5 rounded-full border border-sand bg-ivory hover:bg-cream-subtle text-ink-soft text-sm font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={readyCount === 0 || isImporting || isPreviewing}
                  className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft disabled:opacity-50 disabled:cursor-not-allowed text-ivory text-sm font-medium transition-colors cursor-pointer"
                >
                  {isImporting
                    ? "Importing…"
                    : `Import ${readyCount} Transaction${readyCount === 1 ? "" : "s"}`}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
