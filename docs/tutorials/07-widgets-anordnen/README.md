# 07 · Widgets anordnen

## Ziel

Du füllst die Seite „Verlauf“ mit zwei Tabellen nebeneinander: Temperatur
und Wind vom 1. Juli 2026. Dabei lernst du die Werkzeuge des Modus
**Bearbeiten** kennen: die Widget-Palette, Ziehen und Größe ändern, den
Rahmen eines Widgets, Kopieren und Einfügen, Ausrichten, Rückgängig.

## Voraussetzungen

- [Tutorial 06](../06-seiten/README.md) ist erledigt: Das Board hat die
  leere Seite „Verlauf“.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke links auf **Seiten**, dann auf der Karte **Verlauf** auf
   **Bearbeiten**. Links steht die Widget-Palette. Wähle oben unter **Für
   Datenquelle** `Messwerte Jena 1. Juli 2026`. Die Palette zeigt jetzt nur
   Widgets, die diese Daten lesen können.

   ![Die Palette, gefiltert](images/01-palette.png)

2. Ziehe **Datentabelle** aus der Palette auf die Seite und lass sie los.
   Die Tabelle erscheint dort, wo du sie losgelassen hast. Sie ist noch
   leer.

   ![Die Tabelle ist auf der Seite](images/02-gezogen.png)

3. Öffne die **Einstellungen** der Tabelle (Maus darüber, Zahnrad) und den
   Reiter **Daten**. Die Auswahl in der Palette hat die Datenquelle nicht
   übernommen. Wähle unter **Datenquelle** `Messwerte Jena 1. Juli 2026`.
   Setze unter **Felder** Häkchen bei `timestamp` und `temperature`.

   ![Datenquelle und Felder](images/03-datenquelle.png)

4. Klicke auf den Reiter **Rahmen**. Gib unter **Titel → Text**
   `Temperatur (°C)` ein. Klicke auf **Fertig**.
   Der Rahmen umgibt jedes Widget: Titel, Hintergrund, Rand, Schatten.

   ![Ein Titel im Rahmen](images/04-rahmen-titel.png)

5. Klicke die Tabelle an und ziehe den Griff unten rechts nach unten, bis
   alle Stunden zu sehen sind.
   Der Schalter **Am Raster ausrichten** in der Werkzeugleiste ist an: Größe
   und Lage rasten an den Punkten der Fläche ein.

   ![Die Tabelle ist höher](images/05-groesse.png)

6. Fahre mit der Maus über die Tabelle und klicke in der Symbolleiste auf
   **Kopieren**. Fahre mit der Maus auf eine freie Stelle der Seite und
   drücke **Strg+V**. Eine Kopie erscheint an der Stelle der Maus.
   Die Kopie ist leer: Sie hat ihre Datenquelle nicht mitgenommen
   ([#1473](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1473)).

   ![Die Kopie](images/06-kopie.png)

7. Ziehe die Kopie an ihrem oberen Rand nach rechts neben das Original.

   ![Die Kopie neben dem Original](images/07-verschoben.png)

8. Lade die Seite neu (**F5**). Öffne dann die **Einstellungen** der Kopie:
   - Reiter **Daten**: **Datenquelle** `Messwerte Jena 1. Juli 2026`;
     unter **Felder** `timestamp` und `wind_speed`, ohne `temperature`
   - Reiter **Rahmen**: **Text** `Wind (km/h)`

   Klicke auf **Fertig**.
   Ohne das Neuladen behält die Kopie den alten Titel
   ([#1473](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1473)).

9. Klicke die linke Tabelle an. Halte **Strg** gedrückt und klicke die
   rechte an. Über den beiden erscheint eine Leiste: „2 gewählt“ und
   Knöpfe zum Ausrichten. Klicke auf **Oben bündig** (das erste Symbol der
   zweiten Gruppe). Beide Tabellen stehen jetzt auf gleicher Höhe.

   ![Zwei Tabellen, oben bündig](images/08-ausrichten.png)

10. Klicke in der Werkzeugleiste auf **Rückgängig** (der Pfeil nach links).
    Die rechte Tabelle springt an ihren alten Platz. Klicke auf
    **Wiederholen** (der Pfeil nach rechts): Sie ist wieder oben bündig.
    **Strg+Z** und **Strg+Y** tun dasselbe.

    ![Rückgängig](images/09-rueckgaengig.png)

11. Klicke oben rechts auf **Ansicht**.

    ![Die Seite „Verlauf“ mit zwei Tabellen](images/10-ansicht.png)

## Ergebnis

Die Seite „Verlauf“ zeigt zwei Tabellen nebeneinander, oben bündig, mit
Titeln: Temperatur und Wind vom 1. Juli 2026.

> **Tipp:** Ein Rechtsklick auf ein Widget öffnet ein Menü mit Kopieren und
> Ebenen (nach vorn, nach hinten). Ein Rechtsklick auf die freie Fläche
> bietet **Einfügen** an.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritte 1 bis 3: „Für Datenquelle“ in der Palette filtert nur. Das
  gezogene Widget bekommt die Datenquelle nicht.
  [#1472](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1472)
- Schritte 6 bis 8: Die Kopie verliert ihre Datenquelle. Ein neuer Titel
  der Kopie geht verloren, bis die Seite neu geladen ist. „Rückgängig“ sagt
  nur „Änderung“.
  [#1473](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1473)
- Schritt 4: Der Titel im Rahmen ist im dunklen Theme kaum zu lesen. Das
  Feld heißt nur „Text“.
  [#1474](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1474)
- Schritt 2: Ein Widget, das nah am Rand losgelassen wird, landet zum Teil
  unter der Palette oder der Werkzeugleiste. Die Symbolleiste über dem
  Widget verdeckt es.
  [#1464](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1464)
- Die Hinweise im Reiter „Rahmen“ sind englisch.
  [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)

## Weiter

[08 · Variablen und Steuerelemente](../08-variablen/README.md)
