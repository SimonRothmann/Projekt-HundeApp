using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dogity.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddArbeitsstundenSoll : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "WorkHoursTargetPerYear",
                table: "clubs",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "club_work_signups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubWorkEventId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    IsComing = table.Column<bool>(type: "boolean", nullable: false),
                    RespondedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_club_work_signups", x => x.Id);
                    table.ForeignKey(
                        name: "FK_club_work_signups_club_work_events_ClubWorkEventId",
                        column: x => x.ClubWorkEventId,
                        principalTable: "club_work_events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_club_work_signups_ClubWorkEventId_UserId",
                table: "club_work_signups",
                columns: new[] { "ClubWorkEventId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_club_work_signups_UserId",
                table: "club_work_signups",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "club_work_signups");

            migrationBuilder.DropColumn(
                name: "WorkHoursTargetPerYear",
                table: "clubs");
        }
    }
}
