# 13 · Geodaten: eine WFS-Datenquelle

## Ziel

Du liest die Landkreise Thüringens aus dem WFS-Dienst des Bundesamts für
Kartographie und Geodäsie (BKG) und siehst sie in der Kartenvorschau.

Ein **WFS** (Web Feature Service) liefert Geodaten: Flächen, Linien, Punkte
mit ihren Eigenschaften. Die App fragt ihn über eine REST-Verbindung ab und
liest die Antwort als GeoJSON.

## Voraussetzungen

- Ein Board ist geöffnet (Startseite → **Öffnen**). Dieses Tutorial baut
  auf [Tutorial 12](../12-weitere-verbindungen/README.md) auf, braucht aber
  keine Inhalte daraus.

## Schritte

1. Klicke auf **Verbindungen & Daten**, dann auf **Verbindung anlegen** und
   auf **rest**. Fülle aus:
   - **Name**: `BKG Verwaltungsgebiete`
   - **Adresse**: `https://sgx.geodatenzentrum.de/`

   Klicke auf **Anlegen**.

   ![Die Verbindung zum BKG](images/01-verbindung.png)

2. Klicke auf **Datenquelle anlegen** und auf **wfs**. Fülle aus:
   - **Name**: `Landkreise Thüringen`
   - **Verbindung**: `BKG Verwaltungsgebiete`
   - **Pfad nach der Adresse der Verbindung**: `wfs_vg250`
   - **Feature-Typ**: `vg250:vg250_krs` (die Kreise)
   - **WFS-Version**: `2.0.0`
   - **Ausgabeformat**: `application/json`

   ![Der WFS-Dienst](images/02-wfs-dienst.png)

3. Scrolle weiter nach unten und fülle aus:
   - **Koordinatensystem**: `EPSG:4326` (Längen- und Breitengrad)
   - **CQL-Filter**: `sn_l='16'` (nur das Land mit dem Schlüssel 16:
     Thüringen)

   Ohne Filter liefert der Dienst alle rund 400 Kreise Deutschlands.

   ![Koordinatensystem und Filter](images/03-filter.png)

4. Klicke auf **Anlegen**. Die **Vorschau** zeigt „22 Features“ und
   zeichnet die 22 Kreise und kreisfreien Städte Thüringens auf eine Karte.

   ![Die Kreise Thüringens in der Vorschau](images/04-kartenvorschau.png)

5. Klicke auf **Einstellungen**. Hier sind **Feature-Typ** und
   **WFS-Version** Auswahllisten: Die App hat den Dienst gefragt, was er
   anbietet. Hier wechselst du später bequem zu einem anderen Feature-Typ,
   zum Beispiel zu den Gemeinden.

   ![Die Einstellungen der WFS-Datenquelle](images/05-einstellungen.png)

## Ergebnis

Die Datenquelle „Landkreise Thüringen“ liefert die Kreise als GeoJSON, mit
Eigenschaften wie Name (`gen`), Art (`bez`) und Schlüssel (`ags`).

> **Hinweis:** Das Widget **Karte** zeichnet eine WFS-Datenquelle noch
> nicht
> ([#1486](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1486)).
> Darum endet dieses Tutorial bei der Vorschau.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Ein Karten-Widget aus dieser Datenquelle bleibt leer. Unter „Dienste →
  Datenquelle“ bietet es nur REST-Quellen an.
  [#1486](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1486)
- Schritte 2 und 3: Unter mehreren Feldern stehen rohe Schlüssel
  (`Hints.typeName`, `Hints.version`, `Hints.srsName`). Feature-Typ und
  Version sind im Dialog Freitext, in den Einstellungen Auswahllisten.
  [#1485](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1485)

## Weiter

[14 · OLAP mit der MDX-Workbench](../14-olap-workbench/README.md)
