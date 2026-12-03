// ---------------------------------------------------------------------------
// Test fuer den Videoimport
//
// Ein Browser mit Videodekoder laesst sich hier nicht nachstellen. Geprueft
// wird deshalb das, was ohne Video pruefbar ist und erfahrungsgemaess schief
// geht: die Glosse aus dem Dateinamen, die Dateiauswahl, und dass eine
// abgetastete Videosequenz dieselben Ergebnisse liefert wie eine
// Live-Aufnahme - CSV-Zeile, Tensor und Vorlage.
//
// Start:  node import_test.mjs
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(hier, 'index.html'), 'utf8');
const js = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

function holFn(name) {
  const i = js.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`Funktion ${name} nicht gefunden`);
  let tiefe = 0;
  for (let k = js.indexOf('{', i); k < js.length; k++) {
    if (js[k] === '{') tiefe++;
    else if (js[k] === '}') { tiefe--; if (tiefe === 0) return js.slice(i, k + 1); }
  }
  throw new Error(`Ende von ${name} nicht gefunden`);
}
const holZeile = m => {
  const t = js.match(m);
  if (!t) throw new Error(`Zeile nicht gefunden: ${m}`);
  return t[0];
};

const M = new Function(`
  const HAND_PTS = 21, POSE_PTS = 33, FACE_PTS = 478;
  ${holZeile(/^const P_LH = .*$/m)}
  ${holZeile(/^const SCHULTER_MIN = .*$/m)}
  ${holZeile(/^const POSE_VERGLEICH = \[[^\]]*\];/m)}
  ${holZeile(/^const SEQ_FRAMES = .*$/m)}
  ${holZeile(/^const DIM = .*$/m)}
  ${holZeile(/^const T_FRAMES = .*$/m)}
  ${holZeile(/^const T_POSE_PTS = .*$/m)}
  ${holZeile(/^const T_LH = .*$/m)}
  ${holZeile(/^const T_POSE = .*$/m)}
  ${holZeile(/^const T_HAND_WERTE = .*$/m)}
  ${holZeile(/^const T_DIM = .*$/m)}
  ${holZeile(/^const T_GESAMT = .*$/m)}
  ${holZeile(/^const MAX_BILDER = .*$/m)}
  ${holFn('glosseAusName')}
  ${holFn('flach')}
  ${holFn('normFrame')}
  ${holFn('aufFesteLaenge')}
  ${holFn('abstand')}
  ${holFn('tensorFrame')}
  ${holFn('tensorSequenz')}
  ${holFn('tensorObjekt')}
  ${holFn('pruefeTensor')}
  return { MAX_BILDER, glosseAusName, flach, aufFesteLaenge, abstand,
           tensorObjekt, pruefeTensor, SEQ_FRAMES, DIM };
`)();

// nurVideos haengt an File-Objekten, deshalb hier mit Attrappen nachgebaut
const nurVideos = new Function('liste', `
  return ${holZeile(/\[\.\.\.liste\]\.filter\(f =>[\s\S]*?\);/m).replace(/^.*?return /, '').replace(/;$/, '')};
`.replace('return return', 'return'));

let fehler = 0;
const pruef = (name, ist, soll) => {
  const ok = Object.is(ist, soll);
  if (!ok) fehler++;
  console.log(`${ok ? 'OK  ' : 'FEHL'}  ${name}: ${JSON.stringify(ist)}${ok ? '' : '   erwartet: ' + JSON.stringify(soll)}`);
};
const wahr = (name, b, zusatz = "") => pruef(name + (zusatz ? ` (${zusatz})` : ""), !!b, true);

// =================================================== Glosse aus Dateiname
console.log("--- Glosse aus dem Dateinamen ---");
// Regel: alles vor dem LETZTEN Unterstrich, aber nur wenn dahinter eine
// reine Zahl steht. Sonst der ganze Name.
const faelle = [
  ["anleitung_001.mp4", "ANLEITUNG"],
  ["prinz-charles_002.mp4", "PRINZ-CHARLES"],
  ["06-15_002.mp4", "06-15"],             // Name aus Ziffern bleibt erhalten
  ["DANKE_17.mp4", "DANKE"],              // Nummer muss nicht dreistellig sein
  ["JA.mp4", "JA"],                       // kein Unterstrich
  ["GUTEN_MORGEN_003.mp4", "GUTEN_MORGEN"], // nur der Zahlenteil faellt weg
  ["GUTEN_MORGEN.mp4", "GUTEN_MORGEN"],   // hinten keine Zahl: alles bleibt
  ["hallo_001.webm", "HALLO"],            // Grossschreibung wie im Live-Modus
  ["  ABEND_2.mov", "ABEND"],
  ["WARTEN.ZIMMER.mp4", "WARTEN.ZIMMER"], // nur die letzte Endung faellt weg
  // nur .mp4 faellt weg, danach steht hinter dem letzten Unterstrich
  // "001.final" - keine reine Zahl, also bleibt der ganze Name
  ["ESSEN_001.final.mp4", "ESSEN_001.FINAL"],
  ["_001.mp4", "_001"],                   // kein Name davor: ganzer Name
  ["TEIL_2_003.mp4", "TEIL_2"],
  ["SCHULE", "SCHULE"]                    // ganz ohne Endung
];
for (const [name, soll] of faelle) pruef(`"${name}"`, M.glosseAusName(name), soll);

// Gegen die echten Dateien aus dem Videoordner, falls vorhanden
const videoOrdner = path.join(hier, '..', 'Videos', 'diplom_komprimiert',
                              'diplom', 'Video_gebaerden');
if (fs.existsSync(videoOrdner)) {
  const dateien = fs.readdirSync(videoOrdner)
    .filter(n => /\.(mp4|webm|mov|m4v|avi|mkv|ogv)$/i.test(n));
  const glossen = dateien.map(n => M.glosseAusName(n));
  console.log(`\n      ${dateien.length} echte Videodateien geprüft`);
  pruef("keine leere Glosse", glossen.filter(g => !g).length, 0);
  pruef("keine Glosse endet auf _Zahl",
        glossen.filter(g => /_\d+$/.test(g)).length, 0);
  pruef("keine Glosse enthält noch eine Dateiendung",
        glossen.filter(g => /\.(MP4|WEBM|MOV)$/i.test(g)).length, 0);
  const doppelt = glossen.filter((g, i) => glossen.indexOf(g) !== i);
  console.log(`      Glossen: ${[...new Set(glossen)].sort().join(", ")}`);
  console.log(`      davon mehrfach: ${doppelt.length ? [...new Set(doppelt)].join(", ") : "keine"}`);
} else {
  console.log("\n      (Videoordner nicht gefunden, echte Dateinamen übersprungen)");
}

console.log("\n--- Dateiauswahl ---");
const d = (name, type = "") => ({ name, type });
const gewaehlt = nurVideos([
  d("HALLO_001.mp4", "video/mp4"),
  d("DANKE_002.webm", "video/webm"),
  d("NOTIZEN.txt", "text/plain"),
  d("BILD.png", "image/png"),
  d("ALT_003.MOV", ""),                   // Typ leer, Endung entscheidet
  d("TABELLE.csv", "text/csv")
]).map(f => f.name);
pruef("nur Videos übernommen", gewaehlt.join(","), "HALLO_001.mp4,DANKE_002.webm,ALT_003.MOV");

// =================================================== erfundene Videosequenz
const P = (x, y, z = 0) => ({ x, y, z });
function koerper(cx, cy, s, handRechts) {
  const k = Array.from({ length: 33 }, () => P(0, 0, 0));
  for (let i = 0; i <= 10; i++) k[i] = P(cx + (i - 5) * 0.02 * s, cy - 0.9 * s);
  k[11] = P(cx - s / 2, cy);  k[12] = P(cx + s / 2, cy);
  k[13] = P(cx - 0.7 * s, cy + 0.6 * s); k[14] = P(cx + 0.7 * s, cy + 0.6 * s);
  k[15] = P(cx - 0.6 * s, cy + 1.2 * s); k[16] = handRechts;
  k[23] = P(cx - 0.4 * s, cy + 2.0 * s); k[24] = P(cx + 0.4 * s, cy + 2.0 * s);
  return k;
}
const hand = (w, s) => Array.from({ length: 21 }, (_, i) => i === 0 ? P(w.x, w.y)
  : P(w.x + Math.cos(i) * 0.09 * s, w.y + Math.sin(i) * 0.09 * s));

// So tastet videoAuslesen ab: n gleichmaessige Positionen ueber die Dauer,
// t_ms ist die Position im Video
function videoSequenz(dauerSek, rate, cx = .5, cy = .4, s = .25) {
  const anzahl = Math.max(2, Math.min(M.MAX_BILDER, Math.round(dauerSek * rate)));
  const schritt = dauerSek / (anzahl - 1);
  const frames = [], stempel = [];
  for (let i = 0; i < anzahl; i++) {
    const t = Math.min(dauerSek - 1e-3, i * schritt);
    const anteil = t / dauerSek;
    const wr = P(cx + 0.6 * s, cy + 1.2 * s - anteil * 1.8 * s);
    frames.push(M.flach([null, hand(wr, s)], koerper(cx, cy, s, wr), null));
    stempel.push(t * 1000);
  }
  return { frames, stempel, anzahl };
}

console.log("\n--- Abtastung ---");
for (const [dauer, rate, sollAnzahl] of [[2, 30, 60], [2, 15, 30], [0.5, 30, 15], [10, 30, 150]]) {
  const v = videoSequenz(dauer, rate);
  pruef(`${dauer} s bei ${rate} fps`, v.anzahl, sollAnzahl);
}
wahr("Obergrenze greift bei langen Videos", videoSequenz(60, 30).anzahl === M.MAX_BILDER,
  `${M.MAX_BILDER} Bilder`);

console.log("\n--- Dasselbe Ergebnis wie live ---");
const v = videoSequenz(2, 30);
const n = v.stempel.length;
const dauer = v.stempel[n - 1] / 1000;
const fps = (n - 1) / dauer;
console.log(`      ${n} Bilder, ${dauer.toFixed(3)} s, ${fps.toFixed(1)} fps`);

// Tensor
const LIZENZ = "equalizent ST GmbH / Hands Up, CC BY-SA";
const o = M.tensorObjekt({ glosse: "HALLO", nr: 1, frames: v.frames, stempel: v.stempel,
                           quelle: "hallo_001.mp4", lizenz: LIZENZ });
wahr("Tensor entsteht", o !== null);
pruef("Tensor hat 5370 Werte", o.data.length, 5370);
pruef("Tensor-Prüfung ohne Befund", M.pruefeTensor(o).length, 0);
pruef("Glosse im Tensor", o.glosse, "HALLO");
pruef("Quelle im Tensor", o.quelle, "hallo_001.mp4");
pruef("Lizenz im Tensor", o.lizenz, LIZENZ);

// Vorlage
const seq = M.aufFesteLaenge(v.frames, v.stempel);
wahr("Vorlage entsteht", seq !== null);
pruef("Vorlagenlänge", seq.length, M.SEQ_FRAMES * M.DIM);

// Importiertes Video gegen eine live aufgenommene Sequenz derselben Gebaerde:
// andere Bildrate, andere Position im Bild, andere Entfernung
const live = videoSequenz(2, 11, 0.24, 0.63, 0.17);
const liveSeq = M.aufFesteLaenge(live.frames, live.stempel);
const d1 = M.abstand(seq, liveSeq);
console.log(`      Abstand Video (30 fps, mittig) zu Live (11 fps, verschoben): ${d1.toFixed(5)}`);
wahr("Import und Live liefern dieselbe Gebärde", d1 < 0.01);

const liveTensor = M.tensorObjekt({ glosse: "HALLO", nr: 2, frames: live.frames, stempel: live.stempel });
let maxT = 0;
for (let i = 0; i < 5370; i++) maxT = Math.max(maxT, Math.abs(o.data[i] - liveTensor.data[i]));
console.log(`      max. Abweichung im Tensor: ${maxT.toFixed(5)}`);
wahr("Tensor stimmt zwischen Import und Live überein", maxT < 0.02);

console.log("\n--- Video ohne Hände ---");
const ohne = { frames: [], stempel: [] };
for (let i = 0; i < 30; i++) {
  ohne.frames.push(M.flach([null, null], koerper(.5, .4, .25, P(.65, .7)), null));
  ohne.stempel.push(i * 66);
}
const handFrames = ohne.frames.filter(f => !(f[0] === 0 && f[1] === 0 && f[63] === 0 && f[64] === 0)).length;
pruef("kein einziger Frame mit Hand", handFrames, 0);
console.log("      -> der Import überspringt solche Videos mit „keine Hände gefunden“");

console.log("\n--- Video ohne Körper ---");
const keinKoerper = { frames: [], stempel: [] };
for (let i = 0; i < 20; i++) {
  keinKoerper.frames.push(M.flach([null, hand(P(.6, .5), .25)], null, null));
  keinKoerper.stempel.push(i * 66);
}
pruef("keine Vorlage ohne Körper", M.aufFesteLaenge(keinKoerper.frames, keinKoerper.stempel), null);
pruef("kein Tensor ohne Körper",
  M.tensorObjekt({ glosse: "X", nr: 1, frames: keinKoerper.frames, stempel: keinKoerper.stempel }), null);
console.log("      -> landet trotzdem in der CSV, wird aber als „kein Körper erkannt“ gemeldet");

console.log(fehler ? `\n${fehler} FEHLER` : "\nAlle Pruefungen bestanden");
process.exit(fehler ? 1 : 0);
