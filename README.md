# Budget Tracker

A homelab budget tracking Progressive Web App (PWA) with a C# Minimal API backend.

## Description

Budget Tracker is a microservices-based application designed to help you organize expense types (such as recurrent monthly payments, savings goals, and fixed obligations) across customizable time horizons. By planning fixed and recurring expenses, you can accurately determine and track how much money is freely spendable each month.

## Getting Started

### Dependencies

- **Operating System**: Linux, macOS, or Windows (via WSL2)
- **Local Development(Optional)**: [Nix](https://nixos.org/) with Flakes enabled (provides .NET 8 SDK, Node.js 22, and TypeScript language server)
- **Deployment(Required)**: [Docker](https://docs.docker.com/get-docker/)
- **Remote Access(Optional)**: [Tailscale](https://tailscale.com/) (for accessing the PWA outside your local Wi-Fi)

### Installing

Clone the repository to your local machine:

```bash
git clone https://github.com/shenuk/bugdet_tracker.git
cd bugdet_tracker
```

### Executing program

It important to mention that the first two options are simply for development and local hosting. Thus, if you
simply want to run the program, look at **option 3**.

#### Option 1: Local Development with Nix

1. Enter the dev shell:

   ```bash
   nix develop
   ```

2. Run both the backend and frontend:
   ```bash
   ./runLocalDevelopment.sh
   ```
   - Backend API health: `http://localhost:8080/api/health`
   - Frontend: `http://localhost:5173`

#### Option 2: Production Deployment with Docker Compose

1. Create `.env` from the template and set strong values for `POSTGRES_PASSWORD` and `INVITE_CODE`:

   ```bash
   cp .env.example .env
   ```

2. Build and run PostgreSQL, backend, and frontend containers:

   ```bash
   docker compose up --build -d
   ```

3. Access the applications:

   - Frontend (Nginx PWA): `http://localhost` (port 80)
   - Backend API health: `http://localhost/api/health` (proxied through Nginx)

4. Stop the services:

   ```bash
   docker compose down
   ```

#### Option 3: Remote Access with Tailscale

Run the app behind an isolated Tailscale sidecar container so your host machine does not run `tailscale serve` or publish port `80`:

1. Create `.env` from the template and fill in your settings:

   ```bash
   cp .env.example .env
   ```

   - Set strong values for `POSTGRES_PASSWORD` and `INVITE_CODE`.
   - Keep `COOKIE_SECURE=true` for HTTPS.
   - Set `TS_AUTHKEY` to an **untagged, non-ephemeral** auth key from **Tailscale Admin Console -> Settings -> Keys**.
   - Optionally set `TS_HOSTNAME` (defaults to `budget-tracker`).

2. In **Tailscale Admin Console -> DNS**, enable **MagicDNS** and **HTTPS Certificates**.

3. Build and start the database, backend, frontend, and Tailscale sidecar:

   ```bash
   ./runTailscale.sh
   ```

4. Open the printed `https://<TS_HOSTNAME>.<tailnet>.ts.net` URL on your phone (with Tailscale enabled) and use **Add to Home Screen** / **Install app** for PWA mode.

5. To share access externally, share **only** the `budget-tracker` container node (never your host) and update **Tailscale Admin Console -> Access Controls** (Tailscale is deny-by-default):

   ```json
   "grants": [
     { "src": ["autogroup:member"], "dst": ["*"], "ip": ["*"] },
     { "src": ["autogroup:shared"], "dst": ["*"], "ip": ["tcp:443"] }
   ]
   ```

   - `autogroup:member`: keeps full access for your own devices (replacing the default `"src": ["*"]`).
   - `autogroup:shared` + `tcp:443`: allows shared users only HTTPS on machines you explicitly clicked **Share…** on (unshared machines stay invisible).
   - Pin `"dst"` to `budget-tracker`'s `100.xx.xx.xx` IP (from **Machines**) only if you start sharing more machines. This way, only `budget-tracker` allows shared users to access just the website.

6. Stop the services (preserves `pgdata` and `ts-state` volumes):

   ```bash
   ./runTailscale.sh --shutdown
   ```

### Testing

Run both the frontend and backend test suites in reproducible Docker containers (no host bind mounts):

```bash
./runTest.sh
```

## Help

- **Nix Flake untracked files**: Nix flakes ignore files not tracked by Git. If you create new files or modify configurations, ensure they are tracked:

   ```bash
   $ git add <file>
   ```

- **Local dev URL**: When using `./runLocalDevelopment.sh`, PostgreSQL runs in `.pgdata/`, `INVITE_CODE` defaults to `dev-invite`, and the backend health check is at `http://localhost:8080/api/health`.

- **Changing Postgres credentials later**: `POSTGRES_DB` and `POSTGRES_USER` are optional to change (defaults work fine), and Postgres only reads `.env` on the first run when `pgdata` is empty. Editing `POSTGRES_PASSWORD` in `.env` later will not delete your data, but the backend will fail to connect until Postgres matches:
  - **Keep your data**: update the password inside Postgres, update `.env`, then restart `backend`:

    ```bash
    $ docker compose exec postgres psql -U budget -d budget_tracker -c "ALTER USER budget WITH PASSWORD '<new-password>';"
    $ docker compose up -d backend
    ```

  - **Wipe & start fresh**: run `docker compose down -v` (deletes all saved DB data), update `.env`, then run `docker compose up -d`.

- **Reset a user password**: Run the admin command against the backend container (revokes all active sessions for that user):

   ```bash
   $ docker compose exec backend dotnet backend.dll reset-password <username> <new-password>
   ```

- **Port conflicts**: Option 2 (`docker compose up`) uses host port `80` (HTTP), and local dev uses port `8080` for the backend API. Option 3 (`./runTailscale.sh`) publishes no host ports.

## Documentation

- [Architecture & ERD](docs/ARCHITECTURE.md)
- [Changelog](CHANGELOG.md)

## Authors

- Shenuk Perera (shenukp1)

## Version History

See [CHANGELOG.md](CHANGELOG.md) (versioned with [Semantic Versioning 2.0.0](https://semver.org/)).

## License

This project is licensed under the MIT License - see the LICENSE.md file for details.

## Acknowledgments
