using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dogity.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddKursEinladung : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "InviteCode",
                table: "group_registrations",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "InviteExpiresAt",
                table: "group_registrations",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "LinkedUserId",
                table: "group_registrations",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_group_registrations_InviteCode",
                table: "group_registrations",
                column: "InviteCode",
                unique: true,
                filter: "\"InviteCode\" IS NOT NULL AND \"InviteCode\" <> ''");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_group_registrations_InviteCode",
                table: "group_registrations");

            migrationBuilder.DropColumn(
                name: "InviteCode",
                table: "group_registrations");

            migrationBuilder.DropColumn(
                name: "InviteExpiresAt",
                table: "group_registrations");

            migrationBuilder.DropColumn(
                name: "LinkedUserId",
                table: "group_registrations");
        }
    }
}
