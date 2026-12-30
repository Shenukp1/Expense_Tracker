# Project Rules

All agents working in this repository must follow the rules below.

## Styling & Layout

- **No margins — use padding only**: Never use margins anywhere in this project. Use padding instead.
  - Do **not** use CSS `margin` or `margin-*` properties, inline `margin*` styles, or Tailwind margin utilities (`m-*`, `mx-*`, `my-*`, `mt-*`, `mr-*`, `mb-*`, `ml-*`, `ms-*`, `me-*`, `-m*`, or margin-based `space-x-*` / `space-y-*`).
  - Use CSS `padding` / `padding-*` properties or Tailwind padding utilities (`p-*`, `px-*`, `py-*`, `pt-*`, `pr-*`, `pb-*`, `pl-*`, `ps-*`, `pe-*`) for spacing.

## Changelog

- Every PR or feature change must update `CHANGELOG.md` following its rules and [Semantic Versioning 2.0.0](https://semver.org/).
- Add entries under `## [Unreleased]` during development (1 short plain-English bullet per change; only include used `Added`/`Changed`/`Fixed`/`Removed` groups), and move them into `## [X.Y.Z] - YYYY-MM-DD` on release.
