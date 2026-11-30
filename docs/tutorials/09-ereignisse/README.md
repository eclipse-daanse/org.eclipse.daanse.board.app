# 09 · Ereignisse: Wenn etwas geschieht, tue dies

## Ziel

Auf der Seite „Verlauf“ stehen zwei Tabellen: Temperatur und Wind. Du legst
eine **Regel** an: Ein Klick auf eine Zeile der Temperatur-Tabelle markiert
dieselbe Stunde in der Wind-Tabelle.

Eine Regel hat drei Teile:
- **Wenn**: ein Ereignis, das ein Widget meldet, zum Beispiel ein Klick.
- **Falls** (wahlweise): eine Bedingung.
- **Dann**: eine Aktion auf einem Widget, einer Seite oder einer Datenquelle.

## Voraussetzungen

- [Tutorial 07](../07-widgets-anordnen/README.md) ist erledigt: Die Seite
  „Verlauf“ hat die Tabellen „Temperatur (°C)“ und „Wind (km/h)“.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Öffne die Seite **Verlauf** im Modus **Bearbeiten**. Öffne die
   **Einstellungen** der linken Tabelle (Temperatur) und den Reiter
   **Ereignisse**. Klicke auf **Regel anlegen**.
   Merke dir die Kennung im Titel oben links (`li_…`): Sie steht für diese
   Tabelle.

   ![Der Reiter „Ereignisse“](images/01-reiter-ereignisse.png)

2. Wähle unter **Wenn → Ereignis** `row_click`: ein Klick auf eine Zeile.

   ![Wenn: Klick auf eine Zeile](images/02-wenn.png)

3. Fülle unter **Dann** aus:
   - **Zielkontext**: `Widget`
   - **Aktion**: `highlightRow` (Zeile markieren)
   - **Ziel**: die Tabelle, deren Kennung **nicht** im Titel steht – die
     Wind-Tabelle
   - **Zeilennummer oder Schlüsselspalte**: **aus dem Ereignis**, dann
     `rowIndex: number?` (die Nummer der angeklickten Zeile)

   ![Dann: die Zeile in der anderen Tabelle markieren](images/03-dann.png)

4. Klicke auf **Anlegen**. Die Regel steht im Reiter, als Satz aus
   „Wenn … Dann …“. Klicke auf **Fertig**.

   ![Die Regel im Reiter](images/04-regel.png)

5. Klicke oben rechts auf **Ansicht**. Klicke in der Temperatur-Tabelle auf
   die Zeile **14:00**. In der Wind-Tabelle ist jetzt die Zeile 14:00
   markiert.

   ![Ein Klick links markiert rechts](images/05-ansicht.png)

6. Klicke links in der Leiste auf **Ereignisse** (das Kalender-Symbol). Der
   Bereich zeigt alle Regeln des Boards. Hier legst du auch Regeln an, die
   nicht an einem Widget hängen (Kontext **Seite** oder **System**).

   ![Alle Regeln des Boards](images/06-alle-regeln.png)

## Ergebnis

Die beiden Tabellen auf „Verlauf“ arbeiten zusammen: Ein Klick auf eine
Stunde der Temperatur markiert dieselbe Stunde beim Wind.

> **Tipp:** Die Farbe der Markierung stellst du in der Wind-Tabelle ein:
> Einstellungen → Darstellung → **Farbe einer markierten Zeile**.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritte 2 bis 6: Der Regel-Dialog nennt Ereignisse und Aktionen mit
  ihren Code-Namen (`row_click`, `highlightRow`) und Widgets mit ihrer
  Kennung (`li_…`). Die Aktionsliste enthält etwa 100 Einträge aller
  Widget-Typen, ungefiltert. Parameter stehen in TypeScript-Schreibweise
  (`rowIndex: number?`). Im Bereich „Ereignisse“ muss man die Kennung eines
  Widgets eintippen.
  [#1478](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1478)
- Widgets haben keinen Namen, nur eine Kennung.
  [#1457](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1457)

## Weiter

[10 · Erscheinungsbild und Sprache](../10-erscheinungsbild/README.md)
