using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Maq3ad.Platform.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261223210041_AddStaffTemporaryPasswords : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "StaffTemporaryPasswords",
            schema: "platform",
            columns: table => new
            {
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StaffTemporaryPasswords", x => x.UserId);
                table.ForeignKey(
                    name: "FK_StaffTemporaryPasswords_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "StaffTemporaryPasswords",
            schema: "platform");
    }
}
