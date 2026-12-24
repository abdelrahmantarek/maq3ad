using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Maq3ad.Platform.Api.Data.Migrations;

/// <summary>
/// Every layout becomes a version of its own that never changes, with its categories. The versions that are in
/// use are filled in from the matches and stadiums; their documents are files, which <c>db migrate</c> adds next.
/// Undoing it loses the layouts that were made in the panel, and the matches on them cannot be shown any more.
/// </summary>
public partial class _20261224051137_AddStadiumLayoutVersions : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>(
            name: "Active",
            schema: "platform",
            table: "Stadiums",
            type: "boolean",
            nullable: false,
            defaultValue: true);

        migrationBuilder.AddColumn<int>(
            name: "Version",
            schema: "platform",
            table: "Stadiums",
            type: "integer",
            nullable: false,
            defaultValue: 1);

        migrationBuilder.CreateTable(
            name: "StadiumLayoutVersions",
            schema: "platform",
            columns: table => new
            {
                Key = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Version = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                SeatCount = table.Column<int>(type: "integer", nullable: false),
                SellableSeats = table.Column<int>(type: "integer", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                CreatedBy = table.Column<Guid>(type: "uuid", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StadiumLayoutVersions", x => new { x.Key, x.Version });
                table.ForeignKey(
                    name: "FK_StadiumLayoutVersions_Users_CreatedBy",
                    column: x => x.CreatedBy,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "StadiumLayoutCategories",
            schema: "platform",
            columns: table => new
            {
                Key = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Version = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                CategoryId = table.Column<int>(type: "integer", nullable: false),
                Color = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                NameAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StadiumLayoutCategories", x => new { x.Key, x.Version, x.CategoryId });
                table.ForeignKey(
                    name: "FK_StadiumLayoutCategories_StadiumLayoutVersions_Key_Version",
                    columns: x => new { x.Key, x.Version },
                    principalSchema: "platform",
                    principalTable: "StadiumLayoutVersions",
                    principalColumns: new[] { "Key", "Version" },
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "StadiumLayoutDocuments",
            schema: "platform",
            columns: table => new
            {
                Key = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Version = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                Document = table.Column<byte[]>(type: "bytea", nullable: false),
                Design = table.Column<string>(type: "jsonb", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StadiumLayoutDocuments", x => new { x.Key, x.Version });
                table.ForeignKey(
                    name: "FK_StadiumLayoutDocuments_StadiumLayoutVersions_Key_Version",
                    columns: x => new { x.Key, x.Version },
                    principalSchema: "platform",
                    principalTable: "StadiumLayoutVersions",
                    principalColumns: new[] { "Key", "Version" },
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Stadiums_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Stadiums",
            columns: new[] { "LayoutKey", "LayoutVersion" });

        migrationBuilder.CreateIndex(
            name: "IX_Matches_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Matches",
            columns: new[] { "LayoutKey", "LayoutVersion" });

        migrationBuilder.CreateIndex(
            name: "IX_StadiumLayoutVersions_CreatedBy",
            schema: "platform",
            table: "StadiumLayoutVersions",
            column: "CreatedBy");

        FillFromWhatIsInUse(migrationBuilder);

        migrationBuilder.AddForeignKey(
            name: "FK_Matches_StadiumLayoutVersions_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Matches",
            columns: new[] { "LayoutKey", "LayoutVersion" },
            principalSchema: "platform",
            principalTable: "StadiumLayoutVersions",
            principalColumns: new[] { "Key", "Version" },
            onDelete: ReferentialAction.Restrict);

        migrationBuilder.AddForeignKey(
            name: "FK_Stadiums_StadiumLayoutVersions_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Stadiums",
            columns: new[] { "LayoutKey", "LayoutVersion" },
            principalSchema: "platform",
            principalTable: "StadiumLayoutVersions",
            principalColumns: new[] { "Key", "Version" },
            onDelete: ReferentialAction.Restrict);

        // The seat numbers of claims and tickets only mean something in the version they were sold in.
        migrationBuilder.Sql(
            """
            CREATE TRIGGER stadium_layouts_fixed BEFORE UPDATE OR DELETE ON platform."StadiumLayoutVersions"
              FOR EACH ROW EXECUTE FUNCTION platform.refuse_change();
            CREATE TRIGGER stadium_layout_documents_fixed BEFORE UPDATE OR DELETE ON platform."StadiumLayoutDocuments"
              FOR EACH ROW EXECUTE FUNCTION platform.refuse_change();
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_Matches_StadiumLayoutVersions_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Matches");

        migrationBuilder.DropForeignKey(
            name: "FK_Stadiums_StadiumLayoutVersions_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Stadiums");

        migrationBuilder.DropTable(
            name: "StadiumLayoutCategories",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "StadiumLayoutDocuments",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "StadiumLayoutVersions",
            schema: "platform");

        migrationBuilder.DropIndex(
            name: "IX_Stadiums_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Stadiums");

        migrationBuilder.DropIndex(
            name: "IX_Matches_LayoutKey_LayoutVersion",
            schema: "platform",
            table: "Matches");

        migrationBuilder.DropColumn(
            name: "Active",
            schema: "platform",
            table: "Stadiums");

        migrationBuilder.DropColumn(
            name: "Version",
            schema: "platform",
            table: "Stadiums");
    }

    /// <summary>
    /// The matches of one stadium could be on different versions, but there was one list of categories for all of
    /// them. None of the layouts so far has closed seats, so all seats can be sold.
    /// </summary>
    private static void FillFromWhatIsInUse(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(
        """
        INSERT INTO platform."StadiumLayoutVersions" ("Key", "Version", "SeatCount", "SellableSeats", "CreatedAt")
        SELECT used."LayoutKey", used."LayoutVersion", max(used."SeatCount"), max(used."SeatCount"), min(used."Since")
        FROM (SELECT "LayoutKey", "LayoutVersion", "SeatCount", "CreatedAt" AS "Since" FROM platform."Matches"
              UNION ALL
              SELECT "LayoutKey", "LayoutVersion", "SeatCount", now() FROM platform."Stadiums") used
        GROUP BY used."LayoutKey", used."LayoutVersion";

        INSERT INTO platform."StadiumLayoutCategories" ("Key", "Version", "CategoryId", "NameAr", "NameEn", "Color")
        SELECT DISTINCT ON (used."LayoutKey", used."LayoutVersion", category."CategoryId")
               used."LayoutKey", used."LayoutVersion", category."CategoryId", category."NameAr", category."NameEn", category."Color"
        FROM (SELECT "Id" AS "StadiumId", "LayoutKey", "LayoutVersion" FROM platform."Stadiums"
              UNION
              SELECT "StadiumId", "LayoutKey", "LayoutVersion" FROM platform."Matches") used
        JOIN platform."SeatCategories" category ON category."StadiumId" = used."StadiumId"
        ORDER BY used."LayoutKey", used."LayoutVersion", category."CategoryId", used."StadiumId";
        """);
}
