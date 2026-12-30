// The purpose of this file is to define request and response DTOs for cash-flow overview, spending analytics, and CSV import/export.
namespace backend.Models;

public sealed record CashflowOverviewResponse(
    string Month,
    decimal ProjectedIncome,
    decimal RecurringBillsTotal,
    decimal RecurringArrearsTotal,
    decimal RecurringSavingsTotal,
    decimal FreelySpendable,
    decimal BudgetBase,
    decimal RolloverIn,
    decimal EffectiveBudget,
    decimal ActualExpenses,
    decimal ActualDeposits,
    decimal RemainingBudget,
    bool HasBudgetTracker,
    decimal TotalSaved,
    int SavingsGoalsCount
);

public sealed record MonthlySpendingTrendPoint(
    string MonthKey,
    decimal Budget,
    decimal EffectiveBudget,
    decimal Expenses,
    decimal Deposits,
    decimal NetSpent
);

public sealed record CategorySpendingBreakdownItem(
    Guid? CategoryId,
    string CategoryName,
    decimal TotalSpent,
    int Count
);

public sealed record SpendingAnalyticsResponse(
    string From,
    string To,
    IReadOnlyList<MonthlySpendingTrendPoint> MonthlyTrend,
    IReadOnlyList<CategorySpendingBreakdownItem> CategoryBreakdown
);

public sealed record CsvColumnMapping(
    string? DateColumn,
    string? NameColumn,
    string? AmountColumn,
    string? TypeColumn = null,
    string? CategoryColumn = null,
    string? NotesColumn = null,
    bool InvertAmounts = false
);

public sealed record CsvPreviewRequest(string? CsvContent, CsvColumnMapping? Mapping = null);

public sealed record CsvTransactionRow(
    int RowNumber,
    string Date,
    string Name,
    decimal Amount,
    string Type,
    string? CategoryName,
    string? Notes
);

public sealed record CsvSkippedRow(
    int RowNumber,
    string Date,
    string Name,
    decimal Amount,
    string Type,
    string? CategoryName,
    string? Notes,
    string Reason
);

public sealed record CsvErrorRow(int RowNumber, string RawLine, string Reason);

public sealed record CsvPreviewResponse(
    IReadOnlyList<string> Headers,
    bool IsAppFormat,
    CsvColumnMapping Mapping,
    IReadOnlyList<CsvTransactionRow> ReadyRows,
    IReadOnlyList<CsvSkippedRow> SkippedRows,
    IReadOnlyList<CsvErrorRow> ErrorRows
);

public sealed record CsvImportRequest(
    IReadOnlyList<CsvTransactionRow>? Rows = null,
    string? CsvContent = null,
    CsvColumnMapping? Mapping = null
);

public sealed record CsvImportResponse(int ImportedCount, int SkippedCount);
