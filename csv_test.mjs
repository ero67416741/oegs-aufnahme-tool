// ---------------------------------------------------------------------------
// Test fuer die CSV-Erzeugung des Aufnahme-Tools
//
// Prueft die Funktionen direkt aus index.html gegen erfundene
// Aufnahmedaten - ohne Kamera, ohne Browser. Damit laesst sich nach jeder
// Aenderung am Tool in zwei Sekunden feststellen, ob das Dateiformat noch
// stimmt: Spaltenzahl, Spaltennamen, Zeitstempel, Nachkommastellen,
// Nullfuellung bei fehlenden Koerperteilen, beide Trennzeichenvarianten
// und die Groessenschaetzung.
//
// Start:  node csv_test.mjs
// Das Skript ist optional. Fuer das Aufnehmen selbst wird es nicht gebraucht.
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(hier, 'index.html'), 'utf8');
const js = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

// Holt den Quelltext einer Funktion anhand der geschweiften Klammern
function hol(name) {
  const i = js.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`Funktion ${name} nicht gefunden`);
  let tiefe = 0;
  for (let k = js.indexOf('{', i); k < js.length; k++) {
    if (js[k] === '{') tiefe++;
    else if (js[k] === '}') { tiefe--; if (tiefe === 0) return js.slice(i, k + 1); }
  }
  throw new Error(`Ende von ${name} nicht gefunden`);
}

// Funktionen in einem eigenen Gueltigkeitsbereich zusammenbauen.
// Bewusst ohne Zwischendatei, damit im Ordner nichts liegen bleibt.
const M = new Function(`
  const HAND_PTS = 21, POSE_PTS = 33, FACE_PTS = 478;
  let aufnahmen = [];
  ${hol('flach')}
  ${hol('csvFeld')}
  ${hol('kopf')}
  ${hol('zeileFuer')}
  ${hol('zeilenBauen')}
  ${hol('groesseBytes')}
  ${hol('mb')}
  return { flach, kopf, zeileFuer, zeilenBauen, groesseBytes, mb,
           setze: a => { aufnahmen = a; } };
`)();

// --------------------------------------------------- Testdaten
const pkt = (n, f) => Array.from({ length: n },
  (_, i) => ({ x: f + i / 1000, y: f + i / 2000, z: -i / 3000 }));
const frame = (f, mitGesicht) => M.flach(
  [pkt(21, f), pkt(21, f + .1)], pkt(33, f + .2), mitGesicht ? pkt(478, f + .3) : null);

// Ungleichmaessige Abstaende, wie sie bei schwankender Rechenzeit entstehen
const stA = [0, 47, 95, 160, 205, 260];
// Die Quellenangabe enthaelt absichtlich ein Komma - genau daran zerbricht
// eine CSV, die ihre Textfelder nicht in Anfuehrungszeichen setzt
const LIZENZ = "equalizent ST GmbH / Hands Up, CC BY-SA";
const a1 = { glosse: "DANKE", nr: 1, stempel: stA, dauer: 0.260,
             quelle: "danke_001.mp4", lizenz: LIZENZ,
             fps: (stA.length - 1) / 0.260, frames: stA.map((_, k) => frame(k * .01, true)) };
const stB = [0, 50, 100];
const a2 = { glosse: "HALLO", nr: 1, stempel: stB, dauer: 0.100,
             quelle: "Live-Aufnahme", lizenz: "",
             fps: (stB.length - 1) / 0.100, frames: stB.map((_, k) => frame(k * .01, false)) };
M.setze([a1, a2]);

let fehler = 0;
const pruef = (name, ist, soll) => {
  const ok = Object.is(ist, soll);
  if (!ok) fehler++;
  console.log(`${ok ? 'OK  ' : 'FEHL'}  ${name}: ${ist}${ok ? '' : '   erwartet: ' + soll}`);
};

// --------------------------------------------------- Spalten
const SPALTEN = 8 + 21 * 3 * 2 + 33 * 3 + 478 * 3;   // = 1667
const k = M.kopf();
pruef("Spaltenzahl", k.length, SPALTEN);
pruef("Spaltenzahl ist 1667", SPALTEN, 1667);
pruef("Metaspalten", k.slice(0, 8).join(","),
      "aufnahme,glosse,frame,t_ms,fps_gemessen,dauer_sek,quelle,lizenz");
pruef("erste Handspalte", k[8], "lh0_x");
pruef("erste Koerperspalte", k[8 + 126], "po0_x");
pruef("erste Gesichtsspalte", k[8 + 126 + 99], "fa0_x");
pruef("letzte Spalte", k[k.length - 1], "fa477_z");
pruef("keine doppelten Namen", new Set(k).size, k.length);
pruef("Werte je Frame", M.flach([null, null], null, null).length, 1659);

// --------------------------------------------------- Hauptformat
const csv = M.zeilenBauen(",", false);
const z = csv.split("\r\n");
pruef("Zeilenzahl", z.length, 1 + 6 + 3);

// Ein naiver split(",") reicht nicht mehr: die Lizenz enthaelt selbst ein
// Komma und steht deshalb in Anfuehrungszeichen. Hier wird so zerlegt, wie
// Python und Excel es tun.
function zerlege(zeile, trenn) {
  const feld = [];
  let akt = "", drin = false;
  for (let i = 0; i < zeile.length; i++) {
    const c = zeile[i];
    if (drin) {
      if (c === '"') { if (zeile[i + 1] === '"') { akt += '"'; i++; } else drin = false; }
      else akt += c;
    } else if (c === '"') drin = true;
    else if (c === trenn) { feld.push(akt); akt = ""; }
    else akt += c;
  }
  feld.push(akt);
  return feld;
}

pruef("alle Zeilen gleich breit",
      z.every(r => zerlege(r, ",").length === SPALTEN), true);
const z1 = zerlege(z[1], ",");
pruef("Aufnahme-ID", z1[0], "DANKE_001");
pruef("Glosse", z1[1], "DANKE");
pruef("frame zaehlt ab 0", z1[2], "0");
pruef("t_ms erster Frame", z1[3], "0");
pruef("t_ms vierter Frame", zerlege(z[4], ",")[3], "160");
pruef("dauer_sek", z1[5], "0.260");
pruef("fps_gemessen", z1[4], "19.23");
pruef("quelle", z1[6], "danke_001.mp4");
pruef("lizenz mit Komma kommt heil an", z1[7], LIZENZ);
pruef("4 Nachkommastellen", /^-?\d+\.\d{4}$/.test(z1[8]), true);

// --------------------------------------------------- Textfelder absichern
pruef("Lizenz steht in Anfuehrungszeichen",
      z[1].includes('"' + LIZENZ + '"'), true);
pruef("leere Lizenz bleibt leer", zerlege(z[7], ",")[7], "");
pruef("Live-Aufnahme als Quelle", zerlege(z[7], ",")[6], "Live-Aufnahme");
// Ein naiver Split wuerde hier eine Spalte zu viel finden - genau der Fehler,
// den die Anfuehrungszeichen verhindern
pruef("ohne Beachtung der Anfuehrungszeichen waere die Zeile verschoben",
      z[1].split(",").length, SPALTEN + 1);
pruef("kein Semikolon im Hauptformat", csv.includes(";"), false);

// Gesichtsspalten: Aufnahme 1 hat Werte, Aufnahme 2 nur Nullen
const fa = 8 + 126 + 99;
pruef("Gesicht gefuellt (mit Gesicht)", z1[fa] !== "0.0000", true);
pruef("Gesicht genullt (ohne Gesicht)", zerlege(z[7], ",")[fa], "0.0000");

// --------------------------------------------------- Excel-Format
const xls = M.zeilenBauen(";", true);
const x1 = zerlege(xls.split("\r\n")[1], ";");
pruef("Excel Spaltenzahl", zerlege(xls.split("\r\n")[0], ";").length, SPALTEN);
pruef("Excel Dezimalkomma", /^-?\d+,\d{4}$/.test(x1[8]), true);
pruef("Excel dauer_sek", x1[5], "0,260");
// Beim Semikolonformat ist das Komma in der Lizenz harmlos, dafuer waere es
// ein Semikolon - geprueft wird, dass die Lizenz ungeteilt ankommt
pruef("Excel Lizenz ungeteilt", x1[7], LIZENZ);

// --------------------------------------------------- Groessenschaetzung
const geschaetzt = M.groesseBytes();
const echt = Buffer.byteLength(csv, 'utf8');
const abw = Math.abs(geschaetzt - echt) / echt * 100;
pruef("Groessenschaetzung unter 2 % daneben", abw < 2, true);
console.log(`      geschaetzt ${M.mb(geschaetzt)} / tatsaechlich ${M.mb(echt)}` +
            `  (${abw.toFixed(1)} % Abweichung)`);

// --------------------------------------------------- Hochrechnung
const proZeile = echt / 9;
for (const [fps, frames] of [[10, 20], [20, 40], [30, 60]]) {
  console.log(`      bei ${fps} fps: 1 Aufnahme (2 s) ${M.mb(proZeile * frames)}` +
              `, 1.500 Aufnahmen ${M.mb(proZeile * frames * 1500)}`);
}

console.log(fehler ? `\n${fehler} FEHLER` : "\nAlle Pruefungen bestanden");
process.exit(fehler ? 1 : 0);
