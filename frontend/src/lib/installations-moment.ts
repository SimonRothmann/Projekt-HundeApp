const EREIGNIS = "dogity:gespeichert";

/**
 * Ein Training oder eine Fährte steht im Tagebuch. Erst jetzt bietet Dogity das Installieren an (pwa-install-prompt):
 * Wer die Seite nur ansieht, wird nicht gefragt. Ein Ereignis statt eines Merkers, damit nichts gespeichert werden muss.
 */
export function meldeGespeichert(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EREIGNIS));
}

export function beiGespeichert(tue: () => void): () => void {
  window.addEventListener(EREIGNIS, tue);
  return () => window.removeEventListener(EREIGNIS, tue);
}
