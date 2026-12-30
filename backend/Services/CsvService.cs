// The purpose of this file is to parse, validate, auto-detect, and safely serialize RFC 4180 CSV transaction data.
using System.Globalization;
using System.Text;
using backend.Models;

namespace backend.Services;

public sealed record CsvExportRow(
    string Date,
    string Name,
    decimal Amount,
    string Type,
    string? Category,
    string? Notes
);

public static class CsvService
{
    public static readonly string[] AppHeaders =
    [
        "Date",
        "Name",
        "Amount",
        "Type",
        "Category",
        "Notes",
    ];

    private static readonly string[] KnownHeaderTokens =
    [
        "date",
        "transaction date",
        "posting date",
        "posted date",
        "trans date",
        "name",
        "description",
        "merchant",
        "payee",
        "details",
        "memo",
        "title",
        "amount",
        "debit",
        "credit",
        "value",
        "type",
        "category",
        "notes",
        "note",
    ];

    private static readonly string[] DateFormats =
    [
        "yyyy-MM-dd",
        "yyyy/MM/dd",
        "MM/dd/yyyy",
        "M/d/yyyy",
        "MM-dd-yyyy",
        "M-d-yyyy",
        "MMM d, yyyy",
        "MMMM d, yyyy",
    ];

    public static string SerializeExport(IEnumerable<CsvExportRow> rows)
    {
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", AppHeaders));

        foreach (var row in rows)
        {
            var amount = row.Amount.ToString("0.00", CultureInfo.InvariantCulture);
            sb.Append(EscapeTextField(row.Date))
                .Append(',')
                .Append(EscapeTextField(row.Name))
                .Append(',')
                .Append(amount)
                .Append(',')
                .Append(EscapeTextField(row.Type))
                .Append(',')
                .Append(EscapeTextField(row.Category ?? string.Empty))
                .Append(',')
                .AppendLine(EscapeTextField(row.Notes ?? string.Empty));
        }

        return sb.ToString();
    }

    public static string EscapeTextField(string? value)
    {
        var text = value ?? string.Empty;
        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Prefix text fields starting with formula triggers (=, +, -, @, tab, CR) so spreadsheets
        // do not execute user-entered text as formulas on open. Numeric Amount cells bypass this helper.
        if (text.Length > 0 && IsFormulaPrefix(text[0]))
        {
            text = "'" + text;
        }

        var needsQuotes =
            text.Contains(',') || text.Contains('"') || text.Contains('\n') || text.Contains('\r');

        if (!needsQuotes)
        {
            return text;
        }

        return "\"" + text.Replace("\"", "\"\"") + "\"";
    }

    public static bool IsFormulaPrefix(char ch) => ch is '=' or '+' or '-' or '@' or '\t' or '\r';

    public static List<(int RowNumber, List<string> Fields)> ParseRecords(string? csvContent)
    {
        var records = new List<(int RowNumber, List<string> Fields)>();
        if (string.IsNullOrEmpty(csvContent))
        {
            return records;
        }

        var content = csvContent.StartsWith('\uFEFF') ? csvContent[1..] : csvContent;
        var row = new List<string>();
        var field = new StringBuilder();
        var inQuotes = false;
        var lineNumber = 1;
        var rowStartLine = 1;
        var hasContent = false;

        for (var i = 0; i < content.Length; i++)
        {
            var ch = content[i];

            if (inQuotes)
            {
                if (ch == '"')
                {
                    if (i + 1 < content.Length && content[i + 1] == '"')
                    {
                        field.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = false;
                    }
                }
                else
                {
                    field.Append(ch);
                    if (ch == '\r')
                    {
                        if (i + 1 < content.Length && content[i + 1] == '\n')
                        {
                            field.Append('\n');
                            i++;
                        }
                        lineNumber++;
                    }
                    else if (ch == '\n')
                    {
                        lineNumber++;
                    }
                }
                continue;
            }

            if (ch == '"' && field.Length == 0)
            {
                inQuotes = true;
                hasContent = true;
            }
            else if (ch == ',')
            {
                row.Add(field.ToString());
                field.Clear();
                hasContent = true;
            }
            else if (ch is '\r' or '\n')
            {
                if (ch == '\r' && i + 1 < content.Length && content[i + 1] == '\n')
                {
                    i++;
                }

                row.Add(field.ToString());
                field.Clear();

                if (hasContent || row.Any(cell => !string.IsNullOrWhiteSpace(cell)))
                {
                    records.Add((rowStartLine, row));
                }

                row = [];
                hasContent = false;
                lineNumber++;
                rowStartLine = lineNumber;
            }
            else
            {
                field.Append(ch);
                if (!char.IsWhiteSpace(ch))
                {
                    hasContent = true;
                }
            }
        }

        if (hasContent || field.Length > 0 || row.Count > 0)
        {
            row.Add(field.ToString());
            if (row.Any(cell => !string.IsNullOrWhiteSpace(cell)))
            {
                records.Add((rowStartLine, row));
            }
        }

        return records;
    }

    public static CsvPreviewResponse Preview(
        string? csvContent,
        CsvColumnMapping? requestedMapping,
        IReadOnlySet<(int Year, int Month)> existingMonths
    )
    {
        var records = ParseRecords(csvContent);
        if (records.Count == 0)
        {
            return new CsvPreviewResponse(
                [],
                false,
                requestedMapping ?? new CsvColumnMapping(null, null, null),
                [],
                [],
                []
            );
        }

        var firstRow = records[0].Fields;
        var hasHeader = LooksLikeHeaderRow(firstRow);

        List<string> headers;
        IEnumerable<(int RowNumber, List<string> Fields)> dataRows;

        if (hasHeader)
        {
            headers = firstRow
                .Select((h, idx) => string.IsNullOrWhiteSpace(h) ? $"Column {idx + 1}" : h.Trim())
                .ToList();
            dataRows = records.Skip(1);
        }
        else
        {
            var maxCols = records.Max(r => r.Fields.Count);
            headers = Enumerable.Range(1, maxCols).Select(i => $"Column {i}").ToList();
            dataRows = records;
        }

        var isAppFormat = hasHeader && IsAppHeaderSet(headers);
        var mapping = requestedMapping ?? DetectMapping(headers, hasHeader ? null : firstRow);
        var headerIndex = BuildHeaderIndex(headers);

        var readyRows = new List<CsvTransactionRow>();
        var skippedRows = new List<CsvSkippedRow>();
        var errorRows = new List<CsvErrorRow>();

        foreach (var (rowNumber, fields) in dataRows)
        {
            var rawLine = string.Join(",", fields);
            var (validated, error) = ValidateDataRow(rowNumber, fields, headerIndex, mapping);
            if (error is not null || validated is null)
            {
                errorRows.Add(new CsvErrorRow(rowNumber, rawLine, error ?? "Invalid row."));
                continue;
            }

            var parsedDate = DateOnly.ParseExact(
                validated.Date,
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture
            );
            if (!existingMonths.Contains((parsedDate.Year, parsedDate.Month)))
            {
                skippedRows.Add(
                    new CsvSkippedRow(
                        validated.RowNumber,
                        validated.Date,
                        validated.Name,
                        validated.Amount,
                        validated.Type,
                        validated.CategoryName,
                        validated.Notes,
                        $"No budget tracker covers {parsedDate.Year:D4}-{parsedDate.Month:D2}"
                    )
                );
                continue;
            }

            readyRows.Add(validated);
        }

        return new CsvPreviewResponse(
            headers,
            isAppFormat,
            mapping,
            readyRows,
            skippedRows,
            errorRows
        );
    }

    public static (CsvTransactionRow? Row, string? Error) ValidateTransactionRow(
        CsvTransactionRow row
    )
    {
        if (!TryParseDate(row.Date, out var date))
        {
            return (null, $"Invalid date '{row.Date}'.");
        }

        var name = row.Name?.Trim() ?? string.Empty;
        if (name.Length == 0)
        {
            return (null, "Name is required.");
        }

        if (name.Length > 100)
        {
            return (null, "Name must be 100 characters or fewer.");
        }

        var amount = Math.Round(row.Amount, 2, MidpointRounding.AwayFromZero);
        if (amount <= 0m)
        {
            return (null, "Amount must be greater than zero.");
        }

        var type = NormalizeType(row.Type);
        if (type is null)
        {
            return (null, $"Invalid transaction type '{row.Type}'.");
        }

        var category = string.IsNullOrWhiteSpace(row.CategoryName) ? null : row.CategoryName.Trim();
        if (category is not null && category.Length > 60)
        {
            return (null, "Category name must be 60 characters or fewer.");
        }

        var notes = string.IsNullOrWhiteSpace(row.Notes) ? null : row.Notes.Trim();

        return (
            new CsvTransactionRow(
                row.RowNumber,
                date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                name,
                amount,
                type,
                category,
                notes
            ),
            null
        );
    }

    public static bool IsAppHeaderSet(IReadOnlyList<string> headers)
    {
        var normalized = headers
            .Select(h => h.Trim().ToLowerInvariant())
            .ToHashSet(StringComparer.Ordinal);
        return AppHeaders.All(expected => normalized.Contains(expected.ToLowerInvariant()));
    }

    public static bool LooksLikeHeaderRow(IReadOnlyList<string> row)
    {
        if (row.Count == 0)
        {
            return false;
        }

        var normalized = row.Select(c => c.Trim().ToLowerInvariant()).ToList();
        if (normalized.Any(c => KnownHeaderTokens.Contains(c)))
        {
            return true;
        }

        // If any cell is a date or currency amount, treat the first row as data.
        var looksLikeData = row.Any(cell =>
            TryParseDate(cell, out _) || TryParseAmount(cell, out _)
        );
        return !looksLikeData;
    }

    public static CsvColumnMapping DetectMapping(
        IReadOnlyList<string> headers,
        IReadOnlyList<string>? sampleRow = null
    )
    {
        string? FindHeader(params string[] candidates)
        {
            foreach (var candidate in candidates)
            {
                var exact = headers.FirstOrDefault(h =>
                    string.Equals(h.Trim(), candidate, StringComparison.OrdinalIgnoreCase)
                );
                if (exact is not null)
                {
                    return exact;
                }
            }

            foreach (var candidate in candidates)
            {
                var partial = headers.FirstOrDefault(h =>
                    h.Contains(candidate, StringComparison.OrdinalIgnoreCase)
                );
                if (partial is not null)
                {
                    return partial;
                }
            }

            return null;
        }

        var dateCol = FindHeader(
            "date",
            "transaction date",
            "posting date",
            "posted date",
            "trans date"
        );
        var nameCol = FindHeader(
            "name",
            "description",
            "merchant",
            "payee",
            "details",
            "title",
            "memo"
        );
        var amountCol = FindHeader("amount", "transaction amount", "debit", "value");
        var typeCol = FindHeader("type", "transaction type", "dr/cr", "debit/credit");
        var categoryCol = FindHeader("category", "cat");
        var notesCol = FindHeader("notes", "note");
        if (notesCol is null && !string.Equals(nameCol, "memo", StringComparison.OrdinalIgnoreCase))
        {
            notesCol = FindHeader("memo");
        }

        if (sampleRow is not null)
        {
            if (dateCol is null)
            {
                for (var i = 0; i < Math.Min(headers.Count, sampleRow.Count); i++)
                {
                    if (TryParseDate(sampleRow[i], out _))
                    {
                        dateCol = headers[i];
                        break;
                    }
                }
            }

            if (amountCol is null)
            {
                for (var i = 0; i < Math.Min(headers.Count, sampleRow.Count); i++)
                {
                    if (headers[i] != dateCol && TryParseAmount(sampleRow[i], out _))
                    {
                        amountCol = headers[i];
                        break;
                    }
                }
            }

            if (nameCol is null)
            {
                for (var i = 0; i < headers.Count; i++)
                {
                    if (headers[i] != dateCol && headers[i] != amountCol)
                    {
                        nameCol = headers[i];
                        break;
                    }
                }
            }
        }

        return new CsvColumnMapping(dateCol, nameCol, amountCol, typeCol, categoryCol, notesCol);
    }

    public static bool TryParseDate(string? raw, out DateOnly date)
    {
        date = default;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return false;
        }

        var trimmed = raw.Trim();
        if (
            DateOnly.TryParseExact(
                trimmed,
                DateFormats,
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out date
            )
        )
        {
            return true;
        }

        return DateOnly.TryParse(
            trimmed,
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out date
        );
    }

    public static bool TryParseAmount(string? raw, out decimal amount)
    {
        amount = 0m;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return false;
        }

        var text = raw.Trim();
        var negative = false;

        if (text.StartsWith('(') && text.EndsWith(')'))
        {
            negative = true;
            text = text[1..^1].Trim();
        }

        text = text.Replace("$", string.Empty, StringComparison.Ordinal)
            .Replace("CAD", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace("USD", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace(" ", string.Empty, StringComparison.Ordinal);

        if (
            !decimal.TryParse(
                text,
                NumberStyles.Number | NumberStyles.AllowLeadingSign,
                CultureInfo.InvariantCulture,
                out var parsed
            )
        )
        {
            return false;
        }

        amount = negative ? -Math.Abs(parsed) : parsed;
        return true;
    }

    private static (CsvTransactionRow? Row, string? Error) ValidateDataRow(
        int rowNumber,
        IReadOnlyList<string> fields,
        Dictionary<string, int> headerIndex,
        CsvColumnMapping mapping
    )
    {
        if (
            string.IsNullOrWhiteSpace(mapping.DateColumn)
            || !headerIndex.TryGetValue(mapping.DateColumn.Trim(), out var dateIdx)
        )
        {
            return (null, "Date column is not mapped.");
        }

        if (
            string.IsNullOrWhiteSpace(mapping.NameColumn)
            || !headerIndex.TryGetValue(mapping.NameColumn.Trim(), out var nameIdx)
        )
        {
            return (null, "Name column is not mapped.");
        }

        if (
            string.IsNullOrWhiteSpace(mapping.AmountColumn)
            || !headerIndex.TryGetValue(mapping.AmountColumn.Trim(), out var amountIdx)
        )
        {
            return (null, "Amount column is not mapped.");
        }

        var rawDate = GetField(fields, dateIdx);
        if (!TryParseDate(rawDate, out var parsedDate))
        {
            return (null, $"Invalid date '{rawDate}'.");
        }

        var rawName = GetField(fields, nameIdx).Trim();
        if (rawName.Length == 0)
        {
            return (null, "Name is required.");
        }

        if (rawName.Length > 100)
        {
            return (null, "Name must be 100 characters or fewer.");
        }

        var rawAmount = GetField(fields, amountIdx);
        if (!TryParseAmount(rawAmount, out var signedAmount) || signedAmount == 0m)
        {
            return (null, $"Invalid amount '{rawAmount}'.");
        }

        if (mapping.InvertAmounts)
        {
            signedAmount = -signedAmount;
        }

        string? type = null;
        if (
            !string.IsNullOrWhiteSpace(mapping.TypeColumn)
            && headerIndex.TryGetValue(mapping.TypeColumn.Trim(), out var typeIdx)
        )
        {
            var rawType = GetField(fields, typeIdx);
            if (!string.IsNullOrWhiteSpace(rawType))
            {
                type = NormalizeType(rawType);
                if (type is null)
                {
                    return (null, $"Invalid type '{rawType}'.");
                }
            }
        }

        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // When a bank CSV has no Type column (or the cell is blank), infer type from the signed amount:
        // negative is an expense and positive is a deposit, after applying invertAmounts if checked.
        type ??= signedAmount < 0m ? "expense" : "deposit";

        var absAmount = Math.Round(Math.Abs(signedAmount), 2, MidpointRounding.AwayFromZero);
        if (absAmount <= 0m)
        {
            return (null, "Amount must be greater than zero.");
        }

        string? category = null;
        if (
            !string.IsNullOrWhiteSpace(mapping.CategoryColumn)
            && headerIndex.TryGetValue(mapping.CategoryColumn.Trim(), out var catIdx)
        )
        {
            var rawCategory = GetField(fields, catIdx).Trim();
            if (rawCategory.Length > 60)
            {
                return (null, "Category name must be 60 characters or fewer.");
            }

            category = rawCategory.Length == 0 ? null : rawCategory;
        }

        string? notes = null;
        if (
            !string.IsNullOrWhiteSpace(mapping.NotesColumn)
            && headerIndex.TryGetValue(mapping.NotesColumn.Trim(), out var notesIdx)
        )
        {
            var rawNotes = GetField(fields, notesIdx).Trim();
            notes = rawNotes.Length == 0 ? null : rawNotes;
        }

        return (
            new CsvTransactionRow(
                rowNumber,
                parsedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                rawName,
                absAmount,
                type,
                category,
                notes
            ),
            null
        );
    }

    private static string? NormalizeType(string? raw)
    {
        var value = raw?.Trim().ToLowerInvariant();
        return value switch
        {
            "expense" or "debit" or "withdrawal" or "out" => "expense",
            "deposit" or "credit" or "income" or "in" => "deposit",
            _ => null,
        };
    }

    private static Dictionary<string, int> BuildHeaderIndex(IReadOnlyList<string> headers)
    {
        var map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < headers.Count; i++)
        {
            var key = headers[i].Trim();
            if (!map.ContainsKey(key))
            {
                map[key] = i;
            }
        }

        return map;
    }

    private static string GetField(IReadOnlyList<string> fields, int index) =>
        index >= 0 && index < fields.Count ? fields[index] : string.Empty;
}
