// The purpose of this file is to map health, authentication, session, and account settings endpoints.

using backend.Middleware;
using backend.Models;
using backend.Repositories;
using backend.Services;
using Microsoft.AspNetCore.Identity;
using Npgsql;

namespace backend.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
            "/api/health",
            async (NpgsqlDataSource dataSource, CancellationToken ct) =>
            {
                try
                {
                    await using NpgsqlConnection conn = await dataSource.OpenConnectionAsync(ct);
                    await using var cmd = new NpgsqlCommand("SELECT 1", conn);
                    await cmd.ExecuteScalarAsync(ct);
                    return Results.Ok(new HealthResponse("ok"));
                }
                catch
                {
                    return Results.Json(
                        new ErrorResponse("Database unavailable."),
                        statusCode: StatusCodes.Status503ServiceUnavailable
                    );
                }
            }
        );

        app.MapPost(
            "/api/auth/register",
            async (
                RegisterRequest request,
                HttpContext httpContext,
                UserRepository userRepository,
                AuthService authService,
                AuthSettings authSettings,
                CancellationToken ct
            ) =>
            {
                if (!AuthService.IsValidInviteCode(request.InviteCode, authSettings.InviteCode))
                {
                    return Results.Json(
                        new ErrorResponse("Invalid invite code."),
                        statusCode: StatusCodes.Status403Forbidden
                    );
                }

                (string username, string? usernameError) = AuthService.ValidateUsername(
                    request.Username
                );
                if (usernameError is not null)
                {
                    return Results.BadRequest(new ErrorResponse(usernameError));
                }

                string? passwordError = AuthService.ValidatePassword(request.Password);
                if (passwordError is not null)
                {
                    return Results.BadRequest(new ErrorResponse(passwordError));
                }

                var tempUser = new UserRecord { Username = username };
                string passwordHash = authService.HashPassword(tempUser, request.Password!);

                UserRecord created;
                try
                {
                    created = await userRepository.CreateUserWithDefaultCategoriesAsync(
                        username,
                        passwordHash,
                        ct
                    );
                }
                catch (PostgresException ex)
                    when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
                {
                    return Results.Conflict(new ErrorResponse("Username is already taken."));
                }

                string token = AuthService.GenerateSessionToken();
                string tokenHash = AuthService.HashToken(token);
                DateTimeOffset expiresAt = DateTimeOffset.UtcNow.Add(AuthService.SessionDuration);

                await userRepository.CreateSessionAsync(created.Id, tokenHash, expiresAt, ct);
                httpContext.Response.Cookies.Append(
                    AuthService.SessionCookieName,
                    token,
                    AuthService.BuildSessionCookieOptions(authSettings.CookieSecure, expiresAt)
                );

                return Results.Created("/api/auth/me", created.ToDto());
            }
        );

        app.MapPost(
            "/api/auth/login",
            async (
                LoginRequest request,
                HttpContext httpContext,
                UserRepository userRepository,
                AuthService authService,
                AuthSettings authSettings,
                CancellationToken ct
            ) =>
            {
                string username = request.Username?.Trim() ?? string.Empty;
                string password = request.Password ?? string.Empty;
                if (username.Length == 0 || password.Length == 0)
                {
                    return Results.Json(
                        new ErrorResponse("Invalid username or password."),
                        statusCode: StatusCodes.Status401Unauthorized
                    );
                }

                UserRecord? user = await userRepository.GetByUsernameAsync(username, ct);
                if (user is null)
                {
                    return Results.Json(
                        new ErrorResponse("Invalid username or password."),
                        statusCode: StatusCodes.Status401Unauthorized
                    );
                }

                PasswordVerificationResult verification = authService.VerifyPassword(
                    user,
                    password
                );
                if (verification == PasswordVerificationResult.Failed)
                {
                    return Results.Json(
                        new ErrorResponse("Invalid username or password."),
                        statusCode: StatusCodes.Status401Unauthorized
                    );
                }

                // Upgrade legacy password hashes transparently after a valid login.
                if (verification == PasswordVerificationResult.SuccessRehashNeeded)
                {
                    string rehashed = authService.HashPassword(user, password);
                    await userRepository.UpdatePasswordHashAsync(user.Id, rehashed, ct);
                }

                string token = AuthService.GenerateSessionToken();
                string tokenHash = AuthService.HashToken(token);
                DateTimeOffset expiresAt = DateTimeOffset.UtcNow.Add(AuthService.SessionDuration);

                await userRepository.CreateSessionAsync(user.Id, tokenHash, expiresAt, ct);
                httpContext.Response.Cookies.Append(
                    AuthService.SessionCookieName,
                    token,
                    AuthService.BuildSessionCookieOptions(authSettings.CookieSecure, expiresAt)
                );

                return Results.Ok(user.ToDto());
            }
        );

        app.MapPost(
            "/api/auth/logout",
            async (
                HttpContext httpContext,
                UserRepository userRepository,
                AuthSettings authSettings,
                CancellationToken ct
            ) =>
            {
                // Fall back to hashing the raw cookie if middleware didn't find an active session row.
                string? tokenHash = httpContext.GetAuthenticatedTokenHash();
                if (
                    tokenHash is null
                    && httpContext.Request.Cookies.TryGetValue(
                        AuthService.SessionCookieName,
                        out string? rawToken
                    )
                    && !string.IsNullOrWhiteSpace(rawToken)
                )
                {
                    tokenHash = AuthService.HashToken(rawToken);
                }

                if (tokenHash is not null)
                {
                    await userRepository.DeleteSessionByTokenHashAsync(tokenHash, ct);
                }

                httpContext.Response.Cookies.Delete(
                    AuthService.SessionCookieName,
                    AuthService.BuildExpiredCookieOptions(authSettings.CookieSecure)
                );

                return Results.NoContent();
            }
        );

        app.MapPost(
                "/api/auth/logout-all",
                async (
                    HttpContext httpContext,
                    UserRepository userRepository,
                    AuthSettings authSettings,
                    CancellationToken ct
                ) =>
                {
                    UserDto user = httpContext.GetAuthenticatedUser()!;
                    await userRepository.DeleteAllSessionsForUserAsync(user.Id, ct);

                    httpContext.Response.Cookies.Delete(
                        AuthService.SessionCookieName,
                        AuthService.BuildExpiredCookieOptions(authSettings.CookieSecure)
                    );

                    return Results.NoContent();
                }
            )
            .RequireAuth();

        app.MapGet(
                "/api/auth/me",
                (HttpContext httpContext) => Results.Ok(httpContext.GetAuthenticatedUser()!)
            )
            .RequireAuth();

        app.MapPut(
                "/api/account/password",
                async (
                    ChangePasswordRequest request,
                    HttpContext httpContext,
                    UserRepository userRepository,
                    AuthService authService,
                    CancellationToken ct
                ) =>
                {
                    if (string.IsNullOrEmpty(request.CurrentPassword))
                    {
                        return Results.BadRequest(
                            new ErrorResponse("Current password is required.")
                        );
                    }

                    string? newPasswordError = AuthService.ValidatePassword(request.NewPassword);
                    if (newPasswordError is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(newPasswordError));
                    }

                    UserDto currentUser = httpContext.GetAuthenticatedUser()!;
                    UserRecord? userRecord = await userRepository.GetByIdAsync(currentUser.Id, ct);
                    if (userRecord is null)
                    {
                        return Results.Json(
                            new ErrorResponse("Authentication required."),
                            statusCode: StatusCodes.Status401Unauthorized
                        );
                    }

                    if (
                        authService.VerifyPassword(userRecord, request.CurrentPassword)
                        == PasswordVerificationResult.Failed
                    )
                    {
                        return Results.Json(
                            new ErrorResponse("Current password is incorrect."),
                            statusCode: StatusCodes.Status401Unauthorized
                        );
                    }

                    string newHash = authService.HashPassword(userRecord, request.NewPassword!);
                    await userRepository.UpdatePasswordHashAsync(userRecord.Id, newHash, ct);

                    // Revoke all other devices while keeping the current session signed in.
                    Guid? currentSessionId = httpContext.GetAuthenticatedSessionId();
                    if (currentSessionId is Guid keepSessionId)
                    {
                        await userRepository.DeleteOtherSessionsForUserAsync(
                            userRecord.Id,
                            keepSessionId,
                            ct
                        );
                    }

                    return Results.NoContent();
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/account/currency",
                async (
                    UpdateCurrencyRequest request,
                    HttpContext httpContext,
                    UserRepository userRepository,
                    CancellationToken ct
                ) =>
                {
                    (string currencyCode, string? error) = AuthService.ValidateCurrencyCode(
                        request.CurrencyCode
                    );
                    if (error is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(error));
                    }

                    UserDto currentUser = httpContext.GetAuthenticatedUser()!;
                    UserRecord? updated = await userRepository.UpdateCurrencyAsync(
                        currentUser.Id,
                        currencyCode,
                        ct
                    );
                    if (updated is null)
                    {
                        return Results.Json(
                            new ErrorResponse("Authentication required."),
                            statusCode: StatusCodes.Status401Unauthorized
                        );
                    }

                    return Results.Ok(updated.ToDto());
                }
            )
            .RequireAuth();
    }
}
