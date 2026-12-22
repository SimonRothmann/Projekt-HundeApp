import { api } from "@/lib/api";
import { getCachedData, setCachedData } from "@/lib/read-cache";

// GET mit Offline-Fallback: frische Daten laden und cachen; schlägt das
// Netz fehl (offline auf dem Hundeplatz), die zuletzt gesehene Version aus
// dem Read-Cache liefern. Wirft nur, wenn beides fehlschlägt.
export async function getWithCache<T>(path: string): Promise<T> {
  try {
    const fresh = await api.get<T>(path);
    await setCachedData(path, fresh);
    return fresh;
  } catch (err) {
    const cached = await getCachedData<T>(path);
    if (cached) return cached;
    throw err;
  }
}
