using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dogity.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPruefungsergebnisJeUebung : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "club_exam_entry_exercise_scores",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubExamEntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    RegulationExerciseId = table.Column<Guid>(type: "uuid", nullable: false),
                    Points = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_club_exam_entry_exercise_scores", x => x.Id);
                    table.ForeignKey(
                        name: "FK_club_exam_entry_exercise_scores_club_exam_entries_ClubExamE~",
                        column: x => x.ClubExamEntryId,
                        principalTable: "club_exam_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_club_exam_entry_exercise_scores_regulation_exercises_Regula~",
                        column: x => x.RegulationExerciseId,
                        principalTable: "regulation_exercises",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "goal_exercise_scores",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    GoalId = table.Column<Guid>(type: "uuid", nullable: false),
                    RegulationExerciseId = table.Column<Guid>(type: "uuid", nullable: false),
                    Points = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_goal_exercise_scores", x => x.Id);
                    table.ForeignKey(
                        name: "FK_goal_exercise_scores_goals_GoalId",
                        column: x => x.GoalId,
                        principalTable: "goals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_goal_exercise_scores_regulation_exercises_RegulationExercis~",
                        column: x => x.RegulationExerciseId,
                        principalTable: "regulation_exercises",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_club_exam_entry_exercise_scores_ClubExamEntryId_RegulationE~",
                table: "club_exam_entry_exercise_scores",
                columns: new[] { "ClubExamEntryId", "RegulationExerciseId" },
                unique: true,
                filter: "\"DeletedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_club_exam_entry_exercise_scores_RegulationExerciseId",
                table: "club_exam_entry_exercise_scores",
                column: "RegulationExerciseId");

            migrationBuilder.CreateIndex(
                name: "IX_goal_exercise_scores_GoalId_RegulationExerciseId",
                table: "goal_exercise_scores",
                columns: new[] { "GoalId", "RegulationExerciseId" },
                unique: true,
                filter: "\"DeletedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_goal_exercise_scores_RegulationExerciseId",
                table: "goal_exercise_scores",
                column: "RegulationExerciseId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "club_exam_entry_exercise_scores");

            migrationBuilder.DropTable(
                name: "goal_exercise_scores");
        }
    }
}
