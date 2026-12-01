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
   Ende von Tutorial 01. Im Feld **Pfad** steht noch der Pfad aus Tutorial
   01, und darunter seine Antwort: Die App hat ihn sich in diesem Browser
   gemerkt.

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
   Ansicht **Baum**. Darüber steht, welche Adresse abgefragt wird. Sie zeigt
   die Antwort zweimal:
   - links unter **Ganze Antwort** alles, was der Dienst liefert,
   - rechts unter **Davon weitergegeben** den Teil, den die Datenquelle an
     die Widgets weitergibt.

   Noch ist nichts gewählt. Rechts steht **Gewählt: die ganze Antwort**, und
   beide Seiten sind gleich.

   ![Die Vorschau der Datenquelle: links die ganze Antwort, rechts was weitergeht](images/05-vorschau.png)

6. Klicke links auf den Kreis vor `"hourly"`. Der Hinweis über dem Baum
   sagt das auch.
   Rechts steht jetzt **Gewählt:** mit dem Pfad zu `hourly`, und darunter
   nur noch dieser Teil: die Liste `time` mit den Stunden und die Liste
   `temperature_2m` mit den Werten. Oben erscheint der Hinweis, dass die
   Änderung noch nicht gespeichert ist.

   ![„hourly“ ist gewählt](images/06-auswahl.png)

7. Klicke im Hinweis auf **Verwerfen**.
   Rechts steht wieder die ganze Antwort. Für dieses Board soll die
   Datenquelle alles weitergeben: Jedes Widget wählt später selbst seinen
   Teil. Die Rundanzeige in Tutorial 03 nimmt `current`, ein Diagramm nimmt
   `hourly`.

   ![Die Auswahl ist verworfen](images/07-verworfen.png)

8. Klicke auf den Reiter **Einstellungen**.
   Der Pfad aus Schritt 3 steht hier zerlegt: Im Feld **Pfad** steht nur
   `forecast`. Darunter stehen die **Parameter** als Name und Wert, einer pro
   Zeile, zum Beispiel `timezone` = `Europe/Berlin`. Die App setzt sie
   selbst in die Adresse ein; darunter zeigt **Abgefragt wird:** die ganze
   Adresse. Das Feld **Ausgewählter Wert** ist leer: Die Datenquelle gibt die
   ganze Antwort weiter. Hättest du in Schritt 7 auf **Speichern** geklickt,
   stünde hier `root.hourly`.

   ![Die Einstellungen der Datenquelle](images/08-einstellungen.png)

9. Klicke oben links auf **Speichern** (das Symbol mit der Diskette).
   Der orange Punkt daran zeigt, dass die neue Datenquelle noch nicht
   gespeichert ist. Nach dem Klick ist der Punkt weg. Tutorial 03 öffnet das
   Board mit der Datenquelle wieder von der Startseite.

   ![Das Board ist gespeichert](images/09-speichern.png)

<!-- steps:end -->

## Ergebnis

Die Datenquelle „Temperatur Jena“ liest die Temperatur von jetzt und die
Vorhersage von Open-Meteo. Sie gibt die ganze Antwort weiter. Die Werte
ändern sich laufend, weil der Dienst immer die aktuellen Daten liefert.

> **Tipp:** Aktualisiert sich die Quelle nicht von selbst, schalte in den
> Einstellungen **Regelmäßig neu laden** ein und gib einen **Abstand** an,
> zum Beispiel 15 Minuten.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 4: Der Dialog **Datenquelle anlegen** zeigt den Pfad noch als
  eine Zeile mit URL-Syntax (`?`, `&`, `%2F`). Erst die Einstellungen
  in Schritt 8 zerlegen ihn in Pfad und Parameter. Das Feld **Abstand**
  steht leer im Dialog, obwohl nichts regelmäßig neu lädt.
  [#1456](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1456). Das Anlegen aus einer eingefügten Adresse kommt mit
  [#1502](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1502).
- Schritt 6: Über dem rechten Bereich steht **Gewählt:** `root.hourly`.
  Einen Teil `root` gibt es in der Antwort nicht.
  [#1504](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1504)
- Schritt 8: Der Hinweis unter **Pfad** nennt als Beispiel `v1/forecast`.
  Bei Open-Meteo endet die Basisadresse schon auf `/v1/`; das Beispiel
  führt zu `/v1/v1/forecast`.
  [#1503](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1503)

Erledigt seit der ersten Fassung dieses Tutorials: #1448, #1449, #1457,
#1161, #1454, #1456. Die Vorschau der Verbindung findet den Pfad aus
Tutorial 01 wieder. Die zwei Bereiche der Baumansicht haben Überschriften,
die Kreise sehen wie Knöpfe aus, und die gewählte Zeile ist im dunklen
Theme lesbar. Die Einstellungen zeigen Pfad und Parameter getrennt und den
Abstand in Sekunden, Minuten oder Stunden.

## Weiter

[03 · Ein Widget aus einer Datenquelle anlegen](../03-widget-aus-datenquelle/README.md)
