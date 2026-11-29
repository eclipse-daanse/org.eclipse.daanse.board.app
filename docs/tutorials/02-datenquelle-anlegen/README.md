# 02 · Eine Datenquelle anlegen und ansehen

## Ziel

Du legst auf der Verbindung „Open-Meteo“ eine REST-Datenquelle an. Sie liest
die stündliche Temperatur für Jena für heute und morgen. In der Vorschau
siehst du die Antwort des Dienstes. Dann wählst du den Teil der Antwort, den
die Widgets bekommen.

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
     `v1/forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FBerlin`

   Die Resource Url ist der Pfad unter der Adresse der Verbindung. Die
   Parameter wählen den Ort (Jena), die Größe (Temperatur in 2 m Höhe), die
   Zahl der Tage und die Zeitzone.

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

5. Klicke im Hinweis auf **Speichern**.
   Der Hinweis verschwindet. Ab jetzt bekommen Widgets nur den Teil
   `hourly`.

   ![Die Auswahl ist gespeichert](images/05-gespeichert.png)

6. Klicke auf den Reiter **Einstellungen**.
   Dort steht der Pfad aus Schritt 2. Das Feld **Ausgewählter Wert** zeigt
   `root.hourly`: die Auswahl aus Schritt 4. Du kannst den Wert auch hier
   eintippen.

   ![Einstellungen der Datenquelle](images/06-einstellungen.png)

## Ergebnis

Die Datenquelle „Temperatur Jena“ liest die Vorhersage von Open-Meteo. Sie
gibt nur den Teil `hourly` weiter: Stunden und Temperaturen. Die Werte
ändern sich jeden Tag, weil der Dienst immer die aktuelle Vorhersage liefert.

> **Tipp:** Aktualisiert sich die Quelle nicht von selbst, schalte in den
> Einstellungen **Regelmäßig neu laden** ein und gib einen Abstand in
> Millisekunden an.

## Weiter

03 · Ein Widget aus einer Datenquelle anlegen (folgt)
