# 06 · Seiten anlegen und einrichten

## Ziel

Du legst eine zweite Seite „Verlauf“ an und gibst ihr einen Namen, eine
Beschreibung und eine Hintergrundfarbe. Die erste Seite benennst du in
„Jetzt“ um. Dann wechselst du zwischen den Seiten.

Ein Board hat beliebig viele **Seiten**. Jede Seite hat ihre eigenen Widgets
und ihr eigenes Layout. Verbindungen und Datenquellen gehören dem Board: Alle
Seiten können sie nutzen.

## Voraussetzungen

- [Tutorial 05](../05-diagramm/README.md) ist erledigt: Das Board „Wetter
  Jena“ hat eine Seite mit drei Widgets.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke links in der Leiste auf **Seiten**.
   Der Bereich zeigt jede Seite als Karte. Daneben steht eine leere Karte
   **Neue Seite – Leer starten**. Klicke darauf.

   ![Der Bereich „Seiten“](images/01-seiten.png)

2. Die neue Seite öffnet sich im Modus **Bearbeiten**. Sie heißt „Neue
   Seite“, wie die erste. Klicke in der Werkzeugleiste auf **Seite
   einrichten** (das Sonnen-Symbol rechts neben den anderen Symbolen).

   ![Die neue, leere Seite](images/02-neue-seite.png)

3. Rechts öffnet sich **Seite einrichten**. Fülle unter **Seite** aus:
   - **Name**: `Verlauf`
   - **Beschreibung**: `Temperatur und Messwerte vom 1. Juli 2026`
   - **Symbol**: `show_chart` (der Name eines
     [Material-Icons](https://fonts.google.com/icons))

   ![Name, Beschreibung, Symbol](images/03-name.png)

4. Unter **Layout** steht **Freies Layout (pixelgenau)**. Lass es so: Darin
   setzt du Widgets frei auf die Fläche, wie in den Tutorials 03 bis 05.
   Das **Raster-Layout** ordnet Widgets in Zeilen und Spalten.
   Gib unter **Hintergrund → Farbe** in das Textfeld `#1b3550` ein.

   ![Layout und Hintergrundfarbe](images/04-layout-hintergrund.png)

5. Klicke unten auf **Fertig**.
   Klicke in der Werkzeugleiste auf **Widgets**, um die Widget-Palette
   auszublenden. Klicke dann auf den Seitennamen **Verlauf ▾**. Die Liste
   zeigt alle Seiten des Boards.
   Ohne das Ausblenden öffnet sich die Liste hinter der Palette und lässt
   sich nicht anklicken
   ([#1469](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1469)).

   ![Die Liste der Seiten](images/05-seite-wechseln.png)

6. Klicke in der Liste auf **Neue Seite**. Die erste Seite öffnet sich.
   Öffne **Seite einrichten** und ändere den **Name** in `Jetzt`.
   Klicke auf **Fertig**.

   ![Die erste Seite umbenennen](images/06-umbenennen.png)

7. Klicke links auf **Seiten**. Der Bereich zeigt jetzt zwei Seiten:
   „Jetzt“ mit drei Widgets und „Verlauf“ ohne Widgets.

   ![Zwei Seiten](images/07-zwei-seiten.png)

8. Klicke auf die Karte **Verlauf**. Klicke oben rechts auf **Ansicht**.
   In der Ansicht zeigt die Seite ihre Hintergrundfarbe. Im Modus
   **Bearbeiten** ist der Hintergrund ausgeblendet; das Bild-Symbol in der
   Werkzeugleiste blendet ihn dort ein.

   ![Die Seite „Verlauf“ in der Ansicht](images/08-verlauf-ansicht.png)

## Ergebnis

Das Board hat zwei Seiten: „Jetzt“ mit Rundanzeige, Tabelle und Diagramm,
und „Verlauf“, noch leer, mit blauem Hintergrund. Mit dem Seitennamen in der
Werkzeugleiste wechselst du zwischen ihnen. Tutorial 07 füllt die Seite
„Verlauf“.

> **Tipp:** Eine Seite löschst du in der Seitenliste (Schritt 5) mit dem
> „×“ neben ihrem Namen. Das lässt sich nicht rückgängig machen.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 5: Im Modus „Bearbeiten“ öffnet sich die Seitenliste hinter der
  Widget-Palette.
  [#1469](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1469)
- Schritte 3 und 7: Beschreibung und Symbol erscheinen nirgends. Das Symbol
  ist ein Textfeld statt einer Auswahl. „In der Navigation zeigen“ hat
  keine Wirkung.
  [#1470](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1470)
- Schritte 1, 2 und 7: Seiten lassen sich nicht ordnen, obwohl die Leiste
  das verspricht, und nicht auf ihrer Karte löschen. Jede neue Seite heißt
  „Neue Seite“. Die Karten nennen Widgets mit englischen Typnamen (Gauge,
  DataTable, Chart). „Öffnen“ öffnet die Seite unter Umständen im Modus
  „Bearbeiten“.
  [#1471](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1471)
- Schritt 4: Die Hinweise zu Wetter und Beleuchtung sind englisch.
  [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)

## Weiter

[07 · Widgets anordnen](../07-widgets-anordnen/README.md)
