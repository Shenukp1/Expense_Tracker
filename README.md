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

#### Option 1: Local Development with Nix

1. Enter the dev shell:

   ```bash
   nix develop
   ```

2. Run both the backend and frontend:
   ```bash
   ./runLocalDevelopment.sh
   ```
   - Backend API: `http://localhost:8080/api/budget`
   - Frontend: `http://localhost:5173`

#### Option 2: Production Deployment with Docker Compose

1. Build and run both backend and frontend containers:

   ```bash
   docker compose up --build -d
   ```

2. Access the applications:

   - Frontend (Nginx PWA): `http://localhost` (port 80)
   - Backend API: `http://localhost/api/budget` (proxied through Nginx)

3. Stop the services:

   ```bash
   docker compose down
   ```

#### Option 3: Remote Access with Tailscale

1. Build, run, and expose the app over HTTPS on your tailnet:

   ```bash
   ./runTailscale.sh
   ```

2. Open the printed `https://<machine>.<tailnet>.ts.net` URL on your phone (with Tailscale enabled) and use **Add to Home Screen** / **Install app** for PWA mode.

3. Stop the services and Tailscale Serve:

   ```bash
   ./runTailscale.sh --shutdown
   ```

## Help

- **Nix Flake untracked files**: Nix flakes ignore files not tracked by Git. If you create new files or modify configurations, ensure they are tracked:

```bash
git add <file>
```

- **Port conflicts**: Ensure ports `80` (HTTP) and `8080` are not in use by other services before running `docker-compose up`.

## Authors

- Shenuk Perera (shenukp1)

## Version History

[Semantic Version](https://semver.org/) is used to define how we increment the versions of this project.

- 0.0.1
  - Initial boilerplate release
  - C# .NET 8 Minimal API backend with CORS support
  - TypeScript React PWA with Vite and Workbox service worker
  - Nix flake development environment (`nix develop`)
  - Multi-stage Dockerfiles and Docker Compose orchestration

## License

This project is licensed under the MIT License - see the LICENSE.md file for details.

## Acknowledgments
