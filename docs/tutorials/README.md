# Tutorials zum Daanse Board

Kurze Anleitungen, Schritt für Schritt, mit Bildschirmfotos. Sie führen von
einem leeren Arbeitsstand zu einem fertigen Dashboard. Jedes Tutorial baut
auf dem vorigen auf.

| # | Tutorial | Stand |
|---|----------|-------|
| 01 | [Eine Verbindung anlegen](01-verbindung-anlegen/README.md) | fertig |
| 02 | [Eine Datenquelle anlegen und ansehen](02-datenquelle-anlegen/README.md) | fertig |
| 03 | [Ein Widget aus einer Datenquelle anlegen](03-widget-aus-datenquelle/README.md) | fertig |
| 04 | [Messwerte als Tabelle](04-tabelle/README.md) | fertig |
| 05 | [Ein Diagramm einrichten](05-diagramm/README.md) | fertig |
| 06 | [Seiten anlegen und einrichten](06-seiten/README.md) | fertig |
| 07 | [Widgets anordnen](07-widgets-anordnen/README.md) | fertig |
| 08 | [Variablen und Steuerelemente](08-variablen/README.md) | fertig |
| 09 | [Ereignisse: Wenn etwas geschieht, tue dies](09-ereignisse/README.md) | fertig |
| 10 | [Erscheinungsbild und Sprache](10-erscheinungsbild/README.md) | fertig |
| 11 | [Speichern, ablegen, herunterladen](11-speichern/README.md) | fertig |
| 12 | [Weitere Verbindungen: GraphQL und Endpunkte suchen](12-weitere-verbindungen/README.md) | fertig |
| 13 | [Geodaten: eine WFS-Datenquelle](13-geodaten/README.md) | fertig |
| 14 | [OLAP mit der MDX-Workbench](14-olap-workbench/README.md) | fertig |
| 15 | [Eine Startseite mit Text](15-texte/README.md) | fertig |

Später, sobald es auf `main` ist: eine OData-Datenquelle (#1442) und das
Importieren eines Boards aus einer Datei oder URL (#1424).

Die Tutorials nutzen öffentliche Dienste ohne Schlüssel:
[Open-Meteo](https://open-meteo.com/) für aktuelle Werte und
[Bright Sky](https://brightsky.dev/) (Daten des DWD) für Messwerte eines
festen Tages, die sich nicht mehr ändern.

## Aufbau eines Tutorials

Jedes Tutorial liegt in einem eigenen Ordner: `README.md` und `images/`.
Der Text hat immer dieselben Abschnitte: Ziel, Voraussetzungen, Schritte,
Ergebnis, Weiter. Ein nummerierter Schritt ist eine Handlung. Ein Bild
folgt dort, wo sich der Bildschirm deutlich ändert. Ein orangefarbener
Rahmen zeigt, wo der Schritt handelt.

Am Ende steht ein Abschnitt „Notizen zur Bedienbarkeit“. Er hält fest, was
beim Schreiben schwer zu erklären war: unklare Namen, fehlende
Rückmeldungen, unnötige Schritte. Jeder Punkt verweist auf ein Ticket.

## Bildschirmfotos neu erzeugen

Die Bilder entstehen durch ein Skript, nicht von Hand:
[`scripts/capture.mjs`](scripts/capture.mjs). Es steuert die laufende App
mit Playwright durch dieselben Schritte wie der Text. Die Schritte jedes
Tutorials stehen in `scripts/tutorials/<ordner>.mjs`; die Schrittnummern im
Kommentar entsprechen denen im Text.

Jedes Tutorial beginnt mit einem leeren Arbeitsstand (neuer Browser-Kontext,
leerer `localStorage`). Baut ein Tutorial auf einem früheren auf, spielt das
Skript dessen Schritte vorher ohne Bilder ab.

```bash
# 1. Bauen und den Dev-Server auf Port 5175 starten.
#    Auf einem frischen Checkout zuerst `yarn build`: der Launcher
#    braucht packages/lib/core/dist, und `yarn bundles` baut ihn nicht.
yarn bundles
npm run dev --workspace=packages/app/default -- --port 5175 --strictPort

# 2. In einem zweiten Terminal: alle Tutorials, oder nur einige
node docs/tutorials/scripts/capture.mjs
node docs/tutorials/scripts/capture.mjs 02
```

Optionen:

| Option | Bedeutung | Vorgabe |
|--------|-----------|---------|
| `--base-url <url>` | Adresse der App | `http://localhost:5175` |
| `--lang de\|en` | Sprache der Oberfläche; andere Sprachen landen in `images/<lang>/` | `de` |
| `--width <px>`, `--height <px>` | Größe des Fensters | `1440`, `900` |
| `--scale <n>` | Pixeldichte, z. B. `2` für scharfe Bilder | `1` |
| `--video` | nimmt je Tutorial ein Video auf, als `<tutorial>.webm` neben den Bildern | aus |
| `--slow <ms>` | Pause nach jeder Handlung, für ein ruhiges Video | `0` |
| `--headed` | zeigt den Browser | aus |

Das Skript nutzt `@playwright/test` aus den Dev-Abhängigkeiten des
Repositorys. Ohne `CHROME_PATH` startet es Playwrights eigenes Chromium
(`npx playwright install chromium`). Mit einem installierten Chrome:

```bash
CHROME_PATH=/usr/bin/google-chrome node docs/tutorials/scripts/capture.mjs
```

Der Browser muss `AbortSignal.any` kennen (Chrome/Edge ab 116), sonst
scheitert Tutorial 14 an jeder XMLA-Anfrage (#1487).

Für `--video` braucht Playwright sein ffmpeg: `npx playwright install ffmpeg`.

Ab Tutorial 04 beginnt ein Tutorial mit dem Arbeitsstand, den das vorige
hinterlassen hat. Das Skript legt ihn nach jedem vollständigen Lauf in
`scripts/fixtures/<tutorial>.json` ab und lädt ihn beim nächsten Mal von
dort. Mit `--replay` spielt es stattdessen alle früheren Tutorials ab; ein
Lauf aller Tutorials der Reihe nach erneuert alle Fixtures. Die Tutorials
01 bis 03 beginnen immer mit einem leeren Arbeitsstand.

Die Knöpfe findet das Skript über die Texte der App selbst (`src/i18n/*.json`
der Pakete). Darum läuft es in jeder Sprache, die die App kennt.
