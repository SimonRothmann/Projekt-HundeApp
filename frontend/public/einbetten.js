// Passt die Höhe eingebetteter Dogity-Vereinsseiten an ihren Inhalt an. Wird von der Vereins-Webseite geladen:
//   <script src="https://<dogity>/einbetten.js" async></script>
// Hört nur auf Nachrichten, deren Herkunft die Adresse dieses Skripts ist, und ändert nur iframes, die auf
// <Herkunft>/einbetten/ zeigen. Kein Cookie, kein Speicher, keine Anfrage.
(function () {
  // Herkunft + Nachricht -> Höhe in Pixel (oder null, wenn die Nachricht nicht beachtet werden soll).
  function hoeheAusNachricht(herkunft, ereignisHerkunft, daten) {
    if (ereignisHerkunft !== herkunft) return null;
    if (!daten || daten.dogity !== "hoehe") return null;
    var h = daten.hoehe;
    if (typeof h !== "number" || !isFinite(h) || h < 50 || h > 20000) return null;
    return Math.ceil(h);
  }

  function istDogityFrame(herkunft, src) {
    return typeof src === "string" && src.indexOf(herkunft + "/einbetten/") === 0;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { hoeheAusNachricht: hoeheAusNachricht, istDogityFrame: istDogityFrame };
  }
  if (typeof window === "undefined" || !document.currentScript) return;

  var herkunft = new URL(document.currentScript.src).origin;
  window.addEventListener("message", function (e) {
    var hoehe = hoeheAusNachricht(herkunft, e.origin, e.data);
    if (hoehe === null) return;
    var frames = document.getElementsByTagName("iframe");
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow === e.source && istDogityFrame(herkunft, frames[i].src)) {
        frames[i].style.height = hoehe + "px";
        frames[i].removeAttribute("height");
      }
    }
  });
})();
