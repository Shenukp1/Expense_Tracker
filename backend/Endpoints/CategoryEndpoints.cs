// The purpose of this file is to map authenticated CRUD endpoints for user categories.

using backend.Middleware;
using backend.Models;
using backend.Repositories;
using backend.Services;
using Npgsql;

namespace backend.Endpoints;

public static class CategoryEndpoints
{
    public static void MapCategoryEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet(
                "/api/categories",
                async (
                    HttpContext httpContext,
                    CategoryRepository categoryRepository,
                    CancellationToken ct
                ) =>
                {
                    UserDto user = httpContext.GetAuthenticatedUser()!;
                    IReadOnlyList<CategoryDto> categories = await categoryRepository.ListAsync(
                        user.Id,
                        ct
                    );
                    return Results.Ok(categories);
                }
            )
            .RequireAuth();

        app.MapPost(
                "/api/categories",
                async (
                    CategoryRequest request,
                    HttpContext httpContext,
                    CategoryRepository categoryRepository,
                    CancellationToken ct
                ) =>
                {
                    (string name, string? error) = AuthService.ValidateCategoryName(request.Name);
                    if (error is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(error));
                    }

                    UserDto user = httpContext.GetAuthenticatedUser()!;
                    try
                    {
                        CategoryDto created = await categoryRepository.CreateAsync(
                            user.Id,
                            name,
                            ct
                        );
                        return Results.Created($"/api/categories/{created.Id}", created);
                    }
                    // Surface case-insensitive unique index violations as HTTP 409.
                    catch (PostgresException ex)
                        when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
                    {
                        return Results.Conflict(new ErrorResponse("Category already exists."));
                    }
                }
            )
            .RequireAuth();

        app.MapPut(
                "/api/categories/{id:guid}",
                async (
                    Guid id,
                    CategoryRequest request,
                    HttpContext httpContext,
                    CategoryRepository categoryRepository,
                    CancellationToken ct
                ) =>
                {
                    (string name, string? error) = AuthService.ValidateCategoryName(request.Name);
                    if (error is not null)
                    {
                        return Results.BadRequest(new ErrorResponse(error));
                    }

                    UserDto user = httpContext.GetAuthenticatedUser()!;
                    try
                    {
                        CategoryDto? updated = await categoryRepository.UpdateAsync(
                            user.Id,
                            id,
                            name,
                            ct
                        );
                        return updated is null
                            ? Results.NotFound(new ErrorResponse("Category not found."))
                            : Results.Ok(updated);
                    }
                    catch (PostgresException ex)
                        when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
                    {
                        return Results.Conflict(new ErrorResponse("Category already exists."));
                    }
                }
            )
            .RequireAuth();

        app.MapDelete(
                "/api/categories/{id:guid}",
                async (
                    Guid id,
                    HttpContext httpContext,
                    CategoryRepository categoryRepository,
                    CancellationToken ct
                ) =>
                {
                    UserDto user = httpContext.GetAuthenticatedUser()!;
                    bool deleted = await categoryRepository.DeleteAsync(user.Id, id, ct);
                    return deleted
                        ? Results.NoContent()
                        : Results.NotFound(new ErrorResponse("Category not found."));
                }
            )
            .RequireAuth();
    }
}
