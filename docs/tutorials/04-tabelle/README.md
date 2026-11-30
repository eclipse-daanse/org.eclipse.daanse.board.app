# 04 · Messwerte als Tabelle

## Ziel

Du zeigst die stündlichen Messwerte der DWD-Station Jena (Sternwarte) für
einen Tag als Tabelle. Die Daten kommen von
[Bright Sky](https://brightsky.dev/), einem freien Dienst für die Daten des
Deutschen Wetterdienstes. Du legst dafür eine zweite Verbindung und eine
zweite Datenquelle an.

Eine **Tabelle** braucht Daten in Zeilen: eine Liste, in der jeder Eintrag
dieselben Felder hat. Open-Meteo aus Tutorial 02 liefert Spalten (eine Liste
mit Zeiten, eine mit Werten). Darum bleibt eine Tabelle darauf leer. Bright
Sky liefert Zeilen: eine Liste `weather` mit einem Eintrag je Stunde.

Der Tag liegt in der Vergangenheit (1. Juli 2026). So zeigt die Tabelle
immer dieselben Werte.

## Voraussetzungen

- [Tutorial 03](../03-widget-aus-datenquelle/README.md) ist erledigt: Das
  Board „Wetter Jena“ hat eine Seite mit einer Rundanzeige.

## Schritte

1. Öffne die Startseite der App. Sie zeigt das Board „Wetter Jena“.
   Klicke auf **Öffnen**.
   Die App zeigt die **Übersicht** des Boards.

   ![Startseite mit dem Board](images/01-board-oeffnen.png)

2. Klicke links auf **Verbindungen & Daten**, dann auf **Verbindung
   anlegen** und auf **rest**. Fülle aus:
   - **Name**: `Bright Sky (DWD)`
   - **Adresse**: `https://api.brightsky.dev/`

   ![Formular der Verbindung](images/02-verbindung.png)

3. Klicke auf **Anlegen**.
   Unter **URL** steht **Nicht erreichbar (405)**. Das stimmt nicht: Der
   Dienst lehnt nur die Art der Prüfung ab. Die Datenquelle im nächsten
   Schritt funktioniert. Beachte die Meldung hier nicht
   ([#1447](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1447)).

   ![Die Meldung „Nicht erreichbar (405)“](images/03-nicht-erreichbar.png)

4. Klicke auf **Datenquelle anlegen** und auf **rest**. Fülle aus:
   - **Name**: `Messwerte Jena 1. Juli 2026`
   - **Verbindung**: `Bright Sky (DWD)`
   - **Resource Url**:
     `weather?lat=50.93&lon=11.59&date=2026-07-01&tz=Europe%2FBerlin`

   Die Parameter wählen den Ort (Jena), den Tag und die Zeitzone.

   ![Formular der Datenquelle](images/04-datenquelle.png)

5. Klicke auf **Anlegen**.
   Die Vorschau zeigt die Antwort: eine Liste `weather` mit 25 Einträgen und
   eine Liste `sources` mit den Stationen. Klicke auf den runden Knopf vor
   `"weather"`. Rechts steht jetzt nur noch die Liste der Messwerte.

   ![„weather“ ist gewählt](images/05-weather-waehlen.png)

6. Klicke im Hinweis oben auf **Speichern**.
   Diesmal behältst du die Auswahl: Die Datenquelle gibt nur die Liste
   `weather` weiter.

7. Klicke oben rechts auf **Widget daraus anlegen**, dann auf
   **Datentabelle** und auf **Anlegen**.
   Die Tabelle steht auf der Seite unter der Rundanzeige. Sie ist klein und
   zeigt alle 16 Spalten.

   ![Die neue Tabelle](images/06-tabelle-neu.png)

8. Fahre mit der Maus über die Tabelle und klicke auf **Einstellungen**.
   Klicke auf den Reiter **Daten**. Setze unter **Felder** ein Häkchen bei:
   `timestamp`, `temperature`, `precipitation`, `wind_speed`,
   `relative_humidity`.
   Die Vorschau links zeigt nur noch diese Spalten.

   ![Fünf Felder gewählt](images/07-felder.png)

9. Klicke auf **Fertig**. Klicke die Tabelle an. An ihren Ecken und Seiten
   erscheinen runde Griffe. Ziehe den Griff unten rechts nach rechts unten,
   bis alle Spalten Platz haben.

   ![Die Tabelle ist größer](images/08-groesse.png)

10. Klicke oben rechts auf **Ansicht**.

    ![Die Seite mit Rundanzeige und Tabelle](images/09-ansicht.png)

## Ergebnis

Die Seite zeigt die Rundanzeige aus Tutorial 03 und darunter eine Tabelle
mit den Messwerten vom 1. Juli 2026: Zeit, Temperatur (°C), Niederschlag
(mm), Wind (km/h) und Luftfeuchte (%).

> **Hinweis:** Die Spalten heißen wie die Felder der Daten, auf Englisch und
> ohne Einheit. Die Zeit steht im Format `2026-07-01T00:00:00+02:00`.
> Umbenennen und Formatieren geht noch nicht
> ([#1465](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1465)).

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 3: Die Prüfung meldet „Nicht erreichbar (405)“ für einen Dienst,
  der funktioniert.
  [#1447](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1447)
- Einleitung: Ob eine Tabelle mit einer Datenquelle etwas zeigen kann, sagt
  die App nicht. Mit den Spalten-Daten von Open-Meteo bleibt die Tabelle
  ohne Hinweis leer.
  [#1460](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1460)
- Schritte 8 bis 10: Spaltenköpfe sind Feldnamen, Zeiten stehen im
  ISO-Format, eine Spalte `index` kommt ungefragt dazu. Spalten wählt man an
  zwei Stellen, die verschieden arbeiten (Daten → Felder, Weiteres →
  Spalten).
  [#1465](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1465)
- Schritt 9: Ein neues Widget ist 300 × 150 Pixel groß, für eine Tabelle
  zu klein. Es steht direkt unter dem vorigen Widget. Die Griffe zum
  Ändern der Größe erscheinen erst nach einem Klick.
  [#1460](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1460)

## Weiter

[05 · Ein Diagramm einrichten](../05-diagramm/README.md)
