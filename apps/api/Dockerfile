# Build from the root of the repository, the stadium layouts live in packages/seatmap:
#   docker build -f apps/api/Dockerfile -t maq3ad-api .

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /repository

# Packages first: they change far less often than the code.
COPY apps/api/global.json apps/api/Directory.Build.props apps/api/
COPY apps/api/src/Maq3ad.Platform.Api/Maq3ad.Platform.Api.csproj apps/api/src/Maq3ad.Platform.Api/packages.lock.json \
    apps/api/src/Maq3ad.Platform.Api/
# Fails when a package differs from the lock file instead of quietly taking another one.
RUN dotnet restore apps/api/src/Maq3ad.Platform.Api/Maq3ad.Platform.Api.csproj --locked-mode

COPY packages/seatmap/layouts packages/seatmap/layouts
COPY apps/api/src apps/api/src
RUN dotnet publish apps/api/src/Maq3ad.Platform.Api/Maq3ad.Platform.Api.csproj \
    --configuration Release --no-restore --output /published

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app
COPY --from=build /published .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Maq3ad.Platform.Api.dll"]
