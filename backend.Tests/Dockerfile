# The purpose of this Dockerfile is to build and run the backend xUnit + PostgreSQL
# integration tests inside a reproducible container.

# IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
# Multi-layer restore-then-build with no host bind mounts or mutable cache
# keeps test results reproducible across local machines and CI.
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY backend/backend.csproj backend/
COPY backend.Tests/backend.Tests.csproj backend.Tests/
RUN dotnet restore backend.Tests/backend.Tests.csproj

COPY backend/ backend/
COPY backend.Tests/ backend.Tests/
RUN dotnet build backend.Tests/backend.Tests.csproj -c Release --no-restore

ENTRYPOINT ["dotnet", "test", "backend.Tests/backend.Tests.csproj", "-c", "Release", "--no-build", "--verbosity", "normal"]
