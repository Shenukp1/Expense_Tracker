# Budget Tracker (C# & TypeScript PWA Microservices)

A full-stack budget tracker built with a C# .NET 8 Minimal Web API backend and a TypeScript React Progressive Web App (PWA) frontend, managed locally via Nix and containerized with Docker.

## Project Structure

```
├── .gitignore
├── flake.nix             # Nix flake root configuration
├── nix/
│   └── cs-ts-env.nix     # Nix dev shell with .NET 8, Node 20, TS language server
├── backend/
│   ├── backend.csproj    # C# .NET 8 Minimal API project
│   ├── Program.cs        # API endpoints with CORS configuration
│   └── Dockerfile        # Multi-stage .NET build & ASP.NET runtime
├── frontend/
│   ├── index.html        # PWA entrypoint
│   ├── package.json      # React, Vite, VitePWA dependencies
│   ├── tsconfig.json     # Strict TypeScript configuration
│   ├── vite.config.ts    # Vite PWA and dev server configuration
│   ├── src/
│   │   ├── App.tsx       # React budget list fetching from /api/budget
│   │   ├── main.tsx      # React root rendering
│   │   └── index.css     # Responsive glassmorphism styling
│   ├── public/
│   │   ├── icon-192x192.png # PWA manifest icon
│   │   └── icon-512x512.png # PWA manifest icon
│   └── Dockerfile        # Multi-stage Node build & Nginx runtime
└── docker-compose.yml    # Root Docker Compose orchestration
```

---

## Local Development with Nix

Ensure you have [Nix](https://nixos.org/) installed with Flakes enabled:

```bash
# Enter the isolated C# and TypeScript development shell
nix develop
```

Inside the shell, you will have `.NET 8 SDK`, `Node.js 20`, and `TypeScript language server`.

### Run Backend Locally
```bash
cd backend
dotnet run
```
The C# API will start listening on `http://localhost:8080/api/budget`.

### Run Frontend Locally
```bash
cd frontend
npm install
npm run dev
```
The React PWA will start on `http://localhost:5173`.

---

## Production Deployment with Docker Compose

To build and run both services as containers in the background:

```bash
docker-compose up --build -d
```

- **Frontend (Nginx PWA)**: Accessible at `http://localhost` (port 80).
- **Backend (C# Minimal API)**: Accessible at `http://localhost:8080`.

To stop containers:
```bash
docker-compose down
```
