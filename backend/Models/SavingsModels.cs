// The purpose of this file is to define the DTOs and request payloads for savings goals and contributions.

namespace backend.Models;

public sealed class SavingsContributionDto
{
    public Guid Id { get; set; }
    public Guid SavingsGoalId { get; set; }

    // Non-null when auto-logged from a paid recurring savings occurrence.
    public Guid? RecurringOccurrenceId { get; set; }
    public decimal Amount { get; set; }
    public string Type { get; set; } = "deposit";
    public string ContributedOn { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class SavingsGoalDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal TargetAmount { get; set; }
    public string? TargetDate { get; set; }
    public string? Notes { get; set; }
    public bool IsArchived { get; set; }

    // Derived from deposits minus withdrawals; never stored as a column.
    public decimal CurrentSaved { get; set; }
    public decimal PercentComplete { get; set; }
    public int LinkedRecurringCount { get; set; }
    public IReadOnlyList<string> LinkedRecurringNames { get; set; } = [];
    public IReadOnlyList<SavingsContributionDto> Contributions { get; set; } = [];
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed record CreateSavingsGoalRequest(
    string? Name,
    decimal? TargetAmount,
    string? TargetDate,
    string? Notes
);

public sealed record UpdateSavingsGoalRequest(
    string? Name,
    decimal? TargetAmount,
    string? TargetDate,
    string? Notes,
    // Nullable so omitting isArchived on PUT keeps the goal's existing archive state.
    bool? IsArchived
);

public sealed record CreateSavingsContributionRequest(
    decimal? Amount,
    string? Type,
    string? ContributedOn,
    string? Notes
);
