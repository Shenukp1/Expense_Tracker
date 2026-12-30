# Build and run the backend xUnit + PostgreSQL integration tests in a reproducible container
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY backend/backend.csproj backend/
COPY backend.Tests/backend.Tests.csproj backend.Tests/
RUN dotnet restore backend.Tests/backend.Tests.csproj

COPY backend/ backend/
COPY backend.Tests/ backend.Tests/
RUN dotnet build backend.Tests/backend.Tests.csproj -c Release --no-restore

ENTRYPOINT ["dotnet", "test", "backend.Tests/backend.Tests.csproj", "-c", "Release", "--no-build", "--verbosity", "normal"]
