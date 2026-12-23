using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Harness;

internal static class DatabaseSearch
{
    public static async Task<IReadOnlyList<string>> FindAsync(PlatformDbContext db, string text)
    {
        var columns = await db.Database.SqlQuery<Column>(
            $"""
            SELECT c.table_name AS "Table", c.column_name AS "Name"
            FROM information_schema.columns c
            JOIN information_schema.tables t USING (table_schema, table_name)
            WHERE c.table_schema = {PlatformDbContext.Schema} AND t.table_type = 'BASE TABLE'
              AND (c.data_type IN ('text', 'character varying', 'character', 'json', 'jsonb', 'ARRAY'))
            """).ToListAsync();
        var pattern = $"%{text.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
        var found = new List<string>();
        foreach (var column in columns)
        {
            var sql = $"SELECT count(*)::int AS \"Value\" FROM platform.\"{column.Table}\" WHERE \"{column.Name}\"::text ILIKE {{0}}";
            if (await db.Database.SqlQueryRaw<int>(sql, pattern).SingleAsync() > 0)
            {
                found.Add($"{column.Table}.{column.Name}");
            }
        }

        return found;
    }

    private sealed record Column(string Table, string Name);
}
