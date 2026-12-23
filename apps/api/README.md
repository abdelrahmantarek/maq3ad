# Maq3ad API

.NET 11, ASP.NET Core, EF Core, PostgreSQL. One project with a folder per domain; see
`docs/architecture.md` at the repository root and `docs/api-contract.md` for the endpoints.

```bash
dotnet build -warnaserror
dotnet test
dotnet run --project src/Maq3ad.Platform.Api      # http://127.0.0.1:5320
```
