# 03 · Ein Widget aus einer Datenquelle anlegen

## Ziel

Du legst aus der Datenquelle „Temperatur Jena“ eine **Rundanzeige** an. Sie
zeigt die Temperatur von jetzt in °C. Dabei lernst du die Einstellungen
eines Widgets kennen: welchen Teil der Daten es bekommt und wie es ihn
zeigt.

Ein **Widget** ist ein Element auf einer Seite: eine Anzeige, ein Diagramm,
eine Tabelle. Es liest aus genau einer Datenquelle. Welchen Teil der
Antwort es nimmt, stellst du am Widget ein.

## Voraussetzungen

- [Tutorial 02](../02-datenquelle-anlegen/README.md) ist erledigt: Das Board
  „Wetter Jena“ hat die Datenquelle „Temperatur Jena“. Die Datenquelle gibt
  die ganze Antwort weiter.
- Der Bereich **Verbindungen & Daten** ist geöffnet.

## Schritte

1. Klicke im Baum auf **Temperatur Jena**.
   Klicke oben rechts auf **Widget daraus anlegen**.
   Der Dialog zeigt die Widgets, die diese Daten lesen können.

   ![Widget wählen](images/01-widget-waehlen.png)

2. Klicke auf **Rundanzeige**.
   Unter **Auf welche Seite** steht „Neue Seite“. Das ist die erste Seite
   des Boards; Tutorial 01 hat sie mit dem Board angelegt.

   ![Rundanzeige und Seite gewählt](images/02-seite-waehlen.png)

3. Klicke auf **Anlegen**.
   Die App öffnet die Seite im Modus **Bearbeiten**. Die Rundanzeige steht
   oben links und zeigt noch „–“: Sie weiß noch nicht, welchen Wert sie
   zeigen soll. Fahre mit der Maus über das Widget. Eine Leiste mit
   Symbolen erscheint. Das erste Symbol (Zahnrad) heißt **Einstellungen**.

   ![Das Widget auf der Seite](images/03-widget-auf-der-seite.png)

4. Klicke auf **Einstellungen**. Klicke dann rechts auf den Reiter **Daten**.
   Unter **Datenquelle** steht schon „Temperatur Jena“. Darunter steht die
   Antwort der Datenquelle als Baum.

   ![Reiter „Daten“](images/04-daten.png)

5. Klicke im Baum auf **current**.
   Unter **Das erhält das Widget** stehen jetzt nur noch die Werte von
   jetzt: die Uhrzeit (`time`), der Abstand der Messung (`interval`) und
   die Temperatur (`temperature_2m`).

   ![„current“ ist gewählt](images/05-auswahl.png)

6. Klicke auf den Reiter **Darstellung**. Fülle aus:
   - **Wert**: `$value.temperature_2m`
   - **Untere Grenze**: `-20`
   - **Obere Grenze**: `40`

   `$value` steht für das, was das Widget bekommt. `.temperature_2m` wählt
   daraus das Feld mit der Temperatur. Links zeigt die Vorschau sofort die
   Zahl.

   ![Wert und Grenzen](images/06-wert.png)

7. Scrolle nach unten zu **Beschriftung**. Fülle aus:
   - **Nachkommastellen**: `1`
   - **Einheit**: `°C`
   - **Bildunterschrift**: `Jena, jetzt`

   ![Beschriftung](images/07-beschriftung.png)

8. Klicke unten auf **Fertig**.
   Die Einstellungen schließen sich. Die Rundanzeige auf der Seite zeigt
   jetzt die Temperatur.

   ![Die Rundanzeige auf der Seite](images/08-fertig.png)

9. Klicke oben rechts auf **Ansicht**.
   So sieht die Seite für alle aus, die das Board nur ansehen.

   ![Die fertige Seite in der Ansicht](images/09-ansicht.png)

## Ergebnis

Die Seite „Neue Seite“ zeigt eine Rundanzeige mit der Temperatur in Jena.
Die Rundanzeige liest aus „Temperatur Jena“ nur den Teil `current` und zeigt
daraus das Feld `temperature_2m`. Die App legt den Stand im Browserspeicher
ab. Nach dem Neuladen ist die Rundanzeige noch da.

> **Tipp:** Mit **Verwerfen** statt **Fertig** schließt du die
> Einstellungen, ohne etwas zu ändern. Änderungen greifen erst mit
> **Fertig**.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 1: Der Dialog bietet 19 Widgets an, darunter Video, Lichtquelle
  und Routing. Das Diagramm fehlt. Die Datentabelle wird angeboten, bleibt
  mit diesen Daten aber leer und sagt nicht, warum.
  [#1460](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1460)
- Schritt 3: Die Symbolleiste des Widgets liegt über dem Widget und
  verdeckt es fast ganz. Fünf von sieben Symbolen ordnen nur die Ebenen.
  [#1464](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1464)
- Schritte 3 bis 6: Die Rundanzeige zeigt „–“ ohne Hinweis. Die
  Einstellungen öffnen auf „Darstellung“, nicht auf „Daten“. Eine einzelne
  Zahl im Baum lässt sich nicht anklicken. Der Wert braucht die Schreibweise
  `$value.feld`, und das Feld „Wert“ ist leer.
  [#1461](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1461)
- Schritte 4 bis 7: Der Titel der Einstellungen zeigt die technische
  Kennung des Widgets (`li_…`).
  [#1457](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1457)
- Schritte 6 und 7: Die Hinweise unter den Feldern sind englisch.
  [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)
- Schritt 9: Die Farben der Rundanzeige folgen nicht dem Theme. Die Spur
  ist im dunklen Theme fast weiß.
  [#1462](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1462)
- Nebenbei: **Speichern** in den Einstellungen einer Datenquelle schließt
  die Ansicht. Danach fehlt **Widget daraus anlegen**, bis du die
  Datenquelle wieder wählst.
  [#1463](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1463)

## Weiter

[04 · Messwerte als Tabelle](../04-tabelle/README.md)
