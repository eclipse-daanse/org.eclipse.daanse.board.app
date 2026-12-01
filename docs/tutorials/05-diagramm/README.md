# 05 · Ein Diagramm einrichten

## Ziel

Du zeichnest die Temperatur vom 1. Juli 2026 als Linie. Dafür brauchst du
zuerst eine **zusammengesetzte Datenquelle** vom Typ `chart`. Sie sagt, welche
Spalte die x-Achse beschriftet und welche Spalten Linien werden. Auf ihr legst
du das Widget **Diagramm** an.

Ein Diagramm liest nie direkt aus einer REST-Datenquelle. Darum bietet
„Widget daraus anlegen“ dort kein Diagramm an.

## Voraussetzungen

- [Tutorial 04](../04-tabelle/README.md) ist erledigt: Das Board hat die
  Datenquelle „Messwerte Jena 1. Juli 2026“. Sie gibt die Liste `weather`
  mit einer Zeile je Stunde weiter.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke links auf **Verbindungen & Daten**, dann auf **Datenquelle
   anlegen**. Klicke in der Gruppe **Aus vorhandenen Datenquellen
   zusammensetzen** auf **chart**.

   ![Typ „chart“ wählen](images/01-typ-chart.png)

2. Gib als **Name** `Temperaturverlauf 1. Juli` ein.
   Mehr fragt der Dialog nicht. Der Hinweis unten sagt: Die übrigen Felder
   füllst du nach dem Anlegen aus.

   ![Nur der Name](images/02-name.png)

3. Klicke auf **Anlegen**. Klicke dann auf den Reiter **Einstellungen**.
   Die vier Felder unten sind rot markiert, weil sie noch leer sind.

   ![Die leeren Einstellungen](images/03-einstellungen-leer.png)

4. Fülle die vier Felder aus:
   - **Quellen**: klicke auf `Messwerte Jena 1. Juli 2026`
   - **Zusammensetzen nach**: `timestamp`
   - **Reihen**: klicke auf `temperature`
   - **Spalte für die Beschriftung**: `timestamp`

   Bei **Quellen** und **Reihen** kannst du mehrere Einträge wählen: mit
   gedrückter Strg-Taste klicken. Achtung: Im dunklen Theme ist der gewählte
   Eintrag nicht hervorgehoben. Die rote Markierung verschwindet aber, sobald
   ein Eintrag gewählt ist.
   **Zusammensetzen nach** braucht man erst bei mehreren Quellen: Die
   Zeilen werden über diese Spalte verbunden.

   ![Die ausgefüllten Einstellungen](images/04-einstellungen.png)

5. Klicke auf **Speichern**.
   Die Ansicht rechts schließt sich. Klicke im Baum unter
   **Zusammengesetzt** wieder auf **Temperaturverlauf 1. Juli**. Oben rechts
   steht wieder **Widget daraus anlegen**.

   ![Die zusammengesetzte Datenquelle](images/05-vorschau.png)

6. Klicke auf **Widget daraus anlegen**.
   Jetzt bietet der Dialog **Diagramm** an. Klicke darauf.

   ![„Diagramm“ wählen](images/06-diagramm-waehlen.png)

7. Klicke auf **Anlegen**.
   Das Diagramm steht unter der Tabelle. Es zeigt die Temperatur als
   Balken.

   ![Das neue Diagramm](images/07-diagramm-neu.png)

8. Öffne die **Einstellungen** des Diagramms (Maus über das Widget,
   Zahnrad). Klicke auf den Reiter **Darstellung**. Fülle aus:
   - **Typ**: `line`
   - **Linienkrümmung**: `0.35`

   Die Vorschau zeigt eine weiche Linie.

   ![Linie statt Balken](images/08-linie.png)

9. Scrolle nach unten zu **Achsen**. Fülle aus:
   - **Titel Y**: `Temperatur (°C)`
   - **Beschriftung der x-Achse waagerecht**: Häkchen setzen
   - **Datumsformat**: `dd.MM. HH:mm`

   ![Achsen](images/09-achsen.png)

10. Klicke auf **Fertig**. Klicke das Diagramm an und ziehe den Griff unten
    rechts nach rechts, bis das Diagramm so breit ist wie die Tabelle.

    ![Das breitere Diagramm](images/10-groesse.png)

11. Klicke oben rechts auf **Ansicht**.

    ![Die Seite mit Rundanzeige, Tabelle und Diagramm](images/11-ansicht.png)

## Ergebnis

Die Seite zeigt den Temperaturverlauf vom 1. Juli 2026 als Linie. Der Weg
der Daten: Verbindung „Bright Sky (DWD)“ → Datenquelle „Messwerte Jena
1. Juli 2026“ → zusammengesetzte Datenquelle „Temperaturverlauf 1. Juli“ →
Diagramm.

> **Achtung:** Nach einem Neuladen der Seite bleibt das Diagramm leer. Das ist
> ein Fehler der App ([#1467](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1467)). Die Einstellungen gehen dabei nicht
> verloren.
>
> **Tipp:** Weitere Linien bekommst du über **Reihen**: Wähle mit Strg-Klick
> zusätzlich `dew_point` (Taupunkt).

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Einleitung, Schritt 6: Ein Diagramm braucht eine eigene, zusammengesetzte
  Datenquelle. „Widget daraus anlegen“ bietet es auf einer REST-Datenquelle
  nicht an und sagt nicht, warum.
  [#1460](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1460)
- Schritte 2 bis 4: Der Dialog fragt nur den Namen. Die Felder stehen erst
  danach im Reiter „Einstellungen“, sind von Anfang an rot, und eine Auswahl
  in den Listen ist im dunklen Theme nicht zu sehen. „Zusammensetzen nach“
  ist nicht erklärt. Die Vorschau zeigt die ganze Tabelle statt des
  Diagramms.
  [#1466](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1466)
- Schritt 5: **Speichern** schließt die Ansicht.
  [#1463](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1463)
- Schritte 8 und 9: Die Hinweise unter den Feldern sind englisch. Die
  Diagrammtypen heißen `line`, `bar`, `polarArea`.
  [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)
- Nach einem Neuladen bleibt das Diagramm leer: Die zusammengesetzte
  Datenquelle entsteht vor ihrer Quelle und danach nie wieder. [#1467](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1467)
- Die y-Achse lässt sich nicht begrenzen (bekannt:
  [#962](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/962)).

## Weiter

[06 · Seiten anlegen und einrichten](../06-seiten/README.md)
