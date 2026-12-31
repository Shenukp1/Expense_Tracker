# Project Rules

All agents working in this repository must follow the rules below.

## Updating This File

- Keep entries short, plain-English, and easy to understand. Add brief examples only when they clarify a rule.
- Keep sections ordered in a logical flow (maintaining rules → backend → frontend → comments → changelog).

## C# Types & Style

Follow Google's C# Style Guide where it improves clarity without fighting repo tooling (CSharpier handles indentation and braces).

- **Use explicit types by default** for primitives (`string`, `bool`, `int`, `byte[]`) and non-obvious return values (`HttpClient`, `HttpResponseMessage`, `UserRecord?`, `List<string>`, `out` variables, tuple deconstructions).
- **Use `var` only when the exact type is visible on the right-hand side** (`new`, factory calls, or generic calls like `ReadFromJsonAsync<T>()`).
  ```csharp
  // Good
  HttpClient client = fixture.CreateCookieClient();
  string rawToken = sidHeader.Split(';', 2)[0]["sid=".Length..];
  var user = await response.Content.ReadFromJsonAsync<UserDto>();
  var cmd = new NpgsqlCommand("SELECT 1", conn);

  // Avoid
  var client = fixture.CreateCookieClient();
  var rawToken = sidHeader.Split(';', 2)[0]["sid=".Length..];
  ```
- **Use typed DTOs** (`RegisterRequest`, `HealthResponse`, etc.) instead of anonymous objects in endpoints and tests.
- **Follow strict Google naming/container rules**:
  - Prefer `IReadOnlyList<T>` over public arrays (e.g., `public static readonly IReadOnlyList<string> DefaultCategories`).
  - Use `_camelCase` for private fields, including `private const` and `readonly` fields (e.g., `private const string _userItemKey = "...";`).

## Styling & Layout

- **No margins — use padding only**: Never use margins anywhere in this project. Use padding instead.
  - Do **not** use CSS `margin` or `margin-*` properties, inline `margin*` styles, or Tailwind margin utilities (`m-*`, `mx-*`, `my-*`, `mt-*`, `mr-*`, `mb-*`, `ml-*`, `ms-*`, `me-*`, `-m*`, or margin-based `space-x-*` / `space-y-*`).
  - Use CSS `padding` / `padding-*` properties or Tailwind padding utilities (`p-*`, `px-*`, `py-*`, `pt-*`, `pr-*`, `pb-*`, `pl-*`, `ps-*`, `pe-*`) for spacing.
- **Use Impeccable for UI changes**: Follow `docs/DESIGN.md` and `docs/PRODUCT.md` (via `.agent/skills/impeccable`) when building or editing UI, and verify with `nix develop --command impeccable detect frontend/src` (plus `impeccable detect http://localhost:5173/<route>` when the dev server is running).

## Code Comments

- **Match the repo's direct, plain-English comment style**: Keep comments short, practical, and easy to read. Avoid verbose JSDoc or XML-doc boilerplate.
- **File purpose header**: Start scripts, Dockerfiles, configs, migrations, and source/test files with a concise 1–2 line header explaining what the file is for:
  - Example: `// The purpose of this file is to calculate signed monthly rollover across budget trackers.`
  - Example: `# The purpose of this script is to run frontend and backend tests inside Docker.`
- **Non-obvious decisions (`IMPORTANT_NOTE`)**: When code has a subtle gotcha, invariant, or workaround that someone might accidentally break, explain *why* using:
  - `<comment-prefix> IMPORTANT_NOTE(shenukp1) <Mon DD, YYYY>:` followed by 1–3 concise lines explaining the reason.
  - Example:
    ```ts
    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Postgres stores months as 1-12, while the frontend helpers expect 0-11.
    // Convert at the API boundary so existing range helpers stay consistent.
    ```
- **Preserve existing `IMPORTANT_NOTE` comments**: Never delete existing `IMPORTANT_NOTE` comments when modifying a file unless the code they explain is removed—update them in place when flags or behavior change.
- **Follow-ups (`TODO`)**: Use `TODO(<author|category>) <Mon DD, YYYY>: <short note>` (or `TODO(security): <short note>`).
- **Inline comments**: Use short single-line comments to explain tricky steps, formulas, or edge cases—not obvious code.

## Changelog

- Every PR or feature change must update `CHANGELOG.md` following its rules and [Semantic Versioning 2.0.0](https://semver.org/).
- Add entries under `## [Unreleased]` during development (1 short plain-English bullet per change; only include used `Added`/`Changed`/`Fixed`/`Removed` groups), and move them into `## [X.Y.Z] - YYYY-MM-DD` on release.
