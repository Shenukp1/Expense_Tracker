// The purpose of this file is to define allowed constants and API/DTO records
// for income streams, recurring commitments, and occurrences.

namespace backend.Models;

public static class RecurringConstants
{
    public static readonly HashSet<string> IncomeCadences = new(StringComparer.Ordinal)
    {
        "weekly",
        "biweekly",
        "monthly",
        "annual",
        "one_time",
    };

    // Recurring commitments omit "one_time"; one-off expenses belong on transactions.
    public static readonly HashSet<string> RecurringCadences = new(StringComparer.Ordinal)
    {
        "weekly",
        "biweekly",
        "monthly",
        "annual",
    };

    public static readonly HashSet<string> CommitmentTypes = new(StringComparer.Ordinal)
    {
        "bill",
        "savings",
    };

    public static readonly HashSet<string> OccurrenceStatuses = new(StringComparer.Ordinal)
    {
        "unpaid",
        "paid",
        "skipped",
    };
}

public sealed record IncomeStreamDto(
    Guid Id,
    string Name,
    decimal Amount,
    string Cadence,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool IsActive,
    string? Notes,
    decimal? ProjectedMonthlyAmount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt
);

public sealed record IncomeStreamsResponse(
    IReadOnlyList<IncomeStreamDto> Streams,
    string? Month,
    decimal? ProjectedMonthlyTotal
);

public sealed record IncomeStreamRequest(
    string? Name,
    decimal? Amount,
    string? Cadence,
    DateOnly? StartDate,
    DateOnly? EndDate,
    bool? IsActive,
    string? Notes
);

public sealed record ValidatedIncomeStream(
    string Name,
    decimal Amount,
    string Cadence,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool IsActive,
    string? Notes
);

public sealed record RecurringCommitmentRequest(
    string? Name,
    decimal? Amount,
    string? CommitmentType,
    string? Cadence,
    DateOnly? StartDate,
    DateOnly? EndDate,
    Guid? CategoryId,
    Guid? SavingsGoalId,
    bool? IsActive,
    string? Notes
);

public sealed record ValidatedRecurringCommitment(
    string Name,
    decimal Amount,
    string CommitmentType,
    string Cadence,
    DateOnly StartDate,
    DateOnly? EndDate,
    Guid? CategoryId,
    Guid? SavingsGoalId,
    bool IsActive,
    string? Notes
);

public sealed record RecurringCommitmentDto(
    Guid Id,
    string Name,
    decimal Amount,
    string CommitmentType,
    string Cadence,
    DateOnly StartDate,
    DateOnly? EndDate,
    Guid? CategoryId,
    string? CategoryName,
    Guid? SavingsGoalId,
    string? SavingsGoalName,
    bool IsActive,
    string? Notes,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt
);

public sealed record RecurringOccurrenceDto(
    Guid Id,
    Guid RecurringCommitmentId,
    DateOnly DueDate,
    decimal AmountDue,
    string Status,
    DateTimeOffset? PaidAt,
    Guid? TransactionId
);

public sealed record RecurringCommitmentMonthDto(
    Guid Id,
    string Name,
    decimal Amount,
    string CommitmentType,
    string Cadence,
    DateOnly StartDate,
    DateOnly? EndDate,
    Guid? CategoryId,
    string? CategoryName,
    Guid? SavingsGoalId,
    string? SavingsGoalName,
    bool IsActive,
    string? Notes,
    IReadOnlyList<RecurringOccurrenceDto> CurrentMonthOccurrences,
    IReadOnlyList<RecurringOccurrenceDto> PriorUnpaidOccurrences,
    int UnpaidCount,
    int UnpaidMultiplier,
    decimal CumulativeAmountDue,
    decimal CarriedArrearsAmount,
    decimal DueThisMonthAmount,
    decimal PaidThisMonthAmount
);

public sealed record RecurringMonthSummaryDto(
    decimal DueThisMonth,
    decimal CarriedArrears,
    decimal Paid
);

public sealed record RecurringMonthResponse(
    string Month,
    RecurringMonthSummaryDto Summary,
    IReadOnlyList<RecurringCommitmentMonthDto> Commitments
);

public sealed record UpdateOccurrenceRequest(string? Status, bool? PostToBudget, Guid? CategoryId);
