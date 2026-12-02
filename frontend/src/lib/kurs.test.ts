import { describe, expect, it } from "vitest";
import { hundVorbelegung, hundVorbelegungUrl, kursUrl, vereineAusGruppen } from "./kurs";
import type { MyGroupMembership } from "./types";

describe("kurs", () => {
  it("baut die Adresse des persönlichen Links", () => {
    expect(kursUrl("https://dogity.test", "abc")).toBe("https://dogity.test/kurs/abc");
  });

  it("gibt die Hundedaten über die Adresse weiter und liest sie zurück", () => {
    const url = hundVorbelegungUrl({ name: "Fiete & Co", breed: "Labrador Retriever", birthDate: "2026-09-01" });
    expect(hundVorbelegung(url.slice(url.indexOf("?")))).toEqual({ name: "Fiete & Co", rasse: "Labrador Retriever", geboren: "2026-09-01" });
  });

  it("ohne Namen gibt es keine Vorbelegung", () => {
    expect(hundVorbelegung("")).toBeNull();
    expect(hundVorbelegung("?rasse=Pudel")).toBeNull();
    expect(hundVorbelegung("?name=%20%20")).toBeNull();
  });

  it("übernimmt nur einen Kalendertag als Wurftag und kürzt zu lange Texte", () => {
    expect(hundVorbelegung("?name=Bella&geboren=gestern")?.geboren).toBe("");
    expect(hundVorbelegung(`?name=${"x".repeat(500)}`)?.name.length).toBe(100);
  });

  it("leitet Vereine aus aktiven Gruppenmitgliedschaften ab, ohne Einladungen und vereinsfreie Gruppen", () => {
    const g = (o: Partial<MyGroupMembership>): MyGroupMembership => ({
      groupId: "g", groupName: "G", clubName: "Nord", trainerName: null, isInvitation: false, since: "", asTrainer: false, clubId: "c1", ...o,
    });
    expect(vereineAusGruppen([g({}), g({ groupId: "h" }), g({ isInvitation: true, clubId: "c2", clubName: "Süd" }), g({ clubId: null, clubName: null })])).toEqual([
      { id: "c1", name: "Nord" },
    ]);
  });
});
