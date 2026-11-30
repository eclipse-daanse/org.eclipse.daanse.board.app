# 02 · Eine Datenquelle anlegen und ansehen

## Ziel

Du machst aus einem Pfad, den du in der Vorschau der Verbindung „Open-Meteo“
abrufst, eine **Datenquelle**. Sie liest für Jena die Temperatur von jetzt
und die stündliche Temperatur der nächsten Tage. In ihrer Vorschau probierst
du aus, wie eine Datenquelle nur einen Teil der Antwort weitergibt.

Eine **Datenquelle** liest Daten über eine Verbindung. Sie sagt, welchen
Pfad sie abfragt und welchen Teil der Antwort sie weitergibt. Widgets lesen
immer aus einer Datenquelle, nie direkt aus einer Verbindung.

## Voraussetzungen

- [Tutorial 01](../01-verbindung-anlegen/README.md) ist erledigt: Das Board
  „Wetter Jena“ hat die Verbindung „Open-Meteo“ mit der Basisadresse
  `https://api.open-meteo.com/v1/`.

## Schritte

<!-- steps:start -->

1. Öffne die Startseite der App. Sie zeigt das Board „Wetter Jena“ aus
   Tutorial 01. Klicke auf **Öffnen**.

   ![Die Startseite mit dem Board](images/01-board-oeffnen.png)

2. Klicke links in der Leiste auf **Verbindungen & Daten** und im Baum auf
   **Open-Meteo**. Die Verbindung öffnet sich auf ihrer **Vorschau**, wie am
   Ende von Tutorial 01. Das Feld **Pfad** ist leer: Die App merkt sich einen
   Pfad nur bis zum Neuladen der Seite.

   ![Die Vorschau der Verbindung Open-Meteo](images/02-verbindung-vorschau.png)

3. Gib als **Pfad** `forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&current=temperature_2m&timezone=Europe%2FBerlin` ein und klicke auf **Abrufen**.
   Die Antwort enthält jetzt zwei Teile: `current` mit der Temperatur von
   jetzt und `hourly` mit einer Liste von Stunden und einer Liste von
   Temperaturen. `timezone=Europe%2FBerlin` liefert alle Zeiten in
   deutscher Ortszeit. Klicke auf **Datenquelle daraus anlegen**.

   ![Die Antwort auf den Pfad mit current und hourly](images/03-pfad-abrufen.png)

4. Der Dialog **Datenquelle anlegen** ist schon ausgefüllt: Typ **REST
   (JSON)**, Verbindung **Open-Meteo**, und als **Pfad** der Pfad, den du
   eben abgerufen hast. Ersetze den vorgeschlagenen Namen `forecast` durch
   `Temperatur Jena`.

   ![Der Dialog „Datenquelle anlegen“, schon ausgefüllt](images/04-datenquelle-dialog.png)

5. Klicke auf **Anlegen**.
   Die Datenquelle steht im Baum unter „Open-Meteo“. Rechts öffnet sich die
   Ansicht **Baum**. Sie zeigt die Antwort zweimal:
   - links die ganze Antwort,
   - rechts den Teil, den die Datenquelle weitergibt.

   Noch ist nichts gewählt. Darum sind beide Seiten gleich.

   ![Die Vorschau der Datenquelle: links die ganze Antwort, rechts was weitergeht](images/05-vorschau.png)

6. Klicke links auf den runden Knopf vor `"hourly"`.
   Rechts steht jetzt nur noch dieser Teil: die Liste `time` mit den
   Stunden und die Liste `temperature_2m` mit den Werten. Oben erscheint
   der Hinweis, dass die Änderung noch nicht gespeichert ist.

   ![„hourly“ ist gewählt](images/06-auswahl.png)

7. Klicke im Hinweis auf **Verwerfen**.
   Rechts steht wieder die ganze Antwort. Für dieses Board soll die
   Datenquelle alles weitergeben: Jedes Widget wählt später selbst seinen
   Teil. Die Rundanzeige in Tutorial 03 nimmt `current`, ein Diagramm nimmt
   `hourly`.

   ![Die Auswahl ist verworfen](images/07-verworfen.png)

8. Klicke auf den Reiter **Einstellungen**.
   Dort steht der Pfad aus Schritt 3. Das Feld **Ausgewählter Wert** ist leer:
   Die Datenquelle gibt die ganze Antwort weiter. Hättest du in Schritt 7 auf
   **Speichern** geklickt, stünde hier `root.hourly`.

   ![Die Einstellungen der Datenquelle](images/08-einstellungen.png)

<!-- steps:end -->

## Ergebnis

Die Datenquelle „Temperatur Jena“ liest die Temperatur von jetzt und die
Vorhersage von Open-Meteo. Sie gibt die ganze Antwort weiter. Die Werte
ändern sich laufend, weil der Dienst immer die aktuellen Daten liefert.

> **Tipp:** Aktualisiert sich die Quelle nicht von selbst, schalte in den
> Einstellungen **Regelmäßig neu laden** ein und gib einen Abstand in
> Millisekunden an.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 2: Die Vorschau merkt sich den Pfad nur bis zum Neuladen. Nach
  dem Öffnen des Boards ist das Feld **Pfad** wieder leer, und der Pfad aus
  Tutorial 01 ist weg. [#1161](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1161)
- Schritt 3: Die Parameter werden als URL-Syntax eingetippt
  (`?`, `&`, Prozent-Kodierung). Der Abstand zum Neuladen ist in
  Millisekunden. [#1456](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1456)
- Schritte 5 bis 7: Die zwei Bereiche der Vorschau haben keine Überschrift.
  Die weißen Kreise sehen nicht wie Knöpfe aus. Die gewählte Zeile ist im
  dunklen Theme nicht lesbar. [#1454](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1454)

Erledigt seit der ersten Fassung dieses Tutorials: #1448, #1449, #1457.
Die Vorschau fragt beim Öffnen nicht mehr die Basisadresse ab (#1161).
Neu: **Datenquelle daraus anlegen** in der Vorschau der Verbindung (#1161)
übernimmt Verbindung und Pfad; der Weg über **Datenquelle anlegen** und die
Typenliste entfällt.

## Weiter

[03 · Ein Widget aus einer Datenquelle anlegen](../03-widget-aus-datenquelle/README.md)
