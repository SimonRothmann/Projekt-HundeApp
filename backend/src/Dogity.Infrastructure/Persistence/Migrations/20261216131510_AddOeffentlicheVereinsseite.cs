using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dogity.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddOeffentlicheVereinsseite : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "Oeffentlich",
                table: "groups",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "OeffentlichAktiv",
                table: "clubs",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "OeffentlichKontakt",
                table: "clubs",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OeffentlichSlug",
                table: "clubs",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Oeffentlich",
                table: "club_exams",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "Oeffentlich",
                table: "club_events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_clubs_OeffentlichSlug",
                table: "clubs",
                column: "OeffentlichSlug",
                unique: true,
                filter: "\"OeffentlichSlug\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_clubs_OeffentlichSlug",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "Oeffentlich",
                table: "groups");

            migrationBuilder.DropColumn(
                name: "OeffentlichAktiv",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "OeffentlichKontakt",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "OeffentlichSlug",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "Oeffentlich",
                table: "club_exams");

            migrationBuilder.DropColumn(
                name: "Oeffentlich",
                table: "club_events");
        }
    }
}
