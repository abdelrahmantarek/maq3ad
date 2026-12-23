using Maq3ad.Platform.Api.Data;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>
/// The guarantee behind every booking, move and block: two rows of one pitch can never share a moment. The range is
/// half open, so a booking may start the instant the previous one ends.
/// </summary>
internal sealed class PitchesSchema : ISchemaExtras
{
    public IEnumerable<string> Statements =>
    [
        $"""
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '{PitchOccupancy.NoOverlap}'
                           AND conrelid = 'platform."PitchOccupancies"'::regclass) THEN
                ALTER TABLE platform."PitchOccupancies" ADD CONSTRAINT "{PitchOccupancy.NoOverlap}"
                    EXCLUDE USING gist ("PitchId" WITH =, tstzrange("StartsAt", "EndsAt", '[)') WITH &&);
            END IF;
        END $$;
        """,
    ];
}
