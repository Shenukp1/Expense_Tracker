// The purpose of this file is to define request, response, and database record types for auth and categories.

namespace backend.Models;

public sealed class UserRecord
{
    public Guid Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string CurrencyCode { get; set; } = "USD";
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    // Trim fixed-width CHAR(3) currency values returned by Postgres.
    public UserDto ToDto() => new(Id, Username, CurrencyCode.Trim());
}

public sealed class SessionUserRecord
{
    public Guid SessionId { get; set; }
    public Guid UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public string CurrencyCode { get; set; } = "USD";
    public DateTimeOffset ExpiresAt { get; set; }

    public UserDto ToUserDto() => new(UserId, Username, CurrencyCode.Trim());
}

public sealed record UserDto(Guid Id, string Username, string CurrencyCode);

public sealed record RegisterRequest(string? Username, string? Password, string? InviteCode);

public sealed record LoginRequest(string? Username, string? Password);

public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);

public sealed record UpdateCurrencyRequest(string? CurrencyCode);

public sealed class CategoryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed record CategoryRequest(string? Name);

public sealed record HealthResponse(string Status);

public sealed record ErrorResponse(string Error);

public sealed record AuthSettings(string InviteCode, bool CookieSecure);
