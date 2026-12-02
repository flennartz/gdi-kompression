# Codierung und Kompression – Simulatoren

Interaktive Simulatoren zu verlustfreien Kompressionsverfahren im Browser. Sie entstanden für die Lehrveranstaltung
**Grundlagen der Informatik (GdI)**. Alle Verfahren lassen sich Schritt für Schritt abspielen, mit eigenen Eingaben
ausprobieren und auch wieder decodieren.

**Direkt ausprobieren:** [https://flennartz.github.io/gdi-kompression/](https://flennartz.github.io/gdi-kompression/)

## Simulatoren

### Lauflängencodierung (`rle.html`)

- **Bytefolge:**
  - Hex-Bytes komprimieren oder entpacken, wahlweise als **Byte-Paare** (Anzahl, Wert) oder mit **Markerbyte `ff`**.
  - Im Marker-Verfahren werden nur lange Läufe als `ff Anzahl Wert` gespeichert, einzelne Werte direkt, und `ff` selbst wird verdoppelt.
  - Die Anzahl `00` steht für 256.
  - Der aktuelle Lauf und das erzeugte Ausgabestück werden markiert, dazu gibt es einen Größenvergleich.
- **Farbbild (8 Bit/Pixel):**
  - Bild mit einer Farbpalette malen (Stift oder Rechteck füllen, bis 64 × 64 Pixel) oder eine Vorlage wählen.
  - Das Bild wird Zeile für Zeile als Bytefolge gelesen und mit Byte-Paaren oder Markerbyte codiert; Läufe zählen über das Zeilenende hinweg.
  - Der aktuelle Lauf wird im Bild markiert, die Ausgabe erscheint farbig je Bildzeile, dazu ein Größenvergleich.
- **Schwarz-Weiß-Bild:**
  - Pixelbild zeichnen oder eine Vorlage wählen.
  - Die Zeilen werden abgetastet und die Lauflängen je Zeile angezeigt (beginnend mit Weiß, ggf. mit 0).
  - Danach werden die Zeilen zu einer Folge verschmolzen.
  - Umgekehrt lässt sich das Bild aus Lauflängen und Bildbreite rekonstruieren.

### Entropie-Codierung (`entropie.html`)

- Häufigkeitstabelle eines beliebigen Textes.
- **Rangcode** `1, 01, 001, …` nach absteigender Häufigkeit; das seltenste Zeichen erhält die reine Nullfolge.
- **Huffman-Codierung** mit schrittweise aufgebautem Baum – als Ergänzung; das Verfahren ist nicht Teil der Vorlesung, worauf die Seite in einer Infobox hinweist.
- Farbig segmentierter Bitstrom, Vergleich mit 8 Bit (ASCII) und 16 Bit (UTF-16) pro Zeichen.
- Decodieren einer Bitfolge mit der aktuellen Codetabelle.

### LZW-Komprimierung (`lzw.html`)

- **Codieren:**
  - Die Tabelle „gefunden / Ausgabe / neuer Eintrag“ wird Schritt für Schritt aufgebaut.
  - Gefundenes Muster und neue Lexikoneinträge werden hervorgehoben.
  - Startlexikon mit 256 Zeichen, neue Einträge ab 256, 12-Bit-Codes.
- **Decodieren:** Die Codefolge wird wieder in Text umgewandelt, einschließlich des **Sonderfalls**, dass ein Code noch nicht im Lexikon steht.

## In Moodle einbinden

Jeder Simulator lässt sich einzeln als iframe in eine Textseite einbetten (HTML-Quellcode-Ansicht):

```html
<iframe src="https://flennartz.github.io/gdi-kompression/rle.html" width="100%" height="1300" style="border:0"></iframe>
<iframe src="https://flennartz.github.io/gdi-kompression/entropie.html" width="100%" height="1500" style="border:0"></iframe>
<iframe src="https://flennartz.github.io/gdi-kompression/lzw.html" width="100%" height="1300" style="border:0"></iframe>
```

## Technik

- Reines HTML, CSS und JavaScript, ohne externe Bibliotheken und ohne Build-Schritt
- `assets/kern.js` enthält die Algorithmen ohne Oberfläche, `assets/player.js` die Schrittsteuerung
- Läuft vollständig im Browser; es werden keine Daten gespeichert oder übertragen

## Lizenz

Dieses Projekt ist gemeinfrei und steht unter [The Unlicense](https://unlicense.org). Es darf ohne Einschränkungen
verwendet, verändert und weitergegeben werden, auch ohne Namensnennung. Details stehen in der Datei `LICENSE`.
