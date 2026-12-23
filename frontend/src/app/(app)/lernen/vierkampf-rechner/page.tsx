import { VierkampfSeite } from "@/components/vierkampf/vierkampf-seite";

/** Der Vierkampf-Rechner in der App (öffentliche Fassung: /vierkampf-rechner). */
export default function LernenVierkampfPage() {
  return (
    <div className="mx-auto w-full max-w-2xl min-w-0">
      <VierkampfSeite inApp />
    </div>
  );
}
