using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Maq3ad.Platform.Api.Data.Migrations;

/// <summary>
/// The places move to Riyadh, Jeddah and Dammam, and with them the clock: every time zone becomes <c>Asia/Riyadh</c>.
/// <list type="bullet">
/// <item>What happens at a place keeps its local time. A match at 8 pm stays at 8 pm, so in winter, when the two
/// zones differ, its moment moves by an hour and in summer it does not. Moments that are not tied to a place, like
/// when something was ordered or paid, stay as they are.</item>
/// <item>The sample rows get their cities as long as nobody changed them in the panel. Two stadiums of other shapes
/// join them, and the coming sample matches nobody has a ticket or a basket for are played there. A match with
/// orders keeps its stadium and its layout.</item>
/// <item>Names that demo mode stored in place of real ones no longer say so.</item>
/// </list>
/// It does all of that or, when a rule of the database or a lock is in the way, nothing. Running it again finds
/// nothing left to change. Undoing it brings back the clock; the cities, stadiums and names stay valid without it.
/// </summary>
public partial class _20261224071309_SaudiCities : Migration
{
    private const string Before = "Africa/Cairo";
    private const string After = "Asia/Riyadh";

    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        Hurry(migrationBuilder);

        // The version that is still running while this is applied does not know the columns, and areas that were made
        // in the panel need a city as well; staff can correct it there.
        migrationBuilder.AddColumn<string>(
            name: "CityAr",
            schema: "platform",
            table: "Areas",
            type: "character varying(80)",
            maxLength: 80,
            nullable: false,
            defaultValue: "الرياض");

        migrationBuilder.AddColumn<string>(
            name: "CityEn",
            schema: "platform",
            table: "Areas",
            type: "character varying(80)",
            maxLength: 80,
            nullable: false,
            defaultValue: "Riyadh");

        MoveClock(migrationBuilder, Before, After);
        NameCities(migrationBuilder);
        AddStadiums(migrationBuilder);
        RenameGuests(migrationBuilder);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        Hurry(migrationBuilder);
        MoveClock(migrationBuilder, After, Before);

        migrationBuilder.DropColumn(
            name: "CityAr",
            schema: "platform",
            table: "Areas");

        migrationBuilder.DropColumn(
            name: "CityEn",
            schema: "platform",
            table: "Areas");
    }

    /// <summary>The site keeps running meanwhile: better give up than keep its bookings waiting behind a lock.</summary>
    private static void Hurry(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("SET LOCAL lock_timeout = '30s';");

    /// <summary>
    /// Bookings that follow one another would collide while they move one by one, so the rule against overlaps is
    /// away until all of them have moved; adding it again checks every row. The hour that Cairo has twice, on the
    /// last Friday of October, is the one case where two bookings could end up on the same time: then nothing changes.
    /// </summary>
    private static void MoveClock(MigrationBuilder migrationBuilder, string from, string to)
    {
        string Moved(string column) => $"""
            "{column}" = (moving."{column}" AT TIME ZONE '{from}') AT TIME ZONE '{to}'
            """;

        migrationBuilder.Sql(
            $"""
            LOCK TABLE platform."Stadiums", platform."Facilities", platform."Matches", platform."TicketOrders", platform."SeatHolds",
              platform."SeatClaims", platform."PitchBookings", platform."PitchBookingLines", platform."PitchBlocks"
              IN SHARE ROW EXCLUSIVE MODE;
            ALTER TABLE platform."PitchOccupancies" DROP CONSTRAINT "EX_PitchOccupancies_NoOverlap";

            UPDATE platform."TicketOrders" moving SET {Moved("NoticePreviousStartsAt")}
            FROM platform."Matches" match JOIN platform."Stadiums" stadium ON stadium."Id" = match."StadiumId"
            WHERE match."Id" = moving."MatchId" AND stadium."TimeZone" = '{from}' AND moving."NoticePreviousStartsAt" IS NOT NULL;

            UPDATE platform."Matches" moving SET {Moved("KickoffAt")}, {Moved("SalesOpenAt")}, {Moved("SalesCloseAt")}
            FROM platform."Stadiums" stadium
            WHERE stadium."Id" = moving."StadiumId" AND stadium."TimeZone" = '{from}';

            UPDATE platform."PitchBookingLines" moving SET {Moved("StartsAt")}
            FROM platform."PitchBookings" booking
            JOIN platform."Pitches" pitch ON pitch."Id" = booking."PitchId"
            JOIN platform."Facilities" facility ON facility."Id" = pitch."FacilityId"
            WHERE booking."Id" = moving."BookingId" AND facility."TimeZone" = '{from}';

            UPDATE platform."PitchBookings" moving SET {Moved("StartsAt")}, {Moved("EndsAt")}, {Moved("NoticePreviousStartsAt")}
            FROM platform."Pitches" pitch JOIN platform."Facilities" facility ON facility."Id" = pitch."FacilityId"
            WHERE pitch."Id" = moving."PitchId" AND facility."TimeZone" = '{from}';

            UPDATE platform."PitchBlocks" moving SET {Moved("StartsAt")}, {Moved("EndsAt")}
            FROM platform."Pitches" pitch JOIN platform."Facilities" facility ON facility."Id" = pitch."FacilityId"
            WHERE pitch."Id" = moving."PitchId" AND facility."TimeZone" = '{from}';

            UPDATE platform."PitchOccupancies" moving SET {Moved("StartsAt")}, {Moved("EndsAt")}
            FROM platform."Pitches" pitch JOIN platform."Facilities" facility ON facility."Id" = pitch."FacilityId"
            WHERE pitch."Id" = moving."PitchId" AND facility."TimeZone" = '{from}';

            UPDATE platform."Stadiums" SET "TimeZone" = '{to}' WHERE "TimeZone" = '{from}';
            UPDATE platform."Facilities" SET "TimeZone" = '{to}' WHERE "TimeZone" = '{from}';

            ALTER TABLE platform."PitchOccupancies" ADD CONSTRAINT "EX_PitchOccupancies_NoOverlap"
              EXCLUDE USING gist ("PitchId" WITH =, tstzrange("StartsAt", "EndsAt", '[)') WITH &&);
            """);
    }

    /// <summary>The sample areas and facilities have fixed ids. An address somebody rewrote is not touched.</summary>
    private static void NameCities(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(
        """
        UPDATE platform."Areas" area SET "CityAr" = seeded."CityAr", "CityEn" = seeded."CityEn"
        FROM (VALUES
          ('b48029a3-4087-6e29-a515-a5e9203b6f23'::uuid, 'الرياض', 'Riyadh'),
          ('c082f22d-c0e6-db0d-9d84-83219a1879aa'::uuid, 'الرياض', 'Riyadh'),
          ('8d401a7a-9f97-8cbf-3881-22024a590ae2'::uuid, 'جدة', 'Jeddah'),
          ('c0e31c20-df0c-4d4b-1f23-ed2e972a7d7f'::uuid, 'الدمام', 'Dammam'),
          ('6f53502c-0a78-ce64-b150-0a2402e1bf25'::uuid, 'الدمام', 'Dammam')) seeded ("Id", "CityAr", "CityEn")
        WHERE area."Id" = seeded."Id";

        UPDATE platform."Facilities" facility
        SET "AddressAr" = seeded."AreaAr" || '، ' || area."CityAr", "AddressEn" = seeded."AreaEn" || ', ' || area."CityEn"
        FROM (VALUES
          ('844adfdc-4c23-42f1-4ac2-304d51e10e2d'::uuid, 'حي النخيل', 'Nakheel District'),
          ('40427cfd-1acc-516a-bbef-a341e33ea7d0'::uuid, 'وسط المدينة', 'City Centre'),
          ('094daa86-2d9a-8d16-c60a-90c4b497c142'::uuid, 'وسط المدينة', 'City Centre'),
          ('f3c0d603-8fe8-9bfe-aebf-14b15d429cc9'::uuid, 'الواجهة البحرية', 'Waterfront'),
          ('051e5ca5-3c61-f5f7-90ea-4e7947230d32'::uuid, 'حي الزيتون', 'Zaytoun District'),
          ('325cdd0e-25bf-7ab1-6cfc-6348168a4428'::uuid, 'حي الروضة', 'Rawda District')) seeded ("Id", "AreaAr", "AreaEn"),
          platform."Areas" area
        WHERE facility."Id" = seeded."Id" AND area."Id" = facility."AreaId"
          AND facility."AddressAr" = seeded."AreaAr" || '، مدينة الواحة' AND facility."AddressEn" = seeded."AreaEn" || ', Oasis City';

        UPDATE platform."Stadiums" SET "CityAr" = 'الرياض', "CityEn" = 'Riyadh'
        WHERE "Slug" = 'grand-oasis' AND "CityAr" = 'مدينة الواحة' AND "CityEn" = 'Oasis City';
        """);

    /// <summary>
    /// Only for a database with the sample season. A match moves when it is still to come and nobody but the seeder
    /// had anything to do with it: no order, no basket, nothing about it in the audit log. Its anonymous sold seats
    /// become as large a share of the new stadium, sold at the same times. The documents of the two layouts are files,
    /// which <c>db migrate</c> adds next; the seats of their blocks are listed here because they cannot be read yet.
    /// </summary>
    private static void AddStadiums(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(
        """
        DO $$
        DECLARE
          moving record;
          sold timestamptz[];
          fee_rate numeric;
        BEGIN
          IF NOT EXISTS (SELECT FROM platform."Stadiums" WHERE "Slug" = 'grand-oasis')
            OR NOT EXISTS (SELECT FROM platform."Competitions" WHERE "Slug" = 'eight-oases-league')
            OR NOT EXISTS (SELECT FROM platform."StadiumLayoutCategories" WHERE "Key" = 'grand-oasis' AND "Version" = '16yc-bpr19z')
            OR EXISTS (SELECT FROM platform."Stadiums" WHERE "Slug" IN ('blue-coral', 'white-sail')) THEN
            RETURN;
          END IF;

          INSERT INTO platform."StadiumLayoutVersions" ("Key", "Version", "SeatCount", "SellableSeats", "CreatedAt") VALUES
            ('blue-coral', 'kww-0f095b31526732ec', 27104, 27104, now()),
            ('white-sail', 'gi0-d02698324c6e9215', 21384, 21384, now())
          ON CONFLICT DO NOTHING;

          INSERT INTO platform."StadiumLayoutCategories" ("Key", "Version", "CategoryId", "NameAr", "NameEn", "Color")
          SELECT layout."Key", layout."Version", category."CategoryId", category."NameAr", category."NameEn", category."Color"
          FROM platform."StadiumLayoutVersions" layout, platform."StadiumLayoutCategories" category
          WHERE (layout."Key", layout."Version") IN (('blue-coral', 'kww-0f095b31526732ec'), ('white-sail', 'gi0-d02698324c6e9215'))
            AND category."Key" = 'grand-oasis' AND category."Version" = '16yc-bpr19z'
          ON CONFLICT DO NOTHING;

          INSERT INTO platform."Stadiums" ("Id", "Slug", "NameAr", "NameEn", "CityAr", "CityEn", "TimeZone", "LayoutKey", "LayoutVersion", "SeatCount", "Active", "Version")
          VALUES
            (gen_random_uuid(), 'blue-coral', 'ملعب المرجان الأزرق', 'Blue Coral Stadium', 'جدة', 'Jeddah', 'Asia/Riyadh', 'blue-coral', 'kww-0f095b31526732ec', 27104, true, 1),
            (gen_random_uuid(), 'white-sail', 'ملعب الشراع الأبيض', 'White Sail Stadium', 'الدمام', 'Dammam', 'Asia/Riyadh', 'white-sail', 'gi0-d02698324c6e9215', 21384, true, 1);

          INSERT INTO platform."SeatCategories" ("StadiumId", "CategoryId", "NameAr", "NameEn", "Color")
          SELECT stadium."Id", category."CategoryId", category."NameAr", category."NameEn", category."Color"
          FROM platform."Stadiums" stadium
          JOIN platform."StadiumLayoutCategories" category ON category."Key" = stadium."LayoutKey" AND category."Version" = stadium."LayoutVersion"
          WHERE stadium."Slug" IN ('blue-coral', 'white-sail');

          FOR moving IN
            SELECT match."Id", match."Slug", match."SeatCount" AS "OldSeatCount",
                   stadium."Id" AS "StadiumId", stadium."LayoutKey", stadium."LayoutVersion", stadium."SeatCount"
            FROM (VALUES
              ('dune-tigers-v-oasis-falcons', 'white-sail'),
              ('marsa-stars-v-plain-eagles', 'blue-coral'),
              ('oasis-falcons-v-plateau-knights', 'white-sail'),
              ('marsa-stars-v-oasis-falcons', 'blue-coral')) seeded ("Match", "Stadium")
            JOIN platform."Matches" match ON match."Slug" = seeded."Match"
            JOIN platform."Stadiums" stadium ON stadium."Slug" = seeded."Stadium"
            WHERE match."LayoutKey" = 'grand-oasis' AND match."LayoutVersion" = '16yc-bpr19z'
              AND match."KickoffAt" > now() AND match."CancelledAt" IS NULL
              AND NOT EXISTS (SELECT FROM platform."TicketOrders" WHERE "MatchId" = match."Id")
              AND NOT EXISTS (SELECT FROM platform."Tickets" WHERE "MatchId" = match."Id")
              AND NOT EXISTS (SELECT FROM platform."SeatHolds" WHERE "MatchId" = match."Id")
              AND NOT EXISTS (
                SELECT FROM platform."SeatClaims"
                WHERE "MatchId" = match."Id" AND ("UserId" IS NOT NULL OR "OrderId" IS NOT NULL OR "ExpiresAt" IS NOT NULL))
              AND NOT EXISTS (SELECT FROM platform."AuditEntries" WHERE "SubjectKind" = 'match' AND "SubjectId" = match."Id"::text)
          LOOP
            SELECT array_agg("ClaimedAt" ORDER BY "Seat"), sum("FeeMinor") / sum("PriceMinor")
            INTO sold, fee_rate
            FROM platform."SeatClaims" WHERE "MatchId" = moving."Id";
            DELETE FROM platform."SeatClaims" WHERE "MatchId" = moving."Id";

            -- Seats are sold three by three, the same ones every time; a full match stays full.
            IF sold IS NOT NULL THEN
              INSERT INTO platform."SeatClaims" ("MatchId", "Seat", "CategoryId", "PriceMinor", "FeeMinor", "ClaimedAt")
              SELECT moving."Id", taken."Seat", taken."CategoryId", price."PriceMinor", round(price."PriceMinor" * fee_rate),
                     sold[1 + (taken."Position" - 1) * cardinality(sold) / taken."Total"]
              FROM (
                SELECT seat AS "Seat", block."CategoryId", row_number() OVER (ORDER BY seat) AS "Position", count(*) OVER () AS "Total"
                FROM (VALUES
                  ('blue-coral', 0, 716, 3), ('blue-coral', 716, 1432, 2), ('blue-coral', 2148, 1432, 1), ('blue-coral', 3580, 1432, 2),
                  ('blue-coral', 5012, 716, 3), ('blue-coral', 5728, 4296, 4), ('blue-coral', 10024, 716, 3), ('blue-coral', 10740, 1432, 2),
                  ('blue-coral', 12172, 1432, 1), ('blue-coral', 13604, 1432, 2), ('blue-coral', 15036, 716, 3), ('blue-coral', 15752, 946, 4),
                  ('blue-coral', 16698, 2365, 3), ('blue-coral', 19063, 4730, 4), ('blue-coral', 23793, 2365, 3), ('blue-coral', 26158, 946, 4),
                  ('white-sail', 0, 2530, 4), ('white-sail', 2530, 572, 3), ('white-sail', 3102, 572, 2), ('white-sail', 3674, 1716, 1),
                  ('white-sail', 5390, 572, 2), ('white-sail', 5962, 572, 3), ('white-sail', 6534, 2530, 4), ('white-sail', 9064, 572, 3),
                  ('white-sail', 9636, 572, 2), ('white-sail', 10208, 1716, 1), ('white-sail', 11924, 572, 2), ('white-sail', 12496, 572, 3),
                  ('white-sail', 13068, 1610, 4), ('white-sail', 14678, 728, 3), ('white-sail', 15406, 1092, 2), ('white-sail', 16498, 728, 3),
                  ('white-sail', 17226, 1610, 4), ('white-sail', 18836, 728, 3), ('white-sail', 19564, 1092, 2), ('white-sail', 20656, 728, 3)
                ) block ("Key", "First", "Seats", "CategoryId"),
                generate_series(block."First", block."First" + block."Seats" - 1) seat
                WHERE block."Key" = moving."LayoutKey"
                  AND ('x' || left(md5(moving."Slug" || '/' || seat / 3), 8))::bit(32)::bigint
                    < cardinality(sold)::numeric / moving."OldSeatCount" * 4294967296
              ) taken
              JOIN platform."MatchPrices" price ON price."MatchId" = moving."Id" AND price."CategoryId" = taken."CategoryId";
            END IF;

            UPDATE platform."Matches"
            SET "StadiumId" = moving."StadiumId", "LayoutKey" = moving."LayoutKey", "LayoutVersion" = moving."LayoutVersion",
                "SeatCount" = moving."SeatCount"
            WHERE "Id" = moving."Id";
            UPDATE platform."SeatRevisions" SET "Revision" = "Revision" + 1 WHERE "MatchId" = moving."Id";
          END LOOP;
        END $$;
        """);

    /// <summary>Exactly the names demo mode and the seeders wrote, nothing a person typed.</summary>
    private static void RenameGuests(MigrationBuilder migrationBuilder)
    {
        foreach (var (table, column) in new[] { ("TicketOrders", "ContactName"), ("PitchBookings", "ContactName"), ("Users", "Name") })
        {
            migrationBuilder.Sql(
                $"""
                UPDATE platform."{table}"
                SET "{column}" = CASE
                  WHEN "{column}" = 'عضو تجريبي' THEN 'عضو مقعد'
                  ELSE replace(replace("{column}", ' تجريبي', ''), 'Sample ', '') END
                WHERE "{column}" ~ '^(ضيف تجريبي( [0-9]+)?|(زائر|مشجّع|لاعب|عضو) تجريبي|Sample (Guest|Visitor|Fan|Player))$';
                """);
        }
    }
}
