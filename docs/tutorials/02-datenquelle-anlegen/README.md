# 02 · Eine Datenquelle anlegen und ansehen

## Ziel

Du legst auf der Verbindung „Open-Meteo“ eine REST-Datenquelle an. Sie liest
für Jena die Temperatur von jetzt und die stündliche Temperatur für heute und
morgen. In der Vorschau siehst du die Antwort des Dienstes. Du probierst aus,
wie eine Datenquelle nur einen Teil der Antwort weitergibt.

Eine **Datenquelle** liest Daten über eine Verbindung. Sie sagt, welchen
Pfad sie abfragt und welchen Teil der Antwort sie weitergibt. Widgets lesen
immer aus einer Datenquelle, nie direkt aus einer Verbindung.

## Voraussetzungen

- [Tutorial 01](../01-verbindung-anlegen/README.md) ist erledigt: Das Board
  „Wetter Jena“ hat die Verbindung „Open-Meteo“.
- Der Bereich **Verbindungen & Daten** ist geöffnet.

## Schritte

1. Klicke über dem Baum auf **Datenquelle anlegen** (das Plus-Symbol).
   Der Dialog zeigt zwei Gruppen: Typen, die aus einer Verbindung lesen,
   und Typen, die vorhandene Datenquellen zusammensetzen. Klicke in der
   ersten Gruppe auf **rest**.

   ![Datenquellentyp wählen](images/01-datenquellentyp.png)

2. Fülle das Formular aus:
   - **Name**: `Temperatur Jena`
   - **Verbindung**: `Open-Meteo`
   - **Resource Url**:
     `v1/forecast?latitude=50.93&longitude=11.59&current=temperature_2m&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FBerlin`

   Die Resource Url ist der Pfad unter der Adresse der Verbindung. Die
   Parameter wählen den Ort (Jena), die Werte (Temperatur in 2 m Höhe, jetzt
   und stündlich), die Zahl der Tage und die Zeitzone.

   ![Formular der REST-Datenquelle](images/02-rest-formular.png)

3. Klicke auf **Anlegen**.
   Die Datenquelle steht im Baum unter „Open-Meteo“. Rechts öffnet sich die
   Ansicht **Baum**. Sie zeigt die Antwort des Dienstes zweimal:
   - links die ganze Antwort,
   - rechts den Teil, den die Datenquelle weitergibt.

   Noch ist nichts gewählt. Darum sind beide Seiten gleich.

   ![Vorschau der Antwort](images/03-vorschau.png)

4. Klicke links auf den runden Knopf vor `"hourly"`.
   Rechts steht jetzt nur noch dieser Teil: die Liste `time` mit den
   Stunden und die Liste `temperature_2m` mit den Werten. Oben erscheint
   der Hinweis, dass die Änderung noch nicht gespeichert ist.

   ![„hourly“ ist gewählt](images/04-auswahl.png)

5. Klicke im Hinweis auf **Verwerfen**.
   Rechts steht wieder die ganze Antwort. Für dieses Board soll die
   Datenquelle alles weitergeben: Jedes Widget wählt später selbst seinen
   Teil. Die Rundanzeige in Tutorial 03 nimmt die Temperatur von jetzt, ein
   Diagramm nimmt die stündlichen Werte.

   ![Die Auswahl ist verworfen](images/05-verworfen.png)

6. Klicke auf den Reiter **Einstellungen**.
   Dort steht der Pfad aus Schritt 2. Das Feld **Ausgewählter Wert** ist
   leer: Die Datenquelle gibt die ganze Antwort weiter. Hättest du in
   Schritt 5 auf **Speichern** geklickt, stünde hier `root.hourly`.

   ![Einstellungen der Datenquelle](images/06-einstellungen.png)

## Ergebnis

Die Datenquelle „Temperatur Jena“ liest die Temperatur von jetzt und die
Vorhersage von Open-Meteo. Sie gibt die ganze Antwort weiter. Die Werte
ändern sich laufend, weil der Dienst immer die aktuellen Daten liefert.

> **Tipp:** Aktualisiert sich die Quelle nicht von selbst, schalte in den
> Einstellungen **Regelmäßig neu laden** ein und gib einen Abstand in
> Millisekunden an.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 1: Die Beschreibungen der Datenquellentypen sind englisch und
  sagen nicht, wofür ein Typ gut ist. [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)
- Schritt 2: Die Felder „Resource Url“, „Selected JSONValue“ und „Polling
  Interval“ sind englisch und heißen in den Einstellungen anders („Pfad“,
  „Ausgewählter Wert“, „Abstand (ms)“). [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448), [#1449](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1449)
- Schritt 2: Die Parameter müssen als URL-Syntax mit Prozent-Kodierung
  eingetippt werden. Der Abstand zum Neuladen ist in Millisekunden. Bei
  einem Fehler zeigt die Vorschau nicht, welche Adresse gefragt wurde.
  [#1456](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1456)
- Schritt 3 und 4: Die zwei Bereiche der Vorschau haben keine Überschrift.
  Die weißen Kreise sehen nicht wie Knöpfe aus. Die gewählte Zeile ist im
  dunklen Theme nicht lesbar. [#1454](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1454)
- Schritt 6: Die Einstellungen beginnen mit der technischen UID. [#1457](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1457)

## Weiter

[03 · Ein Widget aus einer Datenquelle anlegen](../03-widget-aus-datenquelle/README.md)
