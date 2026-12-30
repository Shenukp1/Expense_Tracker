// The purpose of this file is to authenticate requests from the session cookie and slide active session expiry.

using backend.Models;
using backend.Repositories;
using backend.Services;

namespace backend.Middleware;

public sealed class SessionAuthMiddleware(RequestDelegate next)
{
    private const string UserItemKey = "AuthenticatedUser";
    private const string SessionIdItemKey = "AuthenticatedSessionId";
    private const string TokenHashItemKey = "AuthenticatedTokenHash";

    public async Task InvokeAsync(
        HttpContext context,
        UserRepository userRepository,
        AuthSettings authSettings
    )
    {
        if (
            context.Request.Cookies.TryGetValue(AuthService.SessionCookieName, out var rawToken)
            && !string.IsNullOrWhiteSpace(rawToken)
        )
        {
            // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
            // Hash the raw cookie token before querying Postgres because only SHA-256
            // digests are persisted in `sessions.token_hash`.
            var tokenHash = AuthService.HashToken(rawToken);
            var session = await userRepository.GetActiveSessionUserAsync(
                tokenHash,
                context.RequestAborted
            );

            if (session is not null)
            {
                context.Items[UserItemKey] = session.ToUserDto();
                context.Items[SessionIdItemKey] = session.SessionId;
                context.Items[TokenHashItemKey] = tokenHash;

                var isLogoutPath =
                    context.Request.Path.Equals(
                        "/api/auth/logout",
                        StringComparison.OrdinalIgnoreCase
                    )
                    || context.Request.Path.Equals(
                        "/api/auth/logout-all",
                        StringComparison.OrdinalIgnoreCase
                    );

                // Skip sliding renewal on logout so revoked cookies aren't re-issued in the response.
                if (!isLogoutPath)
                {
                    var newExpiry = DateTimeOffset.UtcNow.Add(AuthService.SessionDuration);
                    await userRepository.TouchSessionAsync(
                        session.SessionId,
                        newExpiry,
                        context.RequestAborted
                    );
                    context.Response.Cookies.Append(
                        AuthService.SessionCookieName,
                        rawToken,
                        AuthService.BuildSessionCookieOptions(authSettings.CookieSecure, newExpiry)
                    );
                }
            }
        }

        await next(context);
    }

    public static UserDto? GetUser(HttpContext context) =>
        context.Items.TryGetValue(UserItemKey, out var value) ? value as UserDto : null;

    public static Guid? GetSessionId(HttpContext context) =>
        context.Items.TryGetValue(SessionIdItemKey, out var value) && value is Guid id ? id : null;

    public static string? GetTokenHash(HttpContext context) =>
        context.Items.TryGetValue(TokenHashItemKey, out var value) ? value as string : null;
}

public static class SessionAuthExtensions
{
    public static UserDto? GetAuthenticatedUser(this HttpContext context) =>
        SessionAuthMiddleware.GetUser(context);

    public static Guid? GetAuthenticatedSessionId(this HttpContext context) =>
        SessionAuthMiddleware.GetSessionId(context);

    public static string? GetAuthenticatedTokenHash(this HttpContext context) =>
        SessionAuthMiddleware.GetTokenHash(context);

    public static RouteHandlerBuilder RequireAuth(this RouteHandlerBuilder builder) =>
        builder.AddEndpointFilter(
            async (invocationContext, next) =>
            {
                if (invocationContext.HttpContext.GetAuthenticatedUser() is null)
                {
                    return Results.Json(
                        new ErrorResponse("Authentication required."),
                        statusCode: StatusCodes.Status401Unauthorized
                    );
                }

                return await next(invocationContext);
            }
        );
}
