// The purpose of this file is to unit test RFC 4180 CSV parsing, mapping, validation, and formula-injection escaping.
using backend.Models;
using backend.Services;
using Xunit;

namespace backend.Tests;

public sealed class CsvServiceTests
{
    [Fact]
    public void ParseRecords_HandlesRfc4180QuotesCommasEscapedQuotesAndCrLf()
    {
        var csv =
            "Date,Name,Amount,Type,Category,Notes\r\n"
            + "2026-12-01,\"Coffee, \"\"Best\"\" Shop\",6.50,expense,Dining,\"Line 1\nLine 2\"\r\n"
            + "2026-12-02,Payroll,2500.00,deposit,Income,\r\n";

        var records = CsvService.ParseRecords(csv);

        Assert.Equal(3, records.Count);
        Assert.Equal("Coffee, \"Best\" Shop", records[1].Fields[1]);
        Assert.Equal("Line 1\nLine 2", records[1].Fields[5]);
        Assert.Equal("Payroll", records[2].Fields[1]);
    }

    [Fact]
    public void SerializeExport_RoundTripsAppCsvAndNeutralizesFormulaInjection()
    {
        var rows = new[]
        {
            new CsvExportRow(
                "2026-12-05",
                "=SUM(A1:A2)",
                14.25m,
                "expense",
                "Dining, Takeout",
                "+note \"quoted\""
            ),
            new CsvExportRow("2026-12-06", "Salary", 3000m, "deposit", "Income", "@direct"),
        };

        var csv = CsvService.SerializeExport(rows);
        var lines = CsvService.ParseRecords(csv);

        Assert.Equal(CsvService.AppHeaders, lines[0].Fields);
        Assert.Equal("'=SUM(A1:A2)", lines[1].Fields[1]);
        Assert.Equal("14.25", lines[1].Fields[2]);
        Assert.Equal("Dining, Takeout", lines[1].Fields[4]);
        Assert.Equal("'+note \"quoted\"", lines[1].Fields[5]);
        Assert.Equal("3000.00", lines[2].Fields[2]);
        Assert.Equal("'@direct", lines[2].Fields[5]);

        var months = new HashSet<(int, int)> { (2026, 12) };
        var preview = CsvService.Preview(csv, null, months);

        Assert.True(preview.IsAppFormat);
        Assert.Equal(2, preview.ReadyRows.Count);
        Assert.Empty(preview.SkippedRows);
        Assert.Empty(preview.ErrorRows);
        Assert.Equal(14.25m, preview.ReadyRows[0].Amount);
        Assert.Equal("expense", preview.ReadyRows[0].Type);
        Assert.Equal(3000.00m, preview.ReadyRows[1].Amount);
        Assert.Equal("deposit", preview.ReadyRows[1].Type);
    }

    [Fact]
    public void Preview_SupportsBankCsvMappingSignedAmountsAndInvertOption()
    {
        var bankCsv =
            "Posting Date,Merchant Description,Transaction Amount,Memo\n"
            + "12/03/2026,\"Corner Market\",\"-42.80\",\"Groceries run\"\n"
            + "12/04/2026,\"Refund\",\"$15.00\",\"Returned item\"\n"
            + "2026-09-10,\"Old Cafe\",\"(9.50)\",\"Missing month\"\n";

        var months = new HashSet<(int, int)> { (2026, 12) };
        var mapping = new CsvColumnMapping(
            DateColumn: "Posting Date",
            NameColumn: "Merchant Description",
            AmountColumn: "Transaction Amount",
            NotesColumn: "Memo"
        );

        var preview = CsvService.Preview(bankCsv, mapping, months);

        Assert.False(preview.IsAppFormat);
        Assert.Equal(2, preview.ReadyRows.Count);
        Assert.Equal("2026-12-03", preview.ReadyRows[0].Date);
        Assert.Equal(42.80m, preview.ReadyRows[0].Amount);
        Assert.Equal("expense", preview.ReadyRows[0].Type);
        Assert.Equal("2026-12-04", preview.ReadyRows[1].Date);
        Assert.Equal(15.00m, preview.ReadyRows[1].Amount);
        Assert.Equal("deposit", preview.ReadyRows[1].Type);

        var skipped = Assert.Single(preview.SkippedRows);
        Assert.Equal("No budget tracker covers 2026-09", skipped.Reason);
        Assert.Equal(9.50m, skipped.Amount);
        Assert.Equal("expense", skipped.Type);

        var inverted = CsvService.Preview(bankCsv, mapping with { InvertAmounts = true }, months);
        Assert.Equal("deposit", inverted.ReadyRows[0].Type);
        Assert.Equal("expense", inverted.ReadyRows[1].Type);
    }

    [Fact]
    public void Preview_DetectsHeaderlessCsvAndReportsErrorRows()
    {
        var csv =
            "2026-12-01,Bakery,-8.50\n"
            + "not-a-date,Oops,-5.00\n"
            + "2026-12-02,,-5.00\n"
            + "2026-12-03,Zero,0\n";

        var months = new HashSet<(int, int)> { (2026, 12) };
        var preview = CsvService.Preview(csv, null, months);

        Assert.Equal(["Column 1", "Column 2", "Column 3"], preview.Headers);
        var ready = Assert.Single(preview.ReadyRows);
        Assert.Equal("Bakery", ready.Name);
        Assert.Equal(8.50m, ready.Amount);
        Assert.Equal("expense", ready.Type);

        Assert.Equal(3, preview.ErrorRows.Count);
        Assert.Contains(preview.ErrorRows, e => e.Reason.Contains("Invalid date"));
        Assert.Contains(preview.ErrorRows, e => e.Reason.Contains("Name is required"));
        Assert.Contains(preview.ErrorRows, e => e.Reason.Contains("Invalid amount"));
    }

    [Fact]
    public void EscapeTextField_LeavesSafeTextPlainAndEscapesDangerousPrefixes()
    {
        Assert.Equal("Groceries", CsvService.EscapeTextField("Groceries"));
        Assert.Equal("'=1+1", CsvService.EscapeTextField("=1+1"));
        Assert.Equal("'+cmd", CsvService.EscapeTextField("+cmd"));
        Assert.Equal("'-123", CsvService.EscapeTextField("-123"));
        Assert.Equal("'@home", CsvService.EscapeTextField("@home"));
    }
}
