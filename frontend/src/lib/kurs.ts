import { api } from "@/lib/api";
import { TEXTLAENGE } from "@/lib/textlaengen";
import type { MyGroupMembership } from "@/lib/types";

/**
 * Persönlicher Link einer Kursanmeldung (Adresse /kurs/{code}): Die Trainer:in gibt ihn einer angemeldeten Person,
 * die damit Mitglied der Gruppe wird. Der Code hat dieselbe Form wie der Einladungscode eines Vereins
 * (siehe einladung.ts) und ist ein Geheimnis wie dieser.
 */

/** Die Adresse, die in den QR-Code und in den Link kommt. */
export function kursUrl(origin: string, code: string): string {
  return `${origin}/kurs/${code}`;
}

/** Was aus der Anmeldung in "Hund anlegen" vorbelegt wird (Rufname, Rasse, Wurftag). */
export type HundVorbelegung = { name: string; rasse: string; geboren: string };

const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Die Adresse der Hundeliste mit offenem, vorbelegtem Formular. Gespeichert wird erst beim Speichern. */
export function hundVorbelegungUrl(hund: { name: string; breed: string; birthDate: string }): string {
  const q = new URLSearchParams({ name: hund.name, rasse: hund.breed, geboren: hund.birthDate });
  return `/dogs?${q.toString()}`;
}

/**
 * Die Vorbelegung aus den Adressparametern, oder null, wenn kein (brauchbarer) Name dabei ist.
 * Die Werte kommen aus der Adresszeile: nur Text in den erwarteten Längen, der Wurftag nur als Kalendertag.
 */
export function hundVorbelegung(suche: string): HundVorbelegung | null {
  const p = new URLSearchParams(suche);
  const name = (p.get("name") ?? "").trim().slice(0, TEXTLAENGE.hundename);
  if (name === "") return null;
  const geboren = p.get("geboren") ?? "";
  return {
    name,
    rasse: (p.get("rasse") ?? "").trim().slice(0, TEXTLAENGE.hundeRasse),
    geboren: TAG.test(geboren) ? geboren : "",
  };
}

/** Die Vereine, in denen jemand aktives Mitglied einer Gruppe ist (Kursteilnehmende gehören nicht zwingend zum Verein). */
export function vereineAusGruppen(gruppen: MyGroupMembership[]): { id: string; name: string }[] {
  const jeId = new Map<string, string>();
  for (const g of gruppen) if (!g.isInvitation && g.clubId && g.clubName) jeId.set(g.clubId, g.clubName);
  return [...jeId].map(([id, name]) => ({ id, name }));
}

/** Wie vereineAusGruppen, mit Abruf; ein Fehler heißt "keine zusätzlichen Vereine". */
export async function ladeVereineUeberGruppen(): Promise<{ id: string; name: string }[]> {
  try {
    return vereineAusGruppen(await api.get<MyGroupMembership[]>("/api/groups/memberships"));
  } catch {
    return [];
  }
}
