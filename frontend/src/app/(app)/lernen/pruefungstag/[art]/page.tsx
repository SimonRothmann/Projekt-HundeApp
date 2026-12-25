import { PruefungstagSeite } from "@/components/laufschema/pruefungstag-seite";
import { PRUEFUNGSTAGE } from "@/lib/pruefungstag";

export const dynamicParams = false;
export function generateStaticParams() {
  return PRUEFUNGSTAGE.map(({ art }) => ({ art }));
}

export default async function LernenPruefungstagSeite({ params }: { params: Promise<{ art: string }> }) {
  const { art } = await params;
  return (
    <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col">
      <PruefungstagSeite art={art} inApp />
    </div>
  );
}
