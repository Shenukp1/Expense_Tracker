// The purpose of this file is to define the DTOs, DB row mappings, validation
// records, and mutation result types for monthly budget trackers and transactions.

using backend.Services;

namespace backend.Models;

public sealed record TransactionDto(
    Guid Id,
    Guid MonthAllocationId,
    string MonthKey,
    Guid? CategoryId,
    string? CategoryName,
    string Name,
    decimal Amount,
    string Type,
    string OccurredOn,
    string? Notes
);

public sealed record MonthAllocationDto(
    Guid Id,
    Guid TrackerId,
    string MonthKey,
    int Year,
    int Month, // 0..11 in API JSON to match existing frontend helpers (DB rows store 1..12).
    decimal Budget,
    decimal RolloverIn,
    decimal EffectiveBudget,
    decimal TotalExpenses,
    decimal TotalDeposits,
    decimal EndingBalance,
    IReadOnlyList<TransactionDto> Transactions
);

public sealed record MonthlyBudgetTrackerDto(
    Guid Id,
    string StartMonthKey,
    string EndMonthKey,
    bool CarryOverFromPrevious,
    IReadOnlyList<MonthAllocationDto> Months
);

public sealed record MonthBudgetInput(string? MonthKey, decimal Budget);

public sealed record SaveTrackerRequest(
    string? StartMonthKey,
    string? EndMonthKey,
    bool? CarryOverFromPrevious,
    IReadOnlyList<MonthBudgetInput>? Months
);

public sealed record SaveTransactionRequest(
    Guid? MonthAllocationId,
    string? MonthKey,
    Guid? CategoryId,
    string? Name,
    decimal Amount,
    string? Type,
    string? OccurredOn,
    string? Notes
);

public sealed record TransactionSearchFilter(
    string? Query,
    Guid? CategoryId,
    string? Type,
    DateOnly? From,
    DateOnly? To
);

public sealed class TrackerRow
{
    public Guid Id { get; set; }
    public short StartYear { get; set; }
    public short StartMonth { get; set; }
    public short EndYear { get; set; }
    public short EndMonth { get; set; }
    public bool CarryOverFromPrevious { get; set; }
}

public sealed class MonthAllocationRow
{
    public Guid Id { get; set; }
    public Guid TrackerId { get; set; }
    public short Year { get; set; }
    public short Month { get; set; }
    public decimal BudgetAmount { get; set; }
}

public sealed class TransactionRow
{
    public Guid Id { get; set; }
    public Guid MonthAllocationId { get; set; }
    public short Year { get; set; }
    public short Month { get; set; }
    public Guid? CategoryId { get; set; }
    public string? CategoryName { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string Type { get; set; } = string.Empty;
    public string OccurredOn { get; set; } = string.Empty;
    public string? Notes { get; set; }

    public TransactionDto ToDto() =>
        new(
            Id,
            MonthAllocationId,
            RolloverCalculator.FormatMonthKey(Year, Month),
            CategoryId,
            CategoryName,
            Name,
            Amount,
            Type,
            OccurredOn,
            Notes
        );
}

public sealed record YearMonth(int Year, int Month) : IComparable<YearMonth>
{
    public int CompareTo(YearMonth? other)
    {
        if (other is null)
        {
            return 1;
        }

        var yearCompare = Year.CompareTo(other.Year);
        return yearCompare != 0 ? yearCompare : Month.CompareTo(other.Month);
    }

    public string ToMonthKey() => $"{Year:D4}-{Month:D2}";

    public string ToDisplayName() =>
        new DateOnly(Year, Month, 1).ToString(
            "MMMM yyyy",
            System.Globalization.CultureInfo.InvariantCulture
        );

    public YearMonth NextMonth() => Month == 12 ? new(Year + 1, 1) : new(Year, Month + 1);
}

public sealed record ValidatedTrackerInput(
    YearMonth Start,
    YearMonth End,
    bool CarryOverFromPrevious,
    IReadOnlyList<(YearMonth YearMonth, decimal Budget)> Months
);

public sealed record ValidatedTransactionInput(
    Guid? MonthAllocationId,
    YearMonth? Month,
    Guid? CategoryId,
    string Name,
    decimal Amount,
    string Type,
    DateOnly OccurredOn,
    string? Notes
);

public sealed record TrackerMutationResult(
    int StatusCode,
    string? Error,
    MonthlyBudgetTrackerDto? Tracker
)
{
    public static TrackerMutationResult Ok(MonthlyBudgetTrackerDto tracker) =>
        new(StatusCodes.Status200OK, null, tracker);

    public static TrackerMutationResult Created(MonthlyBudgetTrackerDto tracker) =>
        new(StatusCodes.Status201Created, null, tracker);

    public static TrackerMutationResult NotFound(string message) =>
        new(StatusCodes.Status404NotFound, message, null);

    public static TrackerMutationResult Conflict(string message) =>
        new(StatusCodes.Status409Conflict, message, null);
}

public sealed record DeleteResult(int StatusCode, string? Error)
{
    public static DeleteResult NoContent() => new(StatusCodes.Status204NoContent, null);

    public static DeleteResult NotFound(string message) =>
        new(StatusCodes.Status404NotFound, message);

    public static DeleteResult Conflict(string message) =>
        new(StatusCodes.Status409Conflict, message);
}

public sealed record TransactionMutationResult(
    int StatusCode,
    string? Error,
    TransactionDto? Transaction
)
{
    public static TransactionMutationResult Ok(TransactionDto transaction) =>
        new(StatusCodes.Status200OK, null, transaction);

    public static TransactionMutationResult Created(TransactionDto transaction) =>
        new(StatusCodes.Status201Created, null, transaction);

    public static TransactionMutationResult NotFound(string message) =>
        new(StatusCodes.Status404NotFound, message, null);
}
