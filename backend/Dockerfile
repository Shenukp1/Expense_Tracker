# Stage 1: Build Environment
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

# Copy the entire Clean Architecture solution structure
COPY . .

# Restore dependencies explicitly targeting the Web API project
RUN dotnet restore "src/Web/Web.csproj"

# Publish the compiled API binaries
RUN dotnet publish "src/Web/Web.csproj" -c Release -o /app/publish

# Stage 2: Runtime Environment
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
EXPOSE 8080

# Copy only the compiled binaries into the minimal runtime image
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Web.dll"]