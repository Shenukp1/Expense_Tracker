# Changelog

All notable changes to this project are documented here.
Versioning follows [Semantic Versioning 2.0.0](https://semver.org/).

## Versioning & Changelog Rules

- **MAJOR** (`1.0.0 -> 2.0.0`): breaking API, schema, or behavior change (e.g., removing an endpoint or changing response shapes).
- **MINOR** (`0.1.0 -> 0.2.0`): backwards-compatible new feature (e.g., adding authentication or recurring bills).
- **PATCH** (`0.2.0 -> 0.2.1`): backwards-compatible bug fix or docs/chore update (e.g., fixing rollover rounding).

Rules for entries:
- Write 1 short, plain-English bullet per change.
- Group under `Added`, `Changed`, `Fixed`, or `Removed` — omit unused groups.
- Log work under `## [Unreleased]`; move entries to `## [X.Y.Z] - YYYY-MM-DD` on release.

## [Unreleased]

## [0.1.0] - 2026-12-30

### Added
- `docs/ARCHITECTURE.md` with stack overview, 11-table Mermaid ERD, domain invariants, and Phase 1–5 API map.
- `CHANGELOG.md` using Semantic Versioning 2.0.0 and concise changelog rules.
- `AGENTS.md` changelog requirement for PRs and feature changes.

### Changed
- `README.md` links to `CHANGELOG.md` and `docs/ARCHITECTURE.md` instead of duplicating version bullets.

## [0.0.1]

### Added
- Initial boilerplate with C# .NET 8 Minimal API backend and CORS support.
- React 18 TypeScript PWA with Vite, Tailwind CSS, and Workbox service worker.
- Nix flake development shell (`nix develop`) and local/Tailscale scripts.
- Multi-stage Dockerfiles and Docker Compose orchestration.
