using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Maq3ad.Platform.Api.Data.Migrations;

/// <inheritdoc />
public partial class _20261223201301_InitialCreate : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(
            name: "platform");

        migrationBuilder.AlterDatabase()
            .Annotation("Npgsql:PostgresExtension:btree_gist", ",,");

        migrationBuilder.CreateTable(
            name: "Areas",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                SortOrder = table.Column<int>(type: "integer", nullable: false),
                NameAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Areas", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "ClaimedRequests",
            schema: "platform",
            columns: table => new
            {
                ActorId = table.Column<Guid>(type: "uuid", nullable: false),
                Scope = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                RequestId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Fingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                SubjectId = table.Column<Guid>(type: "uuid", nullable: false),
                ClaimedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ClaimedRequests", x => new { x.ActorId, x.Scope, x.RequestId });
            });

        migrationBuilder.CreateTable(
            name: "Competitions",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                NameAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Competitions", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "DataRequests",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Kind = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Channel = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Outcome = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_DataRequests", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "MaintenanceRuns",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Kind = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                RanAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                Count = table.Column<int>(type: "integer", nullable: false),
                Slot = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_MaintenanceRuns", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Stadiums",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                TimeZone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                LayoutKey = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                LayoutVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                SeatCount = table.Column<int>(type: "integer", nullable: false),
                CityAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                CityEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Stadiums", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Teams",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Short = table.Column<string>(type: "character varying(4)", maxLength: 4, nullable: false),
                PrimaryColor = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                SecondaryColor = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                NameAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Teams", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Users",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Kind = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                StaffRole = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                Name = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                Locale = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                MarketingConsent = table.Column<bool>(type: "boolean", nullable: false),
                Active = table.Column<bool>(type: "boolean", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                LastSeenAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                LastLoginAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                MergedIntoId = table.Column<Guid>(type: "uuid", nullable: true),
                ErasedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                UserName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                NormalizedUserName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                Email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                NormalizedEmail = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                EmailConfirmed = table.Column<bool>(type: "boolean", nullable: false),
                PasswordHash = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                SecurityStamp = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                ConcurrencyStamp = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                PhoneNumber = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                PhoneNumberConfirmed = table.Column<bool>(type: "boolean", nullable: false),
                TwoFactorEnabled = table.Column<bool>(type: "boolean", nullable: false),
                LockoutEnd = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                LockoutEnabled = table.Column<bool>(type: "boolean", nullable: false),
                AccessFailedCount = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Users", x => x.Id);
                table.ForeignKey(
                    name: "FK_Users_Users_MergedIntoId",
                    column: x => x.MergedIntoId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "Facilities",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                AreaId = table.Column<Guid>(type: "uuid", nullable: false),
                TimeZone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Amenities = table.Column<string[]>(type: "character varying(16)[]", nullable: false),
                SortOrder = table.Column<int>(type: "integer", nullable: false),
                AddressAr = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                AddressEn = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                NameAr = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                NameEn = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Facilities", x => x.Id);
                table.ForeignKey(
                    name: "FK_Facilities_Areas_AreaId",
                    column: x => x.AreaId,
                    principalSchema: "platform",
                    principalTable: "Areas",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "SeatCategories",
            schema: "platform",
            columns: table => new
            {
                StadiumId = table.Column<Guid>(type: "uuid", nullable: false),
                CategoryId = table.Column<int>(type: "integer", nullable: false),
                Color = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                NameAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SeatCategories", x => new { x.StadiumId, x.CategoryId });
                table.ForeignKey(
                    name: "FK_SeatCategories_Stadiums_StadiumId",
                    column: x => x.StadiumId,
                    principalSchema: "platform",
                    principalTable: "Stadiums",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Matches",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                CompetitionId = table.Column<Guid>(type: "uuid", nullable: false),
                HomeTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                AwayTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                StadiumId = table.Column<Guid>(type: "uuid", nullable: false),
                LayoutKey = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                LayoutVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                SeatCount = table.Column<int>(type: "integer", nullable: false),
                KickoffAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                SalesOpenAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                SalesCloseAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                SalesPaused = table.Column<bool>(type: "boolean", nullable: false),
                CancelledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                CancelReason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                Version = table.Column<int>(type: "integer", nullable: false),
                RoundAr = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                RoundEn = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Matches", x => x.Id);
                table.CheckConstraint("CK_Matches_SalesWindow", " \"SalesOpenAt\" < \"SalesCloseAt\" ");
                table.CheckConstraint("CK_Matches_Teams", " \"HomeTeamId\" <> \"AwayTeamId\" ");
                table.ForeignKey(
                    name: "FK_Matches_Competitions_CompetitionId",
                    column: x => x.CompetitionId,
                    principalSchema: "platform",
                    principalTable: "Competitions",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Matches_Stadiums_StadiumId",
                    column: x => x.StadiumId,
                    principalSchema: "platform",
                    principalTable: "Stadiums",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Matches_Teams_AwayTeamId",
                    column: x => x.AwayTeamId,
                    principalSchema: "platform",
                    principalTable: "Teams",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Matches_Teams_HomeTeamId",
                    column: x => x.HomeTeamId,
                    principalSchema: "platform",
                    principalTable: "Teams",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "AccountTokens",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                Purpose = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                TokenHash = table.Column<byte[]>(type: "bytea", maxLength: 32, nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                UsedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AccountTokens", x => x.Id);
                table.ForeignKey(
                    name: "FK_AccountTokens_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AuditEntries",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ActorId = table.Column<Guid>(type: "uuid", nullable: false),
                ActorRole = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Action = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                SubjectKind = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                SubjectId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                SubjectCode = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                Summary = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AuditEntries", x => x.Id);
                table.ForeignKey(
                    name: "FK_AuditEntries_Users_ActorId",
                    column: x => x.ActorId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "CalendarFeeds",
            schema: "platform",
            columns: table => new
            {
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                TokenHash = table.Column<byte[]>(type: "bytea", maxLength: 32, nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CalendarFeeds", x => x.UserId);
                table.ForeignKey(
                    name: "FK_CalendarFeeds_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "ConsentRecords",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                Kind = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                Granted = table.Column<bool>(type: "boolean", nullable: false),
                TextVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                Language = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                Source = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                SubjectId = table.Column<Guid>(type: "uuid", nullable: true),
                At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ConsentRecords", x => x.Id);
                table.ForeignKey(
                    name: "FK_ConsentRecords_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "Payments",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Provider = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                SubjectKind = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                SubjectId = table.Column<Guid>(type: "uuid", nullable: false),
                CustomerId = table.Column<Guid>(type: "uuid", nullable: true),
                Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                AmountMinor = table.Column<long>(type: "bigint", nullable: false),
                Currency = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                Attempts = table.Column<int>(type: "integer", nullable: false),
                DueAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                SucceededAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                RefundedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                CancelledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                Version = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Payments", x => x.Id);
                table.CheckConstraint("CK_Payments_Amount", "\"AmountMinor\" >= 0");
                table.ForeignKey(
                    name: "FK_Payments_Users_CustomerId",
                    column: x => x.CustomerId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "StaffRecoveryCodes",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                Salt = table.Column<byte[]>(type: "bytea", maxLength: 16, nullable: false),
                Hash = table.Column<byte[]>(type: "bytea", maxLength: 32, nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                UsedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StaffRecoveryCodes", x => x.Id);
                table.ForeignKey(
                    name: "FK_StaffRecoveryCodes_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "StaffTwoFactors",
            schema: "platform",
            columns: table => new
            {
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                SealedSecret = table.Column<byte[]>(type: "bytea", maxLength: 128, nullable: false),
                SetupSessionId = table.Column<Guid>(type: "uuid", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                EnabledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                LastAcceptedStep = table.Column<long>(type: "bigint", nullable: true),
                FailedAttempts = table.Column<int>(type: "integer", nullable: false),
                PausedUntil = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StaffTwoFactors", x => x.UserId);
                table.ForeignKey(
                    name: "FK_StaffTwoFactors_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "UserSessions",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TokenHash = table.Column<byte[]>(type: "bytea", maxLength: 32, nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                Realm = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                SecurityStamp = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                Complete = table.Column<bool>(type: "boolean", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                LastSeenAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                RevokedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_UserSessions", x => x.Id);
                table.ForeignKey(
                    name: "FK_UserSessions_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Pitches",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                FacilityId = table.Column<Guid>(type: "uuid", nullable: false),
                Sport = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Surface = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Indoor = table.Column<bool>(type: "boolean", nullable: false),
                Players = table.Column<int>(type: "integer", nullable: false),
                PriceMinor = table.Column<long>(type: "bigint", nullable: false),
                PeakPriceMinor = table.Column<long>(type: "bigint", nullable: false),
                SlotMinutes = table.Column<int>(type: "integer", nullable: false),
                MaxSlots = table.Column<int>(type: "integer", nullable: false),
                OpeningHours = table.Column<string>(type: "jsonb", nullable: false),
                PeakRules = table.Column<string>(type: "jsonb", nullable: false),
                Active = table.Column<bool>(type: "boolean", nullable: false),
                SortOrder = table.Column<int>(type: "integer", nullable: false),
                Version = table.Column<int>(type: "integer", nullable: false),
                DescriptionAr = table.Column<string>(type: "character varying(600)", maxLength: 600, nullable: false),
                DescriptionEn = table.Column<string>(type: "character varying(600)", maxLength: 600, nullable: false),
                NameAr = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                NameEn = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Pitches", x => x.Id);
                table.CheckConstraint("CK_Pitches_Prices", "\"PriceMinor\" > 0 AND \"PeakPriceMinor\" > 0");
                table.CheckConstraint("CK_Pitches_Slots", "\"SlotMinutes\" > 0 AND \"MaxSlots\" > 0");
                table.ForeignKey(
                    name: "FK_Pitches_Facilities_FacilityId",
                    column: x => x.FacilityId,
                    principalSchema: "platform",
                    principalTable: "Facilities",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "MatchPrices",
            schema: "platform",
            columns: table => new
            {
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                CategoryId = table.Column<int>(type: "integer", nullable: false),
                PriceMinor = table.Column<long>(type: "bigint", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_MatchPrices", x => new { x.MatchId, x.CategoryId });
                table.CheckConstraint("CK_MatchPrices_Positive", " \"PriceMinor\" > 0 ");
                table.ForeignKey(
                    name: "FK_MatchPrices_Matches_MatchId",
                    column: x => x.MatchId,
                    principalSchema: "platform",
                    principalTable: "Matches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "SeatHolds",
            schema: "platform",
            columns: table => new
            {
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SeatHolds", x => new { x.MatchId, x.UserId });
                table.ForeignKey(
                    name: "FK_SeatHolds_Matches_MatchId",
                    column: x => x.MatchId,
                    principalSchema: "platform",
                    principalTable: "Matches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_SeatHolds_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "SeatRevisions",
            schema: "platform",
            columns: table => new
            {
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                Revision = table.Column<long>(type: "bigint", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SeatRevisions", x => x.MatchId);
                table.ForeignKey(
                    name: "FK_SeatRevisions_Matches_MatchId",
                    column: x => x.MatchId,
                    principalSchema: "platform",
                    principalTable: "Matches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "TicketOrders",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Code = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: false),
                Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                ContactName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                ContactPhone = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                SubtotalMinor = table.Column<long>(type: "bigint", nullable: false),
                FeesMinor = table.Column<long>(type: "bigint", nullable: false),
                TotalMinor = table.Column<long>(type: "bigint", nullable: false),
                FeeRatePercent = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                CancelUntilHoursBefore = table.Column<int>(type: "integer", nullable: false),
                TermsVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                PaymentDueAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                RefundedMinor = table.Column<long>(type: "bigint", nullable: true),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ConfirmedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                CancelledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                NoticeKind = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: true),
                NoticeReason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                NoticeAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                NoticePreviousStartsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                NoticeNeedsAnswer = table.Column<bool>(type: "boolean", nullable: false),
                Version = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TicketOrders", x => x.Id);
                table.ForeignKey(
                    name: "FK_TicketOrders_Matches_MatchId",
                    column: x => x.MatchId,
                    principalSchema: "platform",
                    principalTable: "Matches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_TicketOrders_Users_UserId",
                    column: x => x.UserId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "PitchBlocks",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                PitchId = table.Column<Guid>(type: "uuid", nullable: false),
                StartsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                EndsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                Reason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                CreatedById = table.Column<Guid>(type: "uuid", nullable: true),
                CreatedByName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PitchBlocks", x => x.Id);
                table.CheckConstraint("CK_PitchBlocks_Time", "\"EndsAt\" > \"StartsAt\"");
                table.ForeignKey(
                    name: "FK_PitchBlocks_Pitches_PitchId",
                    column: x => x.PitchId,
                    principalSchema: "platform",
                    principalTable: "Pitches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "PitchBookings",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Code = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
                PitchId = table.Column<Guid>(type: "uuid", nullable: false),
                CustomerId = table.Column<Guid>(type: "uuid", nullable: true),
                Source = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                StartsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                EndsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                Slots = table.Column<int>(type: "integer", nullable: false),
                SubtotalMinor = table.Column<long>(type: "bigint", nullable: false),
                FeesMinor = table.Column<long>(type: "bigint", nullable: false),
                TotalMinor = table.Column<long>(type: "bigint", nullable: false),
                CancelHoursBefore = table.Column<int>(type: "integer", nullable: false),
                ContactName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                ContactPhone = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                Players = table.Column<int>(type: "integer", nullable: true),
                Note = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                HoldExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                PaymentDueAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                PaymentId = table.Column<Guid>(type: "uuid", nullable: true),
                Paid = table.Column<bool>(type: "boolean", nullable: false),
                RefundedMinor = table.Column<long>(type: "bigint", nullable: true),
                NoticeKind = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: true),
                NoticeReason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                NoticeAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                NoticePreviousStartsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                NoticeNeedsAnswer = table.Column<bool>(type: "boolean", nullable: false),
                TermsVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ConfirmedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                CancelledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                Version = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PitchBookings", x => x.Id);
                table.CheckConstraint("CK_PitchBookings_Status", "\"Status\" IN ('held', 'pendingPayment', 'confirmed', 'cancelled', 'expired', 'completed', 'noShow')");
                table.CheckConstraint("CK_PitchBookings_Time", "\"EndsAt\" > \"StartsAt\"");
                table.CheckConstraint("CK_PitchBookings_Total", "\"TotalMinor\" = \"SubtotalMinor\" + \"FeesMinor\"");
                table.ForeignKey(
                    name: "FK_PitchBookings_Pitches_PitchId",
                    column: x => x.PitchId,
                    principalSchema: "platform",
                    principalTable: "Pitches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_PitchBookings_Users_CustomerId",
                    column: x => x.CustomerId,
                    principalSchema: "platform",
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "SeatClaims",
            schema: "platform",
            columns: table => new
            {
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                Seat = table.Column<int>(type: "integer", nullable: false),
                CategoryId = table.Column<int>(type: "integer", nullable: false),
                UserId = table.Column<Guid>(type: "uuid", nullable: true),
                OrderId = table.Column<Guid>(type: "uuid", nullable: true),
                ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                PriceMinor = table.Column<long>(type: "bigint", nullable: false),
                FeeMinor = table.Column<long>(type: "bigint", nullable: false),
                ClaimedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SeatClaims", x => new { x.MatchId, x.Seat });
                table.CheckConstraint("CK_SeatClaims_TemporaryHasOwner", " \"ExpiresAt\" IS NULL OR \"UserId\" IS NOT NULL ");
                table.ForeignKey(
                    name: "FK_SeatClaims_Matches_MatchId",
                    column: x => x.MatchId,
                    principalSchema: "platform",
                    principalTable: "Matches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_SeatClaims_TicketOrders_OrderId",
                    column: x => x.OrderId,
                    principalSchema: "platform",
                    principalTable: "TicketOrders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "TicketOrderEvents",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                From = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                To = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Actor = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                StaffId = table.Column<Guid>(type: "uuid", nullable: true),
                Reason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TicketOrderEvents", x => x.Id);
                table.ForeignKey(
                    name: "FK_TicketOrderEvents_TicketOrders_OrderId",
                    column: x => x.OrderId,
                    principalSchema: "platform",
                    principalTable: "TicketOrders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "TicketOrderSeats",
            schema: "platform",
            columns: table => new
            {
                OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                Seat = table.Column<int>(type: "integer", nullable: false),
                Block = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Row = table.Column<int>(type: "integer", nullable: false),
                Number = table.Column<int>(type: "integer", nullable: false),
                CategoryId = table.Column<int>(type: "integer", nullable: false),
                PriceMinor = table.Column<long>(type: "bigint", nullable: false),
                FeeMinor = table.Column<long>(type: "bigint", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TicketOrderSeats", x => new { x.OrderId, x.Seat });
                table.ForeignKey(
                    name: "FK_TicketOrderSeats_TicketOrders_OrderId",
                    column: x => x.OrderId,
                    principalSchema: "platform",
                    principalTable: "TicketOrders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "Tickets",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                Code = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
                OrderId = table.Column<Guid>(type: "uuid", nullable: false),
                MatchId = table.Column<Guid>(type: "uuid", nullable: false),
                Seat = table.Column<int>(type: "integer", nullable: false),
                Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                UsedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Tickets", x => x.Id);
                table.ForeignKey(
                    name: "FK_Tickets_TicketOrders_OrderId",
                    column: x => x.OrderId,
                    principalSchema: "platform",
                    principalTable: "TicketOrders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "PitchBookingHistory",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                BookingId = table.Column<Guid>(type: "uuid", nullable: false),
                At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                From = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: true),
                To = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                Actor = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                ActorName = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                Reason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PitchBookingHistory", x => x.Id);
                table.ForeignKey(
                    name: "FK_PitchBookingHistory_PitchBookings_BookingId",
                    column: x => x.BookingId,
                    principalSchema: "platform",
                    principalTable: "PitchBookings",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "PitchBookingLines",
            schema: "platform",
            columns: table => new
            {
                BookingId = table.Column<Guid>(type: "uuid", nullable: false),
                Position = table.Column<int>(type: "integer", nullable: false),
                StartsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                LocalStart = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false),
                Peak = table.Column<bool>(type: "boolean", nullable: false),
                PriceMinor = table.Column<long>(type: "bigint", nullable: false),
                FeeMinor = table.Column<long>(type: "bigint", nullable: false),
                TotalMinor = table.Column<long>(type: "bigint", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PitchBookingLines", x => new { x.BookingId, x.Position });
                table.ForeignKey(
                    name: "FK_PitchBookingLines_PitchBookings_BookingId",
                    column: x => x.BookingId,
                    principalSchema: "platform",
                    principalTable: "PitchBookings",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "PitchOccupancies",
            schema: "platform",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                PitchId = table.Column<Guid>(type: "uuid", nullable: false),
                StartsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                EndsAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                BookingId = table.Column<Guid>(type: "uuid", nullable: true),
                BlockId = table.Column<Guid>(type: "uuid", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PitchOccupancies", x => x.Id);
                table.CheckConstraint("CK_PitchOccupancies_Owner", "num_nonnulls(\"BookingId\", \"BlockId\") = 1");
                table.CheckConstraint("CK_PitchOccupancies_Time", "\"EndsAt\" > \"StartsAt\"");
                table.ForeignKey(
                    name: "FK_PitchOccupancies_PitchBlocks_BlockId",
                    column: x => x.BlockId,
                    principalSchema: "platform",
                    principalTable: "PitchBlocks",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_PitchOccupancies_PitchBookings_BookingId",
                    column: x => x.BookingId,
                    principalSchema: "platform",
                    principalTable: "PitchBookings",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_PitchOccupancies_Pitches_PitchId",
                    column: x => x.PitchId,
                    principalSchema: "platform",
                    principalTable: "Pitches",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_AccountTokens_TokenHash",
            schema: "platform",
            table: "AccountTokens",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_AccountTokens_UserId_Purpose",
            schema: "platform",
            table: "AccountTokens",
            columns: new[] { "UserId", "Purpose" });

        migrationBuilder.CreateIndex(
            name: "IX_Areas_Slug",
            schema: "platform",
            table: "Areas",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_AuditEntries_ActorId_At",
            schema: "platform",
            table: "AuditEntries",
            columns: new[] { "ActorId", "At" });

        migrationBuilder.CreateIndex(
            name: "IX_AuditEntries_At",
            schema: "platform",
            table: "AuditEntries",
            column: "At");

        migrationBuilder.CreateIndex(
            name: "IX_AuditEntries_SubjectKind_SubjectId",
            schema: "platform",
            table: "AuditEntries",
            columns: new[] { "SubjectKind", "SubjectId" });

        migrationBuilder.CreateIndex(
            name: "IX_CalendarFeeds_TokenHash",
            schema: "platform",
            table: "CalendarFeeds",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_ClaimedRequests_ClaimedAt",
            schema: "platform",
            table: "ClaimedRequests",
            column: "ClaimedAt");

        migrationBuilder.CreateIndex(
            name: "IX_Competitions_Slug",
            schema: "platform",
            table: "Competitions",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_ConsentRecords_UserId_At",
            schema: "platform",
            table: "ConsentRecords",
            columns: new[] { "UserId", "At" });

        migrationBuilder.CreateIndex(
            name: "IX_DataRequests_At",
            schema: "platform",
            table: "DataRequests",
            column: "At");

        migrationBuilder.CreateIndex(
            name: "IX_Facilities_AreaId",
            schema: "platform",
            table: "Facilities",
            column: "AreaId");

        migrationBuilder.CreateIndex(
            name: "IX_Facilities_Slug",
            schema: "platform",
            table: "Facilities",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_MaintenanceRuns_RanAt",
            schema: "platform",
            table: "MaintenanceRuns",
            column: "RanAt");

        migrationBuilder.CreateIndex(
            name: "UX_MaintenanceRuns_Slot",
            schema: "platform",
            table: "MaintenanceRuns",
            columns: new[] { "Kind", "Slot" },
            unique: true,
            filter: "\"Slot\" IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Matches_AwayTeamId",
            schema: "platform",
            table: "Matches",
            column: "AwayTeamId");

        migrationBuilder.CreateIndex(
            name: "IX_Matches_CompetitionId",
            schema: "platform",
            table: "Matches",
            column: "CompetitionId");

        migrationBuilder.CreateIndex(
            name: "IX_Matches_HomeTeamId",
            schema: "platform",
            table: "Matches",
            column: "HomeTeamId");

        migrationBuilder.CreateIndex(
            name: "IX_Matches_KickoffAt",
            schema: "platform",
            table: "Matches",
            column: "KickoffAt");

        migrationBuilder.CreateIndex(
            name: "IX_Matches_Slug",
            schema: "platform",
            table: "Matches",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Matches_StadiumId",
            schema: "platform",
            table: "Matches",
            column: "StadiumId");

        migrationBuilder.CreateIndex(
            name: "IX_Payments_CustomerId",
            schema: "platform",
            table: "Payments",
            column: "CustomerId");

        migrationBuilder.CreateIndex(
            name: "UX_Payments_OneLivePerSubject",
            schema: "platform",
            table: "Payments",
            columns: new[] { "SubjectKind", "SubjectId" },
            unique: true,
            filter: "\"Status\" IN ('pending', 'succeeded')");

        migrationBuilder.CreateIndex(
            name: "IX_PitchBlocks_PitchId_StartsAt",
            schema: "platform",
            table: "PitchBlocks",
            columns: new[] { "PitchId", "StartsAt" });

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookingHistory_BookingId",
            schema: "platform",
            table: "PitchBookingHistory",
            column: "BookingId");

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookings_Code",
            schema: "platform",
            table: "PitchBookings",
            column: "Code",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookings_CustomerId_StartsAt",
            schema: "platform",
            table: "PitchBookings",
            columns: new[] { "CustomerId", "StartsAt" });

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookings_PaymentId",
            schema: "platform",
            table: "PitchBookings",
            column: "PaymentId");

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookings_PitchId_StartsAt",
            schema: "platform",
            table: "PitchBookings",
            columns: new[] { "PitchId", "StartsAt" });

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookings_StartsAt",
            schema: "platform",
            table: "PitchBookings",
            column: "StartsAt");

        migrationBuilder.CreateIndex(
            name: "IX_PitchBookings_Status_EndsAt",
            schema: "platform",
            table: "PitchBookings",
            columns: new[] { "Status", "EndsAt" },
            filter: "\"Status\" IN ('held', 'pendingPayment', 'confirmed')");

        migrationBuilder.CreateIndex(
            name: "IX_Pitches_FacilityId",
            schema: "platform",
            table: "Pitches",
            column: "FacilityId");

        migrationBuilder.CreateIndex(
            name: "IX_Pitches_Slug",
            schema: "platform",
            table: "Pitches",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PitchOccupancies_BlockId",
            schema: "platform",
            table: "PitchOccupancies",
            column: "BlockId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PitchOccupancies_BookingId",
            schema: "platform",
            table: "PitchOccupancies",
            column: "BookingId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_PitchOccupancies_PitchId",
            schema: "platform",
            table: "PitchOccupancies",
            column: "PitchId");

        migrationBuilder.CreateIndex(
            name: "IX_SeatClaims_ClaimedAt",
            schema: "platform",
            table: "SeatClaims",
            column: "ClaimedAt")
            .Annotation("Npgsql:IndexMethod", "brin");

        migrationBuilder.CreateIndex(
            name: "IX_SeatClaims_ExpiresAt",
            schema: "platform",
            table: "SeatClaims",
            column: "ExpiresAt",
            filter: " \"ExpiresAt\" IS NOT NULL ");

        migrationBuilder.CreateIndex(
            name: "IX_SeatClaims_MatchId_UserId",
            schema: "platform",
            table: "SeatClaims",
            columns: new[] { "MatchId", "UserId" },
            filter: " \"UserId\" IS NOT NULL ");

        migrationBuilder.CreateIndex(
            name: "IX_SeatClaims_OrderId",
            schema: "platform",
            table: "SeatClaims",
            column: "OrderId",
            filter: " \"OrderId\" IS NOT NULL ");

        migrationBuilder.CreateIndex(
            name: "IX_SeatHolds_ExpiresAt",
            schema: "platform",
            table: "SeatHolds",
            column: "ExpiresAt");

        migrationBuilder.CreateIndex(
            name: "IX_SeatHolds_UserId",
            schema: "platform",
            table: "SeatHolds",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_Stadiums_Slug",
            schema: "platform",
            table: "Stadiums",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_StaffRecoveryCodes_UserId",
            schema: "platform",
            table: "StaffRecoveryCodes",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_Teams_Slug",
            schema: "platform",
            table: "Teams",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_TicketOrderEvents_OrderId",
            schema: "platform",
            table: "TicketOrderEvents",
            column: "OrderId");

        migrationBuilder.CreateIndex(
            name: "IX_TicketOrders_Code",
            schema: "platform",
            table: "TicketOrders",
            column: "Code",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_TicketOrders_MatchId_Status",
            schema: "platform",
            table: "TicketOrders",
            columns: new[] { "MatchId", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_TicketOrders_PaymentDueAt",
            schema: "platform",
            table: "TicketOrders",
            column: "PaymentDueAt",
            filter: " \"Status\" = 'pendingPayment' ");

        migrationBuilder.CreateIndex(
            name: "IX_TicketOrders_UserId_CreatedAt",
            schema: "platform",
            table: "TicketOrders",
            columns: new[] { "UserId", "CreatedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_Tickets_Code",
            schema: "platform",
            table: "Tickets",
            column: "Code",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Tickets_MatchId_Seat",
            schema: "platform",
            table: "Tickets",
            columns: new[] { "MatchId", "Seat" },
            unique: true,
            filter: " \"Status\" <> 'cancelled' ");

        migrationBuilder.CreateIndex(
            name: "IX_Tickets_OrderId",
            schema: "platform",
            table: "Tickets",
            column: "OrderId");

        migrationBuilder.CreateIndex(
            name: "IX_Users_Kind_CreatedAt",
            schema: "platform",
            table: "Users",
            columns: new[] { "Kind", "CreatedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_Users_MergedIntoId",
            schema: "platform",
            table: "Users",
            column: "MergedIntoId");

        migrationBuilder.CreateIndex(
            name: "IX_Users_NormalizedEmail",
            schema: "platform",
            table: "Users",
            column: "NormalizedEmail",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "UserNameIndex",
            schema: "platform",
            table: "Users",
            column: "NormalizedUserName",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_UserSessions_ExpiresAt",
            schema: "platform",
            table: "UserSessions",
            column: "ExpiresAt");

        migrationBuilder.CreateIndex(
            name: "IX_UserSessions_TokenHash",
            schema: "platform",
            table: "UserSessions",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_UserSessions_UserId",
            schema: "platform",
            table: "UserSessions",
            column: "UserId");

        Protections.Create(migrationBuilder);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "AccountTokens",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "AuditEntries",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "CalendarFeeds",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "ClaimedRequests",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "ConsentRecords",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "DataRequests",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "MaintenanceRuns",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "MatchPrices",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Payments",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "PitchBookingHistory",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "PitchBookingLines",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "PitchOccupancies",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "SeatCategories",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "SeatClaims",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "SeatHolds",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "SeatRevisions",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "StaffRecoveryCodes",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "StaffTwoFactors",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "TicketOrderEvents",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "TicketOrderSeats",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Tickets",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "UserSessions",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "PitchBlocks",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "PitchBookings",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "TicketOrders",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Pitches",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Matches",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Users",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Facilities",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Competitions",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Stadiums",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Teams",
            schema: "platform");

        migrationBuilder.DropTable(
            name: "Areas",
            schema: "platform");

        migrationBuilder.AlterDatabase()
            .OldAnnotation("Npgsql:PostgresExtension:btree_gist", ",,");

        Protections.Drop(migrationBuilder);
    }
}
