/** Stand der Einrichtung eines Vereins - Spiegel von Application/Community/ClubSetupDto (GET api/clubs/{id}/einrichtung). */
export type VereinEinrichtung = {
  beschreibung: boolean;
  gruppe: boolean;
  trainerin: boolean;
  mitglieder: boolean;
  mitgliederliste: boolean;
  termin: boolean;
  arbeitsstundenSoll: boolean;
  oeffentlicheSeite: boolean;
};

/** Ein Schritt der Checkliste: Schritte sind eine Zeile in dieser Liste. */
export type EinrichtungsSchritt = {
  id: keyof VereinEinrichtung;
  erledigt: boolean;
  /** Freiwillig: zählt weder zum Fortschritt noch zu "fertig". */
  optional?: boolean;
};

export function einrichtungsSchritte(stand: VereinEinrichtung): EinrichtungsSchritt[] {
  return [
    { id: "beschreibung", erledigt: stand.beschreibung },
    { id: "gruppe", erledigt: stand.gruppe },
    { id: "trainerin", erledigt: stand.trainerin },
    { id: "mitglieder", erledigt: stand.mitglieder },
    { id: "mitgliederliste", erledigt: stand.mitgliederliste },
    { id: "termin", erledigt: stand.termin },
    { id: "arbeitsstundenSoll", erledigt: stand.arbeitsstundenSoll, optional: true },
    { id: "oeffentlicheSeite", erledigt: stand.oeffentlicheSeite, optional: true },
  ];
}

/** "4 von 6": nur die Pflichtschritte. */
export function einrichtungsFortschritt(schritte: EinrichtungsSchritt[]): { erledigt: number; gesamt: number; fertig: boolean } {
  const pflicht = schritte.filter((s) => !s.optional);
  const erledigt = pflicht.filter((s) => s.erledigt).length;
  return { erledigt, gesamt: pflicht.length, fertig: erledigt === pflicht.length };
}

/** Das Gerät merkt sich das Ausblenden je Verein. */
export function einrichtungAusgeblendetSchluessel(clubId: string): string {
  return `dogity_einrichtung_ausgeblendet_${clubId}`;
}
