// ---------------------------------------------------------------------------
// Test fuer den Vorlagenvergleich des Aufnahme-Tools
//
// Prueft die Rechenschritte aus index.html gegen erfundene Gebaerden -
// ohne Kamera, ohne Browser. Geprueft wird vor allem, ob die Normalisierung
// wirklich das leistet, was sie soll:
//   * egal, wo im Bild jemand steht   (Verschiebung)
//   * egal, wie weit er weg ist       (Groesse)
//   * egal, wie schnell der Rechner   (Framezahl)
// und ob zwei verschiedene Gebaerden dann noch auseinandergehalten werden.
//
// Start:  node erkennung_test.mjs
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
function holZeile(muster) {
  const m = js.match(muster);
  if (!m) throw new Error(`Zeile nicht gefunden: ${muster}`);
  return m[0];
}

const M = new Function(`
  const HAND_PTS = 21, POSE_PTS = 33, FACE_PTS = 478;
  ${holZeile(/^const POSE_VERGLEICH = \[[^\]]*\];/m)}
  ${holZeile(/^const P_LH = .*$/m)}
  ${holZeile(/^const SEQ_FRAMES = .*$/m)}
  ${holZeile(/^const SCHULTER_MIN = .*$/m)}
  ${holZeile(/^const DIM = .*$/m)}
  let vorlagen = [];
  ${holFn('flach')}
  ${holFn('normFrame')}
  ${holFn('aufFesteLaenge')}
  ${holFn('abstand')}
  ${holFn('vorlagenAbstaende')}
  return { HAND_PTS, POSE_VERGLEICH, SEQ_FRAMES, DIM,
           flach, normFrame, aufFesteLaenge, abstand, vorlagenAbstaende,
           setzeVorlagen: v => { vorlagen = v; } };
`)();

let fehler = 0;
const pruef = (name, ist, soll) => {
  const ok = Object.is(ist, soll);
  if (!ok) fehler++;
  console.log(`${ok ? 'OK  ' : 'FEHL'}  ${name}: ${ist}${ok ? '' : '   erwartet: ' + soll}`);
};
const pruefWahr = (name, b, zusatz = "") => pruef(name + (zusatz ? ` (${zusatz})` : ""), !!b, true);

// =================================================== erfundene Gebaerden
const P = (x, y, z = 0) => ({ x, y, z });

// Oberkoerper um die Schultermitte (cx, cy) mit Schulterbreite s
function koerper(cx, cy, s, rechteHand) {
  const k = Array.from({ length: 33 }, () => P(0, 0, 0));
  k[0]  = P(cx, cy - 0.90 * s);                 // Nase
  k[11] = P(cx - s / 2, cy);                    // linke Schulter
  k[12] = P(cx + s / 2, cy);                    // rechte Schulter
  k[13] = P(cx - 0.70 * s, cy + 0.60 * s);      // linker Ellbogen
  k[14] = P(cx + 0.70 * s, cy + 0.60 * s);      // rechter Ellbogen
  k[15] = P(cx - 0.60 * s, cy + 1.20 * s);      // linkes Handgelenk
  k[16] = rechteHand;                           // rechtes Handgelenk
  k[23] = P(cx - 0.40 * s, cy + 2.00 * s);      // linke Huefte
  k[24] = P(cx + 0.40 * s, cy + 2.00 * s);      // rechte Huefte
  return k;
}

// 21 Handpunkte: 0 ist das Handgelenk, der Rest liegt sternfoermig darum
function hand(w, s, form) {
  return Array.from({ length: 21 }, (_, i) => i === 0 ? P(w.x, w.y)
    : P(w.x + Math.cos(i * form) * 0.09 * s, w.y + Math.sin(i * form) * 0.09 * s));
}

// Gebaerde A: rechte Hand von der Huefte zum Kinn
// Gebaerde B: rechte Hand waagrecht nach aussen
function gebaerde(art, t, cx, cy, s) {
  const w = art === "A"
    ? P(cx + 0.60 * s, cy + 1.20 * s - t * 1.80 * s)
    : P(cx + 0.30 * s + t * 1.20 * s, cy + 0.50 * s);
  const form = art === "A" ? 1.0 : 2.1;
  return M.flach([null, hand(w, s, form)], koerper(cx, cy, s, w), null);
}

// Eine ganze Aufnahme: n Frames ueber dauerMs, optional ungleichmaessig
function sequenz(art, n, dauerMs, cx = 0.5, cy = 0.4, s = 0.25, jitter = 0) {
  const frames = [], stempel = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    frames.push(gebaerde(art, t, cx, cy, s));
    const schwank = jitter ? Math.sin(i * 2.7) * jitter : 0;
    stempel.push(Math.max(0, t * dauerMs + schwank));
  }
  return { frames, stempel };
}
const seqVon = o => M.aufFesteLaenge(o.frames, o.stempel);
const maxAbw = (a, b) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};

// =================================================== Aufbau
console.log("--- Aufbau ---");
pruef("Werte je Frame (DIM)", M.DIM, 2 * 21 * 3 + 9 * 3);
pruef("DIM ist 153", M.DIM, 153);
pruef("Sequenzlaenge", M.SEQ_FRAMES, 30);
pruef("Koerperpunkte im Vergleich", M.POSE_VERGLEICH.length, 9);
pruefWahr("keine Beinpunkte im Vergleich",
  M.POSE_VERGLEICH.every(i => i <= 24));
pruef("Rohframe hat 1659 Werte", M.flach([null, null], null, null).length, 1659);

console.log("\n--- Ohne Koerper kein Bezug ---");
pruef("leerer Frame ergibt null", M.normFrame(M.flach([null, null], null, null)), null);
pruefWahr("Frame mit Koerper ergibt Werte",
  M.normFrame(gebaerde("A", 0.5, .5, .4, .25)) instanceof Float32Array);
pruef("Sequenz ohne Koerper ergibt null",
  M.aufFesteLaenge([M.flach([null, null], null, null)], [0]), null);

console.log("\n--- Laenge normieren ---");
const a30 = seqVon(sequenz("A", 30, 2000));
pruef("Ergebnislaenge", a30.length, 30 * M.DIM);
const a7  = seqVon(sequenz("A",  7, 2000));
const a40 = seqVon(sequenz("A", 40, 2000));
pruef("7 Frames ergeben auch 30", a7.length, 30 * M.DIM);
pruef("40 Frames ergeben auch 30", a40.length, 30 * M.DIM);
console.log(`      Abstand 7 vs 40 Frames derselben Gebärde: ${M.abstand(a7, a40).toFixed(4)}`);
pruefWahr("unterschiedliche Framezahl kaum Abstand", M.abstand(a7, a40) < 0.02);

// 8 fps gegen 30 fps bei gleicher Dauer - der Fall aus der Praxis
const langsam = seqVon(sequenz("A", 16, 2000, .5, .4, .25, 12));
const schnell = seqVon(sequenz("A", 60, 2000));
console.log(`      Abstand 8 fps vs 30 fps (mit Schwankung): ${M.abstand(langsam, schnell).toFixed(4)}`);
pruefWahr("langsamer Rechner liefert dieselbe Sequenz",
  M.abstand(langsam, schnell) < 0.03);

console.log("\n--- Position und Entfernung ---");
const mitte   = seqVon(sequenz("A", 30, 2000, 0.50, 0.40, 0.25));
const verrutscht = seqVon(sequenz("A", 30, 2000, 0.18, 0.72, 0.25));
const naeher  = seqVon(sequenz("A", 30, 2000, 0.50, 0.40, 0.46));
const beides  = seqVon(sequenz("A", 30, 2000, 0.22, 0.65, 0.11));
console.log(`      max. Einzelabweichung verschoben: ${maxAbw(mitte, verrutscht).toExponential(1)}`);
console.log(`      max. Einzelabweichung skaliert:   ${maxAbw(mitte, naeher).toExponential(1)}`);
console.log(`      max. Einzelabweichung beides:     ${maxAbw(mitte, beides).toExponential(1)}`);
pruefWahr("woanders im Bild = gleiche Sequenz", maxAbw(mitte, verrutscht) < 1e-5);
pruefWahr("näher an der Kamera = gleiche Sequenz", maxAbw(mitte, naeher) < 1e-5);
pruefWahr("beides zugleich = gleiche Sequenz", maxAbw(mitte, beides) < 1e-5);

console.log("\n--- Abstand ---");
pruef("Abstand zu sich selbst", M.abstand(mitte, mitte), 0);
const bSeq = seqVon(sequenz("B", 30, 2000));
const dAA = M.abstand(mitte, a7), dAB = M.abstand(mitte, bSeq);
console.log(`      A gegen A: ${dAA.toFixed(4)}`);
console.log(`      A gegen B: ${dAB.toFixed(4)}`);
pruefWahr("fremde Gebärde ist deutlich weiter weg", dAB > dAA * 10);

// Zwei Gebaerden, verschieden aufgenommen - trennt es noch?
const aFremd = seqVon(sequenz("A", 11, 2300, 0.30, 0.55, 0.19, 9));
const bFremd = seqVon(sequenz("B", 44, 1700, 0.70, 0.33, 0.31, 5));
console.log(`      A(11 Frames, verschoben) gegen Vorlage A: ${M.abstand(aFremd, mitte).toFixed(4)}`);
console.log(`      A(11 Frames, verschoben) gegen Vorlage B: ${M.abstand(aFremd, bSeq).toFixed(4)}`);
pruefWahr("A wird A zugeordnet", M.abstand(aFremd, mitte) < M.abstand(aFremd, bSeq));
pruefWahr("B wird B zugeordnet", M.abstand(bFremd, bSeq) < M.abstand(bFremd, mitte));

console.log("\n--- Prozentumrechnung ---");
// prozent() liest die Empfindlichkeit aus der Oberflaeche, deshalb hier
// dieselbe Formel mit dem Standardwert 0.5
const proz = (d, skala = 0.5) => 100 * Math.exp(-d / skala);
pruef("Abstand 0 ergibt 100 %", Math.round(proz(0)), 100);
pruefWahr("kleiner Abstand ergibt mehr Prozent als grosser", proz(0.1) > proz(0.8));
console.log(`      Abstand 0.00 -> ${proz(0).toFixed(0)} %`);
console.log(`      Abstand 0.10 -> ${proz(0.1).toFixed(0)} %`);
console.log(`      Abstand 0.25 -> ${proz(0.25).toFixed(0)} %`);
console.log(`      Abstand 0.50 -> ${proz(0.5).toFixed(0)} %   (Grenze 60 % liegt bei 0.255)`);
console.log(`      Abstand 1.00 -> ${proz(1).toFixed(0)} %`);
console.log(`      gemessen: A gegen A ${proz(dAA).toFixed(0)} %, ` +
            `A gegen B ${proz(dAB).toFixed(0)} %`);

console.log("\n--- Empfindlichkeit aus Vorlagen messen ---");
// Ein Bestand wie nach einer echten Aufnahmerunde: zwei Glossen, je drei
// Vorlagen, jede etwas anders ausgefuehrt und aus anderer Entfernung
const bestand = [];
for (const [art, glosse] of [["A", "HOCH"], ["B", "SEITE"]]) {
  const stellen = [[0.50, 0.40, 0.25], [0.32, 0.55, 0.18], [0.66, 0.35, 0.31]];
  stellen.forEach(([cx, cy, s], i) => {
    const o = sequenz(art, 14 + i * 9, 1800 + i * 400, cx, cy, s, 6);
    bestand.push({ glosse, nr: i + 1, seq: Array.from(seqVon(o), v => +v.toFixed(3)) });
  });
}
M.setzeVorlagen(bestand);
const ab = M.vorlagenAbstaende();
console.log(`      gleiche Glosse:  ${ab.innen.toFixed(4)}  (${ab.nInnen} Paare)`);
console.log(`      andere Glosse:   ${ab.aussen.toFixed(4)}  (${ab.nAussen} Paare)`);
pruef("Paare gleiche Glosse", ab.nInnen, 6);
pruef("Paare andere Glosse", ab.nAussen, 9);
pruefWahr("gleiche Glosse liegt näher beieinander", ab.aussen > ab.innen);

const grenze = (ab.innen + ab.aussen) / 2;
const skala = grenze / Math.log(100 / 60);
console.log(`      Grenze bei Abstand ${grenze.toFixed(4)} -> Empfindlichkeit ${skala.toFixed(3)}`);
pruef("Grenzabstand ergibt 60 %", Math.round(proz(grenze, skala)), 60);
pruefWahr("gleiche Glosse landet über 60 %", proz(ab.innen, skala) > 60,
  `${proz(ab.innen, skala).toFixed(0)} %`);
pruefWahr("andere Glosse landet unter 60 %", proz(ab.aussen, skala) < 60,
  `${proz(ab.aussen, skala).toFixed(0)} %`);

console.log(fehler ? `\n${fehler} FEHLER` : "\nAlle Pruefungen bestanden");
process.exit(fehler ? 1 : 0);
