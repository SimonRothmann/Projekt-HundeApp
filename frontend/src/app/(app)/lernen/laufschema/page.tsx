import { LaufschemaListe } from "@/components/laufschema/laufschema-seite";
import { LaufschemaUeberschrift } from "@/components/laufschema/laufschema-ueberschrift";

/** Die Laufschemata in der App (öffentliche Fassung: /laufschema). */
export default function LernenLaufschemaPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-6">
      <LaufschemaUeberschrift />
      <LaufschemaListe basis="/lernen/laufschema" />
    </div>
  );
}
