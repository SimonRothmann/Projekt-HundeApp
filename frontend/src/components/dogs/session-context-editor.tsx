"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { TrainingSession } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Clock, MapPin, Smile } from "lucide-react";
import { toast } from "sonner";
import { formatTemperature, weatherIcon, weatherLabel } from "@/lib/weather";
import { LocationTimeFields, type LocationValue } from "@/components/dogs/location-time-fields";
import { ConditionPicker, conditionLabel } from "@/components/dogs/condition-picker";

import { useSprache, useT } from "@/lib/i18n";
/**
 * Uhrzeit + Ort eines bereits erfassten Trainings nachträglich ändern.
 *
 * Die Eingabefelder selbst stecken in LocationTimeFields - dieselbe Eingabe
 * benutzt das Formular "Neues Training". Hier drumherum liegen nur die
 * eingeklappte Zusammenfassung (mit dem ermittelten Wetter) und das
 * Speichern.
 *
 * `darfBearbeiten` = false (fremder Eintrag aus Sicht einer betreuenden
 * Trainer:in): nur die Zusammenfassung, ohne Knopf zum Ändern.
 */
export function SessionContextEditor({
  session,
  onSaved,
  darfBearbeiten = true,
}: {
  session: TrainingSession;
  onSaved: () => Promise<void> | void;
  darfBearbeiten?: boolean;
}) {
  const t = useT();
  const sprache = useSprache();
  const [open, setOpen] = useState(false);
  // "HH:mm" fürs Zeit-Input; Backend liefert "HH:mm:ss".
  const [time, setTime] = useState(session.startTime?.slice(0, 5) ?? "");
  const [location, setLocation] = useState<LocationValue>({
    latitude: session.latitude,
    longitude: session.longitude,
    locationName: session.locationName ?? "",
  });
  const [condition, setCondition] = useState(session.condition);
  const [saving, setSaving] = useState(false);

  const wetterwort = weatherLabel(session.weatherCode);
  const weather =
    session.temperatureC != null
      ? `${weatherIcon(session.weatherCode)} ${formatTemperature(session.temperatureC, sprache)}${
          wetterwort ? ` · ${t(wetterwort)}` : ""
        }`
      : null;

  /**
   * Formular beim Öffnen frisch aus der Trainingseinheit füllen.
   *
   * Zwingend nötig, weil die Hundeseite erst aus dem Lesecache rendert und
   * die Netzantwort nachreicht: useState übernimmt den Wert nur beim ersten
   * Rendern, das Formular hinge sonst auf dem Stand von vorhin. Wer dann
   * speichert, schreibt den veralteten Ort zurück und überschreibt eine
   * neuere Eingabe. Im Handler statt im Effekt, damit nichts überschrieben
   * wird, während jemand tippt.
   */
  function openEditor() {
    setTime(session.startTime?.slice(0, 5) ?? "");
    setLocation({
      latitude: session.latitude,
      longitude: session.longitude,
      locationName: session.locationName ?? "",
    });
    setCondition(session.condition);
    setOpen(true);
  }

  async function save() {
    setSaving(true);
    try {
      await api.put(`/api/trainings/${session.id}/context`, {
        // Backend erwartet TimeOnly; leer = nicht gesetzt.
        startTime: time ? `${time}:00` : null,
        latitude: location.latitude,
        longitude: location.longitude,
        locationName: location.locationName.trim() || null,
        condition,
      });
      toast.success(t("Gespeichert – Wetter wird ermittelt."));
      setOpen(false);
      await onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Konnte nicht gespeichert werden."));
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    // Ohne Recht zum Ändern und ohne Angaben gibt es nichts zu zeigen.
    if (!darfBearbeiten && !weather && !session.startTime && !session.locationName && conditionLabel(session.condition) == null) {
      return null;
    }
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {weather && <span className="font-medium text-foreground">{weather}</span>}
        {session.startTime && (
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {session.startTime.slice(0, 5)}
          </span>
        )}
        {session.locationName && (
          <span className="flex items-center gap-1 [overflow-wrap:anywhere]">
            <MapPin className="size-3" />
            {session.locationName}
          </span>
        )}
        {conditionLabel(session.condition) && (
          <span className="flex items-center gap-1">
            <Smile className="size-3" />
            {t(conditionLabel(session.condition)!)}
          </span>
        )}
        {/* Ohne Rahmen, aber mit Symbol und in der Akzentfarbe: Grau und ohne
            Symbol sah "Ort, Zeit & Verfassung" wie eine weitere Textzeile aus
            und nicht wie etwas, das man antippen kann. */}
        {darfBearbeiten && (
          <Button type="button" size="sm" variant="ghost" className="h-6 gap-1 px-2 text-xs text-primary-text" onClick={openEditor}>
            <MapPin className="size-3" />
            {/* Ausdrücklich gegen null geprüft: "motiviert" ist die 0, und die
                wäre in einer Wahrheitsprüfung falsch. */}
            {weather || session.condition != null ? t("Ändern") : t("Ort, Zeit & Verfassung")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-md border p-3">
      <LocationTimeFields
        idPrefix={session.id}
        time={time}
        onTimeChange={setTime}
        location={location}
        onLocationChange={setLocation}
      />

      <p className="text-xs text-muted-foreground">
{t("Mit Ort und Uhrzeit wird das Wetter automatisch ermittelt – auch für Trainings, die du nachträgst.")}
      </p>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("Verfassung")}</span>
        <ConditionPicker value={condition} onChange={setCondition} disabled={saving} />
      </div>

      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={saving} onClick={save}>
          {saving ? t("Speichert…") : t("Speichern")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
{t("Abbrechen")}
        </Button>
      </div>
    </div>
  );
}
