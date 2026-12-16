using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dogity.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddVereinspaket : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "PaketBezahltBis",
                table: "clubs",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaketNotiz",
                table: "clubs",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaketRechnungsEmail",
                table: "clubs",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaketRechnungsanschrift",
                table: "clubs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaketRechnungsname",
                table: "clubs",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "PaketTestBis",
                table: "clubs",
                type: "date",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PaketBezahltBis",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "PaketNotiz",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "PaketRechnungsEmail",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "PaketRechnungsanschrift",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "PaketRechnungsname",
                table: "clubs");

            migrationBuilder.DropColumn(
                name: "PaketTestBis",
                table: "clubs");
        }
    }
}
