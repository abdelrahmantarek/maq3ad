using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Maq3ad.Platform.Api.Data.Migrations;

/// <summary>
/// The platform charges in Saudi riyals. Payments keep the currency they were made in, so the sample ones from
/// before would show the other currency next to a price in riyals. Only the currency code changes, never an
/// amount: no real money was ever taken. Running it again finds nothing left to change.
/// </summary>
public partial class _20261224014413_PaymentsInSaudiRiyals : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(
        """UPDATE platform."Payments" SET "Currency" = 'SAR' WHERE "Currency" = 'EGP';""");

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(
        """UPDATE platform."Payments" SET "Currency" = 'EGP' WHERE "Currency" = 'SAR';""");
}
