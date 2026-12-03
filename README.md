# ÖGS Aufnahme-Tool

Internes Werkzeug zum Aufnehmen von Trainingsdaten für die
Gebärdensprach-App. Läuft im Browser auf unseren eigenen Rechnern.

> **Das ist nicht die App.** Die App wird in .NET MAUI gebaut und benutzt ONNX
> Runtime. Dieses Tool hier läuft nur bei uns, nur im Browser, und benutzt
> MediaPipe — das ist im Browser offiziell von Google unterstützt, in MAUI
> nicht. Was hier drin steht, wandert *nicht* in die App.

Das Tool erzeugt die CSV-Dateien, aus denen später das Erkennungsmodell
(Schritt 5 im Flussdiagramm) trainiert wird.

---

## Starten

**Doppelklick auf `start_tool.bat`.**

Ein schwarzes Fenster geht auf, der Browser öffnet das Tool, der Browser fragt
nach der Kamera → **Zulassen**.

Zum Beenden das schwarze Fenster schließen.

### Warum nicht einfach die HTML doppelklicken?

Browser geben den Kamerazugriff nur über `https` oder `localhost` frei. Beim
Doppelklick auf die HTML-Datei läuft sie unter `file://` und die Kamera bleibt
gesperrt. `start_tool.bat` startet deshalb einen kleinen Webserver mit
PowerShell-Bordmitteln auf `http://localhost:8000` und liefert den Ordner dort
aus. Ist Port 8000 belegt, sucht es automatisch bis 8010 weiter.

### Was man braucht

- Windows (das Startskript ist eine `.bat`)
- Chrome, Edge oder Firefox, aktuell
- Kamera
- **Internet.** MediaPipe und die Modelldateien werden bei jedem Start vom CDN
  geladen, rund 15 MB. Ohne Netz startet das Tool nicht.

---

## Aufnehmen

1. Glosse eintippen, zum Beispiel `DANKE`
2. **Leertaste** oder „Aufnahme starten"
3. Countdown abwarten, gebärden
4. Aufnahme landet in der Liste
5. Am Ende **„Alles als CSV speichern"**

> **Achtung:** Die Aufnahmen liegen nur im Arbeitsspeicher des Browsers. Wer
> die Seite neu lädt oder das Fenster schließt, ohne vorher zu exportieren,
> verliert alles. Lieber öfter zwischendurch speichern. Ab 200 MB warnt das
> Tool von selbst.

Aufgenommen wird nach **Zeit**, nicht nach Frameanzahl — Standard 2 Sekunden.
Wie viele Frames dabei anfallen, hängt vom Rechner ab und wird in der CSV
mitgeschrieben.

---

## Die Dateien

| Datei | Was sie macht |
|---|---|
| `index.html` | **Das Tool.** Alles in einer Datei: Oberfläche, Landmark-Erkennung, CSV-Export. Keine Abhängigkeiten außer dem CDN. |
| `start_tool.bat` | Startet den lokalen Webserver und öffnet den Browser. Gleichzeitig PowerShell-Skript und Batch-Datei in einer Datei. |
| `csv_test.mjs` | Optionaler Test für das CSV-Format. Braucht Node.js. Prüft Spaltenzahl, Spaltennamen, Zeitstempel, Nullfüllung und beide Trennzeichenvarianten gegen erfundene Daten — ohne Kamera. Start: `node csv_test.mjs` |
| `erkennung_test.mjs` | Optionaler Test für den Vorlagenvergleich. Prüft an erfundenen Gebärden, ob die Normalisierung wirklich unabhängig von Position, Entfernung und Bildrate ist, und ob zwei verschiedene Gebärden auseinandergehalten werden. Start: `node erkennung_test.mjs` |
| `tensor_test.mjs` | Optionaler Test für den Tensor-Export. Prüft Größe, Reihenfolge, Normalisierung, Flags und die Nullregel bei fehlender Hand — und dass die eingebaute Prüffunktion kaputte Daten wirklich erkennt. Start: `node tensor_test.mjs` |
| `import_test.mjs` | Optionaler Test für den Videoimport. Prüft die Glosse aus dem Dateinamen, die Dateiauswahl, die Abtastung und dass ein importiertes Video dieselben Daten ergibt wie eine Live-Aufnahme. Start: `node import_test.mjs` |
| `jsonpruef_test.mjs` | Optionaler Test für die JSON-Selbstprüfung und den Knopf „Export prüfen". Prüft den Fall mit dem angehängten `x` und sechs verwandte Beschädigungen. Start: `node jsonpruef_test.mjs` |
| `testdateien/` | Drei Beispieldateien zum Ausprobieren des Prüfknopfs, siehe unten |

Zum Aufnehmen wird nur `index.html` und `start_tool.bat` gebraucht.

### Regeln für Änderungen am Tool

- Eine einzige HTML-Datei, kein npm, kein Build-Schritt
- Externe Bibliotheken nur über CDN mit fester Version
  (`@mediapipe/tasks-vision@0.10.14`)
- Oberfläche und Kommentare auf Deutsch
- Die Zuordnung links/rechts läuft über `handedness`, nicht über die
  Erkennungsreihenfolge. Sonst sind die CSV-Spalten bei jeder Aufnahme anders
  belegt. **Geprüft am 19.11.2026: rechte Hand landet in Slot `rh`, korrekt.**
- Nach Änderungen am CSV-Format `node csv_test.mjs` laufen lassen

---

## Das CSV-Format

**1.667 Spalten**, eine Zeile je Frame:

| Spalten | Inhalt |
|---|---|
| 1–8 | `aufnahme`, `glosse`, `frame`, `t_ms`, `fps_gemessen`, `dauer_sek`, `quelle`, `lizenz` |
| 7–132 | 21 Handpunkte links (`lh0_x` … `lh20_z`) und rechts (`rh0_x` … `rh20_z`) |
| 133–231 | 33 Körperpunkte (`po0_x` … `po32_z`) |
| 234–1667 | 478 Gesichtspunkte (`fa0_x` … `fa477_z`) |

`quelle` ist der Dateiname beim Import und `Live-Aufnahme` bei einer
Kameraaufnahme. `lizenz` kommt aus dem Textfeld in der Oberfläche.

> **Textfelder stehen in Anführungszeichen.** Die übliche Quellenangabe
> enthält selbst ein Komma (`… Hands Up, CC BY-SA`) — ohne Anführungszeichen
> wäre die Zeile ab dort um eine Spalte verschoben. Jeder CSV-Leser, der sich
> an den Standard hält, kommt damit zurecht; `str.split(",")` nicht.

Alle Koordinaten auf 4 Nachkommastellen, normiert auf 0 bis 1. Nicht erkannte
Körperteile stehen als Nullen drin.

`t_ms` ist die Zeit des Frames seit Aufnahmebeginn. Die Frames sind **nicht**
gleichmäßig verteilt — die Rechenzeit schwankt. Das Python-Skript rechnet die
Aufnahmen später anhand von `t_ms` auf eine feste Framezahl um (Interpolation
auf der Zeitachse). Erst dort entsteht die Matrix `[60 × 225]` aus Schritt 4,
und erst dort werden die 553 Punkte auf 75 reduziert. **Das Tool nimmt roh
auf.**

### Zwei Export-Knöpfe

| Knopf | Trenner | Dezimal | Wofür |
|---|---|---|---|
| **Alles als CSV speichern** | Komma | Punkt | Training, Python — das Hauptformat |
| **Für Excel speichern** | Semikolon | Komma | nur zum Draufschauen, `_excel` im Namen |

Die `_excel`-Datei nie ins Training geben.

---

## Videos importieren

Statt live vor der Kamera lassen sich fertige Videodateien einlesen. Daraus
entsteht genau dasselbe wie aus einer Live-Aufnahme: Listeneintrag,
CSV-Zeilen, Tensor und Vorlage. **Der Live-Modus bleibt daneben unverändert.**

Videos in das gestrichelte Feld ziehen oder daraufklicken. Mehrere auf einmal
geht.

### Die Glosse kommt aus dem Dateinamen

Alles vor dem **letzten** Unterstrich — aber nur, wenn dahinter eine reine
Zahl steht. Unsere Dateien heißen `name_NNN.mp4`, der letzte Teil ist die
laufende Nummer.

| Dateiname | Glosse | warum |
|---|---|---|
| `anleitung_001.mp4` | `ANLEITUNG` | Zahl hinten fällt weg |
| `prinz-charles_002.mp4` | `PRINZ-CHARLES` | Bindestriche bleiben |
| `06-15_002.mp4` | `06-15` | Name darf aus Ziffern bestehen |
| `GUTEN_MORGEN_003.mp4` | `GUTEN_MORGEN` | nur der Zahlenteil fällt weg |
| `GUTEN_MORGEN.mp4` | `GUTEN_MORGEN` | hinten keine Zahl → alles bleibt |
| `JA.mp4` | `JA` | kein Unterstrich → ganzer Name |

Die Glosse wird immer groß geschrieben, wie im Live-Modus.

### Was dabei passiert

Jedes Video wird mit fester Rate abgetastet (einstellbar, Standard 30 Bilder
je Sekunde, höchstens 150 je Video). Das **ganze** Video wird verwendet — ein
Video enthält eine Gebärde. Danach laufen dieselben Umrechnungen wie bei einer
Live-Aufnahme, also auch die Umrechnung auf 30 Frames und dieselbe
Normalisierung über Schultermitte und Schulterabstand.

`t_ms` ist beim Import die Position im Video.

Während der Verarbeitung ruht die Kamera. Ein Abbrechen-Knopf hält den Stapel
an; was bis dahin fertig ist, bleibt erhalten.

### Wenn etwas schiefgeht

Der Stapel läuft weiter, nichts bricht ab. Am Ende steht eine Übersicht und
darunter die Liste der übersprungenen Dateien mit Grund:

| Grund | Was heißt das |
|---|---|
| keine Hände gefunden | in keinem Bild eine Hand → übersprungen |
| kein Körper erkannt | Hände ja, Schultern nein → landet in der CSV, aber ohne Vorlage und ohne Tensor |
| Datei nicht lesbar | Format kann der Browser nicht öffnen |
| Dauer unbekannt | kaputter oder unvollständiger Container |
| Zeitüberschreitung | Video reagiert nicht beim Springen |

Dieselbe Übersicht steht ausführlicher in der Browser-Konsole (`F12`), eine
Zeile je Datei.

Darüber stehen **alle erkannten Glossen mit Anzahl**, alphabetisch sortiert.
Ein Tippfehler im Dateinamen landet dadurch direkt neben der richtigen
Schreibweise und fällt auf, bevor die Daten ins Training gehen.

---

## Quelle und Lizenz

Jede Aufnahme trägt zwei Felder mit, in CSV, Tensor-Export und Vorlagen:

| Feld | Inhalt |
|---|---|
| `quelle` | Dateiname beim Import, `Live-Aufnahme` bei der Kamera |
| `lizenz` | aus dem Textfeld **Lizenz / Quellenangabe** im Aufnahme-Panel |

Bei fremdem Material unter CC BY-SA ist die Namensnennung Pflicht, und sie
gehört in die Daten, nicht nur in den Ordnernamen — spätestens wenn jemand
die CSV weitergibt, ist der Ordner weg.

Für die ÖGS-Videos von equalizent lautet der Eintrag:

```
equalizent ST GmbH / Hands Up, CC BY-SA
```

**Das Feld vor dem Import ausfüllen.** Es gilt ab dem Zeitpunkt des Aufnehmens
und wird nicht rückwirkend in schon vorhandene Aufnahmen geschrieben. Ist es
beim Start eines Imports leer, fragt das Tool einmal nach.

### Tempo

Je Bild fallen Sprung plus Modelllauf an, bei den gemessenen 42 ms für die
Hände also grob 100 ms. Ein 2-Sekunden-Video bei 30 Bildern je Sekunde dauert
damit etwa 6 Sekunden, 47 Videos rund 5 Minuten. Wer es eilig hat, setzt die
Abtastrate auf 15 — auf 30 Frames umgerechnet wird ohnehin.

---

## Export für das Modell (Tensorformat)

Zweites Ausgabeformat neben der CSV, für das Modell. **Die CSV bleibt
unverändert das Rohdatenarchiv** — das hier kommt zusätzlich dazu und enthält
weniger.

| Knopf | Was herauskommt |
|---|---|
| **Export für Modell** | eine Datei je Aufnahme, `GLOSSE_001.json` |
| **Alle als eine JSON** | ein Array aller Aufnahmen, für Stapelverarbeitung |

```json
{ "glosse": "HALLO",
  "quelle": "hallo_001.mp4",
  "lizenz": "equalizent ST GmbH / Hands Up, CC BY-SA",
  "shape": [1, 30, 179], "dtype": "float32",
  "data": [ ... 5370 Zahlen, flach ... ] }
```

### Aufbau eines Frames (179 Werte)

| Position | Inhalt |
|---|---|
| 0 – 62 | linke Hand, 21 Punkte x, y, z |
| 63 – 125 | rechte Hand, 21 Punkte x, y, z |
| 126 – 176 | Pose 0 bis 16 (Kopf, Schultern, Arme), 17 Punkte x, y, z |
| 177 | Flag linke Hand vorhanden, `1.0` oder `0.0` |
| 178 | Flag rechte Hand vorhanden, `1.0` oder `0.0` |

30 Frames, ältester zuerst. **Kein Gesicht** — die Gesichtspunkte bleiben in
der CSV, im Tensor fehlen sie.

### Normalisierung

Für **alle** Punkte gleich, Hände wie Pose:

```
(punkt − schultermitte) / schulterabstand
```

Schultermitte = Mittelpunkt zwischen Pose-Punkt 11 und 12. Danach liegt die
linke Schulter immer bei x = −0.5, die rechte bei x = +0.5.

> Das ist bewusst **etwas anderes** als beim Vorlagenvergleich, der die
> Handpunkte auf das eigene Handgelenk bezieht. Zwei Abnehmer, zwei Formate,
> dieselben Rohdaten.

### Zeitachse

Jede Aufnahme wird auf genau 30 Frames gebracht, linear interpoliert **über
`t_ms`**, nicht über den Frameindex. Bei 11 fps und 2 Sekunden sind das rund
22 aufgenommene Frames, die auf 30 gestreckt werden. Weil die Frames bei
schwankender Rechenzeit ungleich verteilt sind, wird die Zeit gestreckt, nicht
die Reihenfolge.

### Fehlende Hand

Alle 63 Werte auf `0.0`, das zugehörige Flag auf `0.0`.

Beim Strecken auf 30 Frames wird zwischen „Hand da" und „Hand weg" **nicht
gemischt** — sonst entstünden Zwischenwerte aus echten Koordinaten und Nullen.
Das Flag entscheidet der nähere der beiden Nachbarframes; ist nur einer davon
belegt, werden dessen Werte übernommen statt gemittelt.

### Prüfung

Nach jedem Export läuft automatisch eine Kontrolle. Das Ergebnis steht in der
**Browser-Konsole** (`F12`), eine Kurzfassung erscheint im Export-Panel.
Geprüft wird je Aufnahme:

- genau 5.370 Zahlen (1 × 30 × 179)
- keine `NaN`, kein `undefined`
- Flags sind exakt `0.0` oder `1.0`
- bei Flag `0.0` sind die zugehörigen 63 Werte alle `0.0`
- `shape`, `dtype` und `glosse` stimmen

Aufnahmen ohne erkannten Körper lassen sich nicht normalisieren und werden
übersprungen — welche, steht als Warnung in der Konsole.

### Selbstprüfung vor jedem Download

Jede JSON-Datei wird vor dem Speichern durch `JSON.parse()` geschickt und
daraufhin geprüft, dass das letzte Zeichen `]` oder `}` ist. Schlägt das fehl,
**wird nichts heruntergeladen**. Stattdessen erscheint eine rote Warnung mit
Fehlermeldung und Zeichenposition.

Anlass: Eine ausgelieferte Datei hatte am allerletzten Byte ein einzelnes `x`
hängen. Gültiges JSON bis dahin, danach „Extra data" — der ganze Export war
für jeden Parser wertlos, und aufgefallen ist es erst beim Empfänger.

### Knopf „Export prüfen"

Die Kontrolle **vor** dem Verschicken: liest eine fertige `.json` von der
Platte zurück und prüft sie so, wie sie beim Empfänger ankommt.

| Punkt | |
|---|---|
| gültiges JSON, endet mit schließender Klammer | ✓ / ✗ |
| Anzahl der Einträge | Einzel- oder Sammeldatei |
| jeder Eintrag hat `glosse`, `quelle`, `lizenz`, `shape`, `dtype`, `data` | ✓ / ✗ |
| jedes `shape` ist `[1, 30, 179]` | ✓ / ✗ |
| jedes `data` hat 5.370 Werte | ✓ / ✗ |
| jedes `dtype` ist `"float32"` | ✓ / ✗ |
| `lizenz` bei jedem Eintrag gefüllt | ✓ / ✗ |
| doppelte Glossen | ✓ / ✗ |

Bei ungültigem JSON kommen die Fehlerposition und die letzten 40 Zeichen im
Klartext dazu, unsichtbare Zeichen als `\n` oder `\x00` dargestellt. Besteht
der Fehler nur aus überschüssigen Zeichen am Ende, erscheint der Knopf
**„Bereinigt herunterladen"**, der die Datei hinter der letzten schließenden
Klammer abgeschnitten neu speichert.

Lässt sich der Fehler so nicht beheben — etwa bei einer abgeschnittenen oder
mittendrin beschädigten Datei — sagt das Tool das ausdrücklich, statt eine
Rettung anzubieten, die keine wäre.

### Testdateien

In [`testdateien/`](testdateien/) liegen drei Dateien zum Ausprobieren des
Prüfknopfs:

| Datei | Was dabei herauskommt |
|---|---|
| `pruef_gut.json` | alle Punkte grün |
| `pruef_kaputt_x.json` | ungültiges JSON, Position, Dateiende, Bereinigungsknopf |
| `pruef_maengel.json` | gültiges JSON, aber falsches shape, falsches dtype, leere Lizenz, doppelte Glosse |

### Dateigröße

Rund 31 KB je Aufnahme, also etwa 45 MB für 1.500 Aufnahmen. Deutlich kleiner
als die CSV, weil die 478 Gesichtspunkte fehlen.

Beim Export vieler Einzeldateien fragt der Browser einmal nach, ob er mehrere
Dateien speichern darf. Ab etwa 5 Aufnahmen ist „Alle als eine JSON"
praktischer.

---

### Warum alle 478 Gesichtspunkte?

In ÖGS ist Mimik Grammatik, nicht Emotion — hochgezogene Augenbrauen machen aus
einer Aussage eine Frage. Fürs Modell brauchen wir davon später nur etwa 23
Punkte, aber welche, wissen wir heute noch nicht. Wir nehmen alles auf und
werfen im Python-Skript weg. Festplattenplatz kostet nichts, Neuaufnehmen
kostet Wochen.

Deshalb: **Die Checkbox „Gesichtspunkte mitaufnehmen" muss an sein.** Ist sie
aus, enthalten die `fa`-Spalten nur Nullen und die Aufnahme ist für das
Training unbrauchbar. Das Tool warnt dann rot.

---

## Erkennung über Vorlagenvergleich

Zwischenschritt, bis das echte CNN+LSTM steht. Das Tool vergleicht eine frische
Aufnahme mit gespeicherten Vorlagen; die ähnlichste gewinnt. **Kein Training,
keine KI** — nur ein Abstandsvergleich.

Oben rechts gibt es zwei Modi:

| Modus | Was passiert |
|---|---|
| **Vorlagen aufnehmen** | wie bisher: Glosse eintippen, aufnehmen. Die Aufnahme landet in der CSV-Liste *und* als Vorlage im Browser-Speicher. |
| **Erkennen** | aufnehmen ohne Glosse. Ergebnis wird angezeigt, nichts wird gespeichert. |

Vorlagen überleben einen Neustart (`localStorage`). Sie lassen sich einzeln
löschen und als JSON sichern.

### Wie verglichen wird

1. **Kein Gesicht.** Die 478 Gesichtspunkte würden die Abstandssumme
   dominieren und die Handunterschiede zudecken. Für die CSV werden sie
   weiterhin aufgenommen — nur für den Vergleich nicht benutzt.
2. **Nur der Oberkörper.** Von den 33 Körperpunkten gehen 9 ein: Nase,
   Schultern, Ellbogen, Handgelenke, Hüften. Beine sind beim Gebärden meist
   außerhalb des Bildes, BlazePose rät sie dann, und das Raten wäre Rauschen
   im Abstand.
3. **Auf 30 Frames umrechnen**, interpoliert über `t_ms`. Dadurch ist es egal,
   ob der Rechner 8 oder 30 fps schafft.
4. **Normalisieren:** Handpunkte relativ zum eigenen Handgelenk (das ergibt
   die Handform), Handgelenk und Körperpunkte relativ zur Schultermitte (das
   ergibt, wo die Hand ist), alles geteilt durch die Schulterbreite. Danach
   ist egal, wo jemand im Bild steht und wie weit er weg ist.
5. **Abstand** euklidisch über die ganze Sequenz, geteilt durch die Wurzel der
   Wertanzahl. Das Ergebnis ist der mittlere Abstand je Wert in
   Schulterbreiten — eine Zahl, die man lesen kann.
6. **Prozent** = `100 · e^(−Abstand / Empfindlichkeit)`. Unter 60 % im besten
   Treffer gilt die Gebärde als nicht erkannt.

**Beide Schultern müssen im Bild sein.** Sie sind der Bezugspunkt. Ohne
Körpererkennung gibt es keine Vorlage und kein Ergebnis.

### Empfindlichkeit einstellen

Der Startwert ist geraten. Sobald von mindestens zwei Glossen je zwei Vorlagen
da sind, misst der Knopf **„Aus Vorlagen berechnen"** die tatsächlichen
Abstände:

- wie weit Vorlagen *derselben* Glosse auseinanderliegen
- wie weit Vorlagen *verschiedener* Glossen auseinanderliegen

und legt die 60-%-Grenze genau dazwischen. Beide Mittelwerte stehen im Panel.
Liegen sie nah beieinander oder in der falschen Reihenfolge, trennen die
Gebärden nicht — dann hilft keine Einstellung, sondern nur gleichmäßigeres
Gebärden oder deutlichere Gebärden.

### Grenzen

Das ist ein Prototyp, kein Erkennungssystem:

- Der Vergleich kennt keine zeitliche Verschiebung. Wer eine halbe Sekunde
  später anfängt, bekommt einen schlechteren Treffer. (Ein echtes Modell oder
  *Dynamic Time Warping* würde das ausgleichen.)
- Pro Gebärde braucht es mehrere Vorlagen, sonst entscheidet die Tagesform.
- Mit vielen Glossen wird es schnell unzuverlässig — dafür kommt das CNN+LSTM.
- Flackert die Handerkennung während der Aufnahme, springen die Werte zwischen
  echten Zahlen und Nullen. Das verschlechtert den Treffer.

---

## Stand: 19. November 2026

### Fertig

- Kamerabild mit eingezeichneten Punkten: 21 je Hand, 33 Körper, 478 Gesicht
- Live-Anzeige der Zahlenwerte unter dem Bild, 5× pro Sekunde
- Slot-Anzeige `lh` / `rh`, um die Hand-Zuordnung nachzumessen
- Zeitbasierte Aufnahme mit Countdown
- CSV-Export in beiden Formaten, Größenschätzung mit Warnung ab 200 MB
- Diagnose-Panel: Rechenzeit je Modell, aktiver Delegate, Grafikkarte,
  tatsächliche Kameraauflösung und Kamerabildrate
- Erkennung über Vorlagenvergleich (26.11.2026), siehe oben — noch nicht mit
  echten Gebärden gegengeprüft
- Tensor-Export `[1, 30, 179]` float32 für das Modell (26.11.2026), mit
  automatischer Prüfung nach jedem Export
- Videoimport per Drag-and-Drop (26.11.2026) — noch nicht mit echten
  Videodateien gegengeprüft

### Offenes Problem: Bildrate

Auf dem Testrechner **8 fps**, davon allein 42 ms für das Handmodell — obwohl
`edge://gpu` WebGL und WebGPU als hardwarebeschleunigt meldet. Die
Beschleunigung greift bei MediaPipe offenbar nicht durch.

Deshalb nimmt das Tool nach Zeit auf statt nach Frameanzahl, und jede Aufnahme
schreibt ihre tatsächliche Bildrate mit. Damit sind Aufnahmen von schnellen und
langsamen Rechnern vergleichbar, sobald das Python-Skript sie umrechnet.

Zum Gegensteuern gibt es im Panel „Leistung · Messung":

- **Kameraauflösung** runter auf 640 × 480 oder 320 × 240
- **Gesicht nur jeden n-ten Frame** berechnen, dazwischen wird der letzte Wert
  weiterverwendet

Unter 15 fps warnt das Tool. Dort werden schnelle Fingerbewegungen grob
abgetastet — langsam und deutlich gebärden hilft.

**Vor dem Optimieren die Zeile „Kamera liefert" ansehen.** Steht dort schon
weniger als 25 fps, ist die Kamera der Engpass und kein Modell kann daran etwas
ändern. Häufigste Ursache: zu wenig Licht, dann verlängert die Kamera
automatisch die Belichtungszeit. Mehr Licht, neu starten.

### Was noch fehlt

- Vorlagenvergleich mit echten Gebärden testen und die Empfindlichkeit
  kalibrieren
- Aufnahmen gegen die Notationsregeln aus `oegs_notation_v3.docx` prüfen
- Python-Skript, das die CSV-Dateien fürs Training aufbereitet
  (Interpolation auf feste Framezahl, Reduktion 553 → 75 Punkte)
- Erstes CNN+LSTM-Modell in Google Colab
- Danach erst die eigentliche MAUI-App

### Zu erwartende Datenmenge

Hochgerechnet aus dem Testlauf, 2 Sekunden je Aufnahme:

| Bildrate | je Aufnahme | 1.500 Aufnahmen |
|---|---|---|
| 10 fps | ≈ 263 KB | ≈ 385 MB |
| 20 fps | ≈ 525 KB | ≈ 770 MB |
| 30 fps | ≈ 788 KB | ≈ 1,2 GB |

Die Gesichtspunkte machen rund 86 % davon aus. Wenn das zu groß wird, wäre der
nächste Schritt kein Weglassen von Punkten, sondern ein kompakteres Format
(`.npy` oder Parquet) — das ist eine Entscheidung fürs Python-Skript, nicht
fürs Aufnahme-Tool.
