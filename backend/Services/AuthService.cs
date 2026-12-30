// The purpose of this file is to handle password hashing, session tokens, input validation, and auth cookie options.

using System.Security.Cryptography;
using System.Text;
using backend.Models;
using Microsoft.AspNetCore.Identity;

namespace backend.Services;

public sealed class AuthService
{
    public const string SessionCookieName = "sid";
    public static readonly TimeSpan SessionDuration = TimeSpan.FromDays(30);

    private readonly PasswordHasher<UserRecord> _passwordHasher = new();

    public string HashPassword(UserRecord user, string password) =>
        _passwordHasher.HashPassword(user, password);

    public PasswordVerificationResult VerifyPassword(UserRecord user, string password) =>
        _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, password);

    public static string GenerateSessionToken()
    {
        byte[] bytes = RandomNumberGenerator.GetBytes(32);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Store only SHA-256 digests of raw session tokens in Postgres so a database
    // leak never exposes usable `sid` cookies.
    public static string HashToken(string token)
    {
        byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    public static bool IsValidInviteCode(string? providedCode, string? configuredCode)
    {
        if (string.IsNullOrWhiteSpace(providedCode) || string.IsNullOrWhiteSpace(configuredCode))
        {
            return false;
        }

        // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        // Compare SHA-256 digests with FixedTimeEquals so invite-code verification
        // runs in constant time and does not leak length differences.
        byte[] providedHash = SHA256.HashData(Encoding.UTF8.GetBytes(providedCode));
        byte[] configuredHash = SHA256.HashData(Encoding.UTF8.GetBytes(configuredCode));
        return CryptographicOperations.FixedTimeEquals(providedHash, configuredHash);
    }

    public static (string Username, string? Error) ValidateUsername(string? username)
    {
        string trimmed = username?.Trim() ?? string.Empty;
        if (trimmed.Length < 3 || trimmed.Length > 50)
        {
            return (string.Empty, "Username must be between 3 and 50 characters.");
        }

        return (trimmed, null);
    }

    public static string? ValidatePassword(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < 8)
        {
            return "Password must be at least 8 characters.";
        }

        return null;
    }

    public static (string CurrencyCode, string? Error) ValidateCurrencyCode(string? currencyCode)
    {
        string normalized = currencyCode?.Trim().ToUpperInvariant() ?? string.Empty;
        if (normalized is not ("USD" or "CAD"))
        {
            return (string.Empty, "Currency code must be USD or CAD.");
        }

        return (normalized, null);
    }

    public static (string Name, string? Error) ValidateCategoryName(string? name)
    {
        string trimmed = name?.Trim() ?? string.Empty;
        if (trimmed.Length < 1 || trimmed.Length > 60)
        {
            return (string.Empty, "Category name must be between 1 and 60 characters.");
        }

        return (trimmed, null);
    }

    // Keep HttpOnly + SameSite=Lax; `cookieSecure` defaults to true for HTTPS behind Tailscale.
    public static CookieOptions BuildSessionCookieOptions(
        bool cookieSecure,
        DateTimeOffset expires
    ) =>
        new()
        {
            HttpOnly = true,
            SameSite = SameSiteMode.Lax,
            Path = "/",
            Secure = cookieSecure,
            Expires = expires,
        };

    public static CookieOptions BuildExpiredCookieOptions(bool cookieSecure) =>
        new()
        {
            HttpOnly = true,
            SameSite = SameSiteMode.Lax,
            Path = "/",
            Secure = cookieSecure,
            Expires = DateTimeOffset.UnixEpoch,
        };
}
