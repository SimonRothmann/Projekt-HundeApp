import { LaufschemaInhalt } from "@/components/laufschema/laufschema-seite";
import { LaufschemaKopf } from "@/components/laufschema/laufschema-kopf";
import { LAUFSCHEMA_SLUGS } from "@/lib/laufschema";

export const dynamicParams = false;
export function generateStaticParams() {
  return LAUFSCHEMA_SLUGS.map((slug) => ({ slug }));
}

export default async function LernenLaufschemaSeite({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-5">
      <LaufschemaKopf slug={slug} />
      <LaufschemaInhalt slug={slug} inApp />
    </div>
  );
}
