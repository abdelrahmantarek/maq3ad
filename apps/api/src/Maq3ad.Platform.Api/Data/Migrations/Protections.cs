using Microsoft.EntityFrameworkCore.Migrations;

namespace Maq3ad.Platform.Api.Data.Migrations;

/// <summary>
/// The rules of the first migration that the model cannot express. They are part of the migration so
/// that no way of applying it can leave them out. Like every applied migration this text is frozen: a
/// change is a new migration with its own <c>migrationBuilder.Sql(…)</c>.
/// </summary>
internal static class Protections
{
    public static void Create(MigrationBuilder migration)
    {
        // Two rows of one pitch never share a moment. The range is half open: a booking may start the
        // instant the previous one ends.
        migration.Sql(
            """
            ALTER TABLE platform."PitchOccupancies" ADD CONSTRAINT "EX_PitchOccupancies_NoOverlap"
              EXCLUDE USING gist ("PitchId" WITH =, tstzrange("StartsAt", "EndsAt", '[)') WITH &&);
            """);

        // The history of consents is never rewritten.
        migration.Sql(
            """
            CREATE FUNCTION platform.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              RAISE EXCEPTION '% rows are never changed', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
            END $$;
            CREATE TRIGGER consents_append_only BEFORE UPDATE OR DELETE ON platform."ConsentRecords"
              FOR EACH ROW EXECUTE FUNCTION platform.refuse_change();
            """);

        // Audit entries cannot be edited; only the retention job may delete old ones.
        migration.Sql(
            """
            CREATE FUNCTION platform.refuse_edit() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              RAISE EXCEPTION '% rows are never edited', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
            END $$;
            CREATE TRIGGER audit_no_edit BEFORE UPDATE ON platform."AuditEntries"
              FOR EACH ROW EXECUTE FUNCTION platform.refuse_edit();
            """);
    }

    /// <summary>Runs after the tables are gone, which took the constraint and the triggers with them.</summary>
    public static void Drop(MigrationBuilder migration) =>
        migration.Sql("DROP FUNCTION platform.refuse_change(); DROP FUNCTION platform.refuse_edit();");
}
