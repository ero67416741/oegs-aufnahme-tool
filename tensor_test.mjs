// ---------------------------------------------------------------------------
// Test fuer den Tensor-Export [1, 30, 179] float32
//
// Nimmt die echten Funktionen aus index.html und prueft sie gegen
// erfundene Aufnahmen - ohne Kamera, ohne Browser. Geprueft wird das, was
// das Modell des Teamkollegen voraussetzt: Groesse, Reihenfolge, Flags,
// Nullregel bei fehlender Hand, und dass die Normalisierung unabhaengig von
// Position und Entfernung ist.
//
// Start:  node tensor_test.mjs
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
  ${holZeile(/^const T_FRAMES = .*$/m)}
  ${holZeile(/^const T_POSE_PTS = .*$/m)}
  ${holZeile(/^const T_LH = .*$/m)}
  ${holZeile(/^const T_POSE = .*$/m)}
  ${holZeile(/^const T_HAND_WERTE = .*$/m)}
  ${holZeile(/^const T_DIM = .*$/m)}
  ${holZeile(/^const T_GESAMT = .*$/m)}
  ${holFn('flach')}
  ${holFn('tensorFrame')}
  ${holFn('tensorSequenz')}
  ${holFn('tensorObjekt')}
  ${holFn('pruefeTensor')}
  return { T_FRAMES, T_DIM, T_GESAMT, T_LH, T_RH, T_POSE, T_FLAG_LH, T_FLAG_RH,
           T_HAND_WERTE, flach, tensorFrame, tensorSequenz, tensorObjekt,
           pruefeTensor };
`)();

let fehler = 0;
const pruef = (name, ist, soll) => {
  const ok = Object.is(ist, soll);
  if (!ok) fehler++;
  console.log(`${ok ? 'OK  ' : 'FEHL'}  ${name}: ${ist}${ok ? '' : '   erwartet: ' + soll}`);
};
const wahr = (name, b, zusatz = "") => pruef(name + (zusatz ? ` (${zusatz})` : ""), !!b, true);

// =================================================== erfundene Aufnahmen
const P = (x, y, z = 0) => ({ x, y, z });

function koerper(cx, cy, s, handRechts) {
  const k = Array.from({ length: 33 }, () => P(0, 0, 0));
  for (let i = 0; i <= 10; i++)                       // Kopfpunkte
    k[i] = P(cx + (i - 5) * 0.02 * s, cy - 0.9 * s + (i % 3) * 0.01 * s);
  k[11] = P(cx - s / 2, cy);                          // linke Schulter
  k[12] = P(cx + s / 2, cy);                          // rechte Schulter
  k[13] = P(cx - 0.70 * s, cy + 0.60 * s);
  k[14] = P(cx + 0.70 * s, cy + 0.60 * s);
  k[15] = P(cx - 0.60 * s, cy + 1.20 * s);
  k[16] = handRechts;
  k[23] = P(cx - 0.40 * s, cy + 2.00 * s);
  k[24] = P(cx + 0.40 * s, cy + 2.00 * s);
  return k;
}
const hand = (w, s) => Array.from({ length: 21 }, (_, i) => i === 0 ? P(w.x, w.y)
  : P(w.x + Math.cos(i) * 0.09 * s, w.y + Math.sin(i) * 0.09 * s));

// linkeHandAb: ab diesem Anteil der Aufnahme verschwindet die linke Hand
function aufnahme(n, dauerMs, cx = .5, cy = .4, s = .25, linkeHandAb = 1.1, jitter = 0) {
  const frames = [], stempel = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const wr = P(cx + 0.60 * s, cy + 1.20 * s - t * 1.80 * s);
    const wl = P(cx - 0.60 * s, cy + 1.20 * s - t * 0.90 * s);
    const lh = t < linkeHandAb ? hand(wl, s) : null;
    frames.push(M.flach([lh, hand(wr, s)], koerper(cx, cy, s, wr), null));
    stempel.push(Math.max(0, t * dauerMs + (jitter ? Math.sin(i * 2.7) * jitter : 0)));
  }
  return { glosse: "HALLO", nr: 1, frames, stempel, dauer: dauerMs / 1000,
           fps: n / (dauerMs / 1000),
           quelle: "hallo_001.mp4", lizenz: "equalizent ST GmbH / Hands Up, CC BY-SA" };
}

// =================================================== Aufbau
console.log("--- Aufbau ---");
pruef("Werte je Frame", M.T_DIM, 179);
pruef("Frames", M.T_FRAMES, 30);
pruef("Werte gesamt", M.T_GESAMT, 5370);
pruef("1 x 30 x 179", 1 * 30 * 179, M.T_GESAMT);
pruef("Blockanfang linke Hand", M.T_LH, 0);
pruef("Blockanfang rechte Hand", M.T_RH, 63);
pruef("Blockanfang Pose", M.T_POSE, 126);
pruef("Flag links", M.T_FLAG_LH, 177);
pruef("Flag rechts", M.T_FLAG_RH, 178);
pruef("Pose belegt bis 176", M.T_POSE + 17 * 3 - 1, 176);

console.log("\n--- Ausgabeobjekt ---");
const o = M.tensorObjekt(aufnahme(22, 2000));      // 11 fps, 2 s -> 22 Frames
pruef("glosse", o.glosse, "HALLO");
pruef("quelle", o.quelle, "hallo_001.mp4");
pruef("lizenz", o.lizenz, "equalizent ST GmbH / Hands Up, CC BY-SA");
pruef("shape", JSON.stringify(o.shape), "[1,30,179]");
pruef("dtype", o.dtype, "float32");
pruef("Zahlen", o.data.length, 5370);
pruef("Prüfung meldet nichts", M.pruefeTensor(o).length, 0);
wahr("alles Zahlen", o.data.every(v => typeof v === "number" && !Number.isNaN(v)));

console.log("\n--- Zeitachse: beliebige Framezahl wird 30 ---");
for (const n of [1, 2, 7, 22, 30, 61]) {
  const t = M.tensorObjekt(aufnahme(n, 2000));
  pruef(`${n} Frames ergeben 5370 Werte`, t.data.length, 5370);
}
// 11 fps und 30 fps derselben Bewegung muessen fast dasselbe ergeben
const langsam = M.tensorObjekt(aufnahme(22, 2000, .5, .4, .25, 1.1, 14)).data;
const schnell = M.tensorObjekt(aufnahme(60, 2000)).data;
let maxZeit = 0;
for (let i = 0; i < 5370; i++) maxZeit = Math.max(maxZeit, Math.abs(langsam[i] - schnell[i]));
console.log(`      max. Abweichung 11 fps gegen 30 fps: ${maxZeit.toFixed(5)}`);
wahr("Bildrate ändert das Ergebnis kaum", maxZeit < 0.02);

console.log("\n--- Reihenfolge: ältester Frame zuerst ---");
// Die rechte Hand wandert nach oben, y wird also kleiner. Nach der
// Normalisierung muss der y-Wert des rechten Handgelenks monoton fallen.
const d = o.data;
const yFirst = d[M.T_RH + 1], yLast = d[29 * M.T_DIM + M.T_RH + 1];
console.log(`      y rechtes Handgelenk: Frame 0 = ${yFirst.toFixed(3)}, Frame 29 = ${yLast.toFixed(3)}`);
wahr("Bewegung läuft vorwärts, nicht rückwärts", yLast < yFirst);
let monoton = true;
for (let j = 1; j < 30; j++)
  if (d[j * M.T_DIM + M.T_RH + 1] > d[(j - 1) * M.T_DIM + M.T_RH + 1] + 1e-6) monoton = false;
wahr("Reihenfolge durchgehend aufsteigend in der Zeit", monoton);

console.log("\n--- Normalisierung ---");
// Schultermitte ist der Ursprung: Pose 11 und 12 liegen bei -0.5 und +0.5
const p11 = M.T_POSE + 11 * 3, p12 = M.T_POSE + 12 * 3;
console.log(`      linke Schulter x = ${d[p11].toFixed(4)}, rechte = ${d[p12].toFixed(4)}`);
wahr("Schultern liegen bei ∓0.5", Math.abs(d[p11] + 0.5) < 1e-4 && Math.abs(d[p12] - 0.5) < 1e-4);
wahr("Schultermitte ist der Nullpunkt", Math.abs((d[p11] + d[p12]) / 2) < 1e-6);
wahr("Schulterabstand ist die Einheit", Math.abs((d[p12] - d[p11]) - 1) < 1e-4);

// Position und Entfernung duerfen nichts aendern
const mitte  = M.tensorObjekt(aufnahme(22, 2000, 0.50, 0.40, 0.25)).data;
const woanders = M.tensorObjekt(aufnahme(22, 2000, 0.19, 0.71, 0.25)).data;
const naeher = M.tensorObjekt(aufnahme(22, 2000, 0.50, 0.40, 0.44)).data;
const maxAbw = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
console.log(`      max. Abweichung verschoben: ${maxAbw(mitte, woanders).toExponential(1)}`);
console.log(`      max. Abweichung skaliert:   ${maxAbw(mitte, naeher).toExponential(1)}`);
wahr("woanders im Bild = gleiche Zahlen", maxAbw(mitte, woanders) < 1e-5);
wahr("näher an der Kamera = gleiche Zahlen", maxAbw(mitte, naeher) < 1e-5);

console.log("\n--- Flags und fehlende Hand ---");
pruef("beide Hände da: Flag links", d[M.T_FLAG_LH], 1);
pruef("beide Hände da: Flag rechts", d[M.T_FLAG_RH], 1);

// Linke Hand faellt nach 40 % der Aufnahme aus
const weg = M.tensorObjekt(aufnahme(30, 2000, .5, .4, .25, 0.4)).data;
let mitLinks = 0, ohneLinks = 0, verletzt = 0, zwischenwert = 0;
for (let j = 0; j < 30; j++) {
  const ab = j * M.T_DIM, fl = weg[ab + M.T_FLAG_LH];
  if (fl !== 0 && fl !== 1) { zwischenwert++; continue; }
  if (fl === 1) { mitLinks++; continue; }
  ohneLinks++;
  for (let k = 0; k < M.T_HAND_WERTE; k++) if (weg[ab + M.T_LH + k] !== 0) { verletzt++; break; }
}
console.log(`      Frames mit linker Hand: ${mitLinks}, ohne: ${ohneLinks}`);
pruef("keine Flags zwischen 0 und 1", zwischenwert, 0);
pruef("bei Flag 0 sind alle 63 Werte 0.0", verletzt, 0);
wahr("Ausfall wird überhaupt abgebildet", ohneLinks > 0 && mitLinks > 0);
wahr("rechte Hand bleibt durchgehend da",
  Array.from({ length: 30 }, (_, j) => weg[j * M.T_DIM + M.T_FLAG_RH]).every(v => v === 1));
pruef("Prüffunktion findet nichts zu meckern",
  M.pruefeTensor({ glosse: "X", quelle: "x_001.mp4", lizenz: "", shape: [1, 30, 179],
                   dtype: "float32", data: Array.from(weg) }).length, 0);

console.log("\n--- Ohne Körper kein Export ---");
const leer = { glosse: "X", nr: 1, frames: [M.flach([null, null], null, null)], stempel: [0] };
pruef("Aufnahme ohne Körper ergibt null", M.tensorObjekt(leer), null);

console.log("\n--- Prüffunktion schlägt bei kaputten Daten an ---");
const gut = { glosse: "X", quelle: "x_001.mp4", lizenz: "CC BY-SA",
              shape: [1, 30, 179], dtype: "float32", data: Array.from(weg) };
const kopie = () => JSON.parse(JSON.stringify(gut));
const faelle = [
  ["zu wenige Zahlen", o => o.data.pop()],
  ["NaN im Datenstrom", o => { o.data[1234] = NaN; }],
  ["undefined im Datenstrom", o => { o.data[99] = null; }],
  ["Flag auf 0.5", o => { o.data[M.T_FLAG_LH] = 0.5; }],
  ["Flag 0, aber Werte gesetzt", o => {
    const ab = 29 * M.T_DIM;
    o.data[ab + M.T_FLAG_LH] = 0; o.data[ab + M.T_LH] = 0.42;
  }],
  ["falsches shape", o => { o.shape = [1, 60, 179]; }],
  ["falscher dtype", o => { o.dtype = "float64"; }],
  ["glosse fehlt", o => { o.glosse = ""; }],
  ["quelle fehlt", o => { o.quelle = ""; }],
  ["lizenz fehlt ganz", o => { delete o.lizenz; }]
];
for (const [name, kaputt] of faelle) {
  const x = kopie(); kaputt(x);
  const meldungen = M.pruefeTensor(x);
  wahr(`erkannt: ${name}`, meldungen.length > 0, meldungen[0] || "nichts gemeldet");
}
pruef("saubere Daten bleiben ohne Befund", M.pruefeTensor(kopie()).length, 0);
// Leere Lizenz ist erlaubt: eigene Live-Aufnahmen brauchen keine Nennung
const ohneLizenz = kopie(); ohneLizenz.lizenz = "";
pruef("leere Lizenz ist kein Fehler", M.pruefeTensor(ohneLizenz).length, 0);

console.log("\n--- Dateigröße ---");
const bytes = Buffer.byteLength(JSON.stringify(o), 'utf8');
console.log(`      eine Aufnahme als JSON: ${(bytes / 1024).toFixed(0)} KB`);
console.log(`      1.500 Aufnahmen:        ${(bytes * 1500 / 1048576).toFixed(0)} MB`);

console.log(fehler ? `\n${fehler} FEHLER` : "\nAlle Pruefungen bestanden");
process.exit(fehler ? 1 : 0);
