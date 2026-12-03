// ---------------------------------------------------------------------------
// Test fuer die JSON-Selbstpruefung und den Knopf "Export prueft"
//
// Anlass: Eine ausgelieferte Tensor-JSON hatte am allerletzten Byte ein
// einzelnes "x" haengen. Gueltiges JSON bis dahin, danach "Extra data" -
// der ganze Export war fuer jeden Parser wertlos, und aufgefallen ist es
// erst beim Empfaenger.
//
// Geprueft wird hier, dass genau dieser Fall und seine Verwandten erkannt
// werden, bevor eine Datei das Werkzeug verlaesst.
//
// Start:  node jsonpruef_test.mjs
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(hier, 'index.html'), 'utf8');
const js = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

// Klammern zaehlen geht hier nicht: jsonBefund enthaelt eine schliessende
// Klammer innerhalb eines Strings ('statt "]" oder "}"'), und die wuerde
// mitgezaehlt. Die Funktionen stehen alle auf oberster Ebene, also endet
// jede bei der ersten schliessenden Klammer am Zeilenanfang.
function holFn(name) {
  const i = js.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`Funktion ${name} nicht gefunden`);
  const ende = js.indexOf("\n}", i);
  if (ende < 0) throw new Error(`Ende von ${name} nicht gefunden`);
  return js.slice(i, ende + 2);
}
const holZeile = m => {
  const t = js.match(m);
  if (!t) throw new Error(`Zeile nicht gefunden: ${m}`);
  return t[0];
};
const holKonst = name => holZeile(new RegExp(`^const ${name} = .*$`, 'm'));

const M = new Function(`
  ${holKonst('T_FRAMES')}
  ${holKonst('T_POSE_PTS')}
  ${holKonst('T_LH')}
  ${holKonst('T_POSE')}
  const HAND_PTS = 21;
  ${holKonst('T_HAND_WERTE')}
  ${holKonst('T_DIM')}
  ${holKonst('T_GESAMT')}
  ${holZeile(/^const sichtbar = [\s\S]*?\n\}\);/m)}
  ${holFn('jsonBefund')}
  ${holFn('pruefeDatei')}
  return { jsonBefund, pruefeDatei, sichtbar, T_GESAMT, T_FRAMES, T_DIM };
`)();

let fehler = 0;
const pruef = (name, ist, soll) => {
  const ok = Object.is(ist, soll);
  if (!ok) fehler++;
  console.log(`${ok ? 'OK  ' : 'FEHL'}  ${name}: ${JSON.stringify(ist)}${ok ? '' : '   erwartet: ' + JSON.stringify(soll)}`);
};
const wahr = (name, b, zusatz = "") => pruef(name + (zusatz ? ` (${zusatz})` : ""), !!b, true);

// =================================================== Beispieldaten
const eintrag = (glosse, aenderung = {}) => ({
  glosse, quelle: glosse.toLowerCase() + "_001.mp4",
  lizenz: "equalizent ST GmbH / Hands Up, CC BY-SA",
  shape: [1, 30, 179], dtype: "float32",
  data: Array.from({ length: M.T_GESAMT }, (_, i) => +(Math.sin(i) / 2).toFixed(6)),
  ...aenderung
});
const sammlung = JSON.stringify([eintrag("HALLO"), eintrag("DANKE"), eintrag("JA")]);
const einzeln = JSON.stringify(eintrag("HALLO"));

// =================================================== 1. Selbstpruefung
console.log("--- Sauberes JSON geht durch ---");
pruef("Sammeldatei ohne Befund", M.jsonBefund(sammlung), null);
pruef("Einzeldatei ohne Befund", M.jsonBefund(einzeln), null);

console.log("\n--- Der Fall aus der Praxis: ein \"x\" am Ende ---");
const mitX = sammlung + "x";
const bx = M.jsonBefund(mitX);
wahr("wird erkannt", bx !== null);
console.log(`      Meldung: ${bx.meldung}`);
console.log(`      Position ${bx.position} von ${bx.laenge}`);
pruef("Position zeigt auf das überschüssige Zeichen", bx.position, sammlung.length);
wahr("lässt sich bereinigen", bx.bereinigt !== null);
wahr("bereinigt ergibt wieder den Originaltext", bx.bereinigt === sammlung);
wahr("bereinigt ist parsebar", (() => { JSON.parse(bx.bereinigt); return true; })());
wahr("bereinigt enthält alle 3 Einträge", JSON.parse(bx.bereinigt).length === 3);
pruef("letzte 40 Zeichen mitgeliefert", bx.ende.length, 40);
wahr("das x steht sichtbar am Ende", bx.ende.endsWith("]x"));

console.log("\n--- Verwandte Fälle ---");
const faelle = [
  ["Leerzeile am Ende", sammlung + "\n", true],
  ["Nullbyte am Ende", sammlung + "\u0000", true],
  ["zweites JSON angehängt", sammlung + sammlung, false],
  ["abgeschnitten (Klammer fehlt)", sammlung.slice(0, -1), false],
  ["mittendrin beschädigt", sammlung.slice(0, 500) + "@" + sammlung.slice(501), false],
  ["leere Datei", "", false],
  ["nur Leerzeichen", "   ", false]
];
for (const [name, text, rettbar] of faelle) {
  const b = M.jsonBefund(text);
  wahr(`erkannt: ${name}`, b !== null);
  if (b) pruef(`   davon rettbar durch Abschneiden`, b.bereinigt !== null, rettbar);
}

// Das ist der heikelste Fall: zwei gueltige Dokumente hintereinander. Ein
// Abschneiden am letzten "]" wuerde hier NICHT helfen, denn danach steht
// nichts mehr - der Fehler liegt in der Mitte.
const doppelt = M.jsonBefund(sammlung + sammlung);
console.log(`      zwei JSON hintereinander -> bereinigt: ${doppelt.bereinigt === null ? "nein (richtig)" : "ja (falsch!)"}`);

console.log("\n--- Nur das letzte Zeichen zählt, nicht der Parser allein ---");
// JSON.parse akzeptiert Leerzeichen am Ende. Die zusaetzliche Pruefung auf
// die schliessende Klammer schlaegt trotzdem an - absichtlich streng.
const mitLeerzeichen = sammlung + " ";
wahr("JSON.parse käme damit klar",
  (() => { try { JSON.parse(mitLeerzeichen); return true; } catch { return false; } })());
wahr("die Prüfung beanstandet es dennoch", M.jsonBefund(mitLeerzeichen) !== null);

// =================================================== 2. Dateipruefung
console.log("\n--- Export prüfen: saubere Datei ---");
const gut = M.pruefeDatei(sammlung);
pruef("kein Punkt beanstandet", gut.punkte.filter(p => !p.gut).length, 0);
// gültiges JSON, Anzahl, Pflichtfelder, shape, Wertanzahl, dtype, lizenz, doppelte
pruef("Anzahl Prüfpunkte", gut.punkte.length, 8);
gut.punkte.forEach(p => console.log(`      ${p.gut ? "✓" : "✗"} ${p.text}`));

console.log("\n--- Export prüfen: Einzeldatei ---");
const einz = M.pruefeDatei(einzeln);
pruef("Einzeldatei ohne Beanstandung", einz.punkte.filter(p => !p.gut).length, 0);
wahr("als Einzeldatei erkannt", einz.punkte.some(p => p.text.includes("Einzeldatei")));

console.log("\n--- Export prüfen: jeder Mangel einzeln ---");
const maengel = [
  ["Feld fehlt", [eintrag("HALLO"), (() => { const e = eintrag("DANKE"); delete e.lizenz; return e; })()], "lizenz"],
  ["shape falsch", [eintrag("HALLO", { shape: [1, 60, 179] })], "shape"],
  ["data zu kurz", [eintrag("HALLO", { data: [1, 2, 3] })], "Wertanzahl"],
  ["dtype falsch", [eintrag("HALLO", { dtype: "float64" })], "dtype"],
  ["lizenz leer", [eintrag("HALLO", { lizenz: "" })], "lizenz leer"],
  ["lizenz nur Leerzeichen", [eintrag("HALLO", { lizenz: "   " })], "lizenz leer"],
  ["doppelte Glosse", [eintrag("HALLO"), eintrag("HALLO")], "Doppelte Glossen"]
];
for (const [name, daten, stichwort] of maengel) {
  const e = M.pruefeDatei(JSON.stringify(daten));
  const schlecht = e.punkte.filter(p => !p.gut);
  const getroffen = schlecht.some(p => p.text.includes(stichwort));
  wahr(`erkannt: ${name}`, schlecht.length > 0 && getroffen,
       schlecht.map(p => p.text.split(":")[0]).join(" / ") || "nichts gemeldet");
}

console.log("\n--- Export prüfen: kaputtes JSON ---");
const kaputt = M.pruefeDatei(mitX);
pruef("meldet genau einen Punkt", kaputt.punkte.length, 1);
pruef("und zwar einen schlechten", kaputt.punkte[0].gut, false);
wahr("Befund mit Position wird durchgereicht", kaputt.befund !== null);
wahr("Befund bietet Bereinigung an", kaputt.befund.bereinigt !== null);

console.log("\n--- Unsichtbare Zeichen sichtbar machen ---");
pruef("Zeilenumbruch", M.sichtbar("]\n"), "]\\n");
pruef("Nullbyte", M.sichtbar("]\u0000"), "]\\x00");
pruef("normale Zeichen bleiben", M.sichtbar("]x"), "]x");

console.log(fehler ? `\n${fehler} FEHLER` : "\nAlle Pruefungen bestanden");
process.exit(fehler ? 1 : 0);
