#!/usr/bin/env python3
"""Spricht die Ansagen der Laufschemata und packt sie in eine Datei (docs/LAUFSCHEMA.md).

Aufruf (piper mit der Stimme de_DE-thorsten-high, ffmpeg und faster-whisper nötig):

    python3 scripts/ansagen.py ~/piper-voices/de_DE-thorsten-high.onnx de-2

Die Texte kommen aus frontend/src/lib/ansagen.json ("text" je Clip): dort ändern oder ergänzen, dann neu
sprechen lassen. Jeder Clip wird sechsmal gesprochen, Whisper nimmt die Fassung, die es am besten versteht.
Der Name der Zieldatei muss bei jeder Änderung neu sein: Der Service Worker behält /ansagen/* für immer.
"""
import array
import difflib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from faster_whisper import WhisperModel

STIMME, NAME = sys.argv[1], sys.argv[2]
FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
VERZEICHNIS = FRONTEND / "src/lib/ansagen.json"
ZIEL = FRONTEND / f"public/ansagen/{NAME}.mp3"
RATE, FASSUNGEN = 22050, 6
ZAHLEN = "null eins zwei drei vier fünf sechs sieben acht neun zehn".split()
# Stille an beiden Enden weg (etwas Luft bleibt, sonst fehlt der weiche Anlaut), dann überall gleich laut.
STILLE = "silenceremove=start_periods=1:start_threshold=-46dB:start_silence={}"
FILTER = f"highpass=f=80,{STILLE.format(0.06)},areverse,{STILLE.format(0.09)},areverse,speechnorm=e=6:p=0.9,alimiter=limit=0.89"

if ZIEL.exists():
    sys.exit(f"{ZIEL.name} gibt es schon - neuen Namen nehmen (Service Worker).")


def gleich(text: str) -> str:
    text = re.sub(r"\b30\b", "dreißig", text.lower())
    text = re.sub(r"\b(\d|10)\b", lambda m: ZAHLEN[int(m[1])], text).replace("eine minute", "eineminute")
    return re.sub(r"\W", "", text)


texte = {k: c["text"] for k, c in sorted(json.loads(VERZEICHNIS.read_text())["clips"].items())}
with tempfile.TemporaryDirectory() as ordner:
    tmp = Path(ordner)

    def sprich(auftrag):
        clip, n = auftrag
        roh, fertig = tmp / f"{clip}.{n}.roh.wav", tmp / f"{clip}.{n}.wav"
        piper = ["piper", "-m", STIMME, "--length-scale", "1.12", "--noise-scale", "0.4", "--noise-w-scale", "0.6", "-f", roh]
        subprocess.run(piper, input=texte[clip].encode(), capture_output=True, check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", roh, "-af", "adelay=250:all=1,apad=pad_dur=0.35", "-ar", str(RATE), fertig], check=True)

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(sprich, [(clip, n) for clip in texte for n in range(FASSUNGEN)]))

    whisper = WhisperModel("small", device="cpu", compute_type="int8")
    spur, clips = array.array("h"), {}
    for clip, text in texte.items():
        beste = (0.0, tmp / f"{clip}.0.wav", "")
        for n in range(FASSUNGEN):
            datei = tmp / f"{clip}.{n}.wav"
            gehoert = " ".join(s.text.strip() for s in whisper.transcribe(str(datei), language="de")[0])
            treffer = difflib.SequenceMatcher(None, gleich(gehoert), gleich(text)).ratio()
            if treffer > beste[0]:
                beste = (treffer, datei, gehoert)
            if treffer == 1:
                break
        if beste[0] < 1:
            print(f"bitte anhören: {clip} | {text} | verstanden: {beste[2]}")
        glatt = tmp / "glatt.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", beste[1], "-af", FILTER, "-ar", str(RATE), "-ac", "1", glatt], check=True)
        with wave.open(str(glatt)) as w:
            ton = array.array("h", w.readframes(w.getnframes()))
        spur.extend([0] * (RATE // 4))
        clips[clip] = {"ab": round(len(spur) / RATE, 3), "laenge": round(len(ton) / RATE, 3), "text": text}
        spur.extend(ton)
    spur.extend([0] * (RATE // 3))

    ganz = tmp / "ganz.wav"
    with wave.open(str(ganz), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(spur.tobytes())
    mp3 = tmp / "ganz.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", ganz, "-c:a", "libmp3lame", "-b:a", "40k", mp3], check=True)
    shutil.copy(mp3, ZIEL)
    VERZEICHNIS.write_text(json.dumps({"datei": f"/ansagen/{NAME}.mp3", "clips": clips}, ensure_ascii=False, indent=2) + "\n")
    print(f"{len(clips)} Clips, {len(spur) / RATE:.0f} s, {ZIEL.stat().st_size} Bytes")
