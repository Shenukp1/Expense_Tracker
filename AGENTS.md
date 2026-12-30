# Project Rules

All agents working in this repository must follow the rules below.

## Styling & Layout

- **No margins — use padding only**: Never use margins anywhere in this project. Use padding instead.
  - Do **not** use CSS `margin` or `margin-*` properties, inline `margin*` styles, or Tailwind margin utilities (`m-*`, `mx-*`, `my-*`, `mt-*`, `mr-*`, `mb-*`, `ml-*`, `ms-*`, `me-*`, `-m*`, or margin-based `space-x-*` / `space-y-*`).
  - Use CSS `padding` / `padding-*` properties or Tailwind padding utilities (`p-*`, `px-*`, `py-*`, `pt-*`, `pr-*`, `pb-*`, `pl-*`, `ps-*`, `pe-*`) for spacing.

## Changelog

- Every PR or feature change must update `CHANGELOG.md` following its rules and [Semantic Versioning 2.0.0](https://semver.org/).
- Add entries under `## [Unreleased]` during development (1 short plain-English bullet per change; only include used `Added`/`Changed`/`Fixed`/`Removed` groups), and move them into `## [X.Y.Z] - YYYY-MM-DD` on release.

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
