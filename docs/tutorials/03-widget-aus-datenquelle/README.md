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

## Schritte

<!-- steps:start -->

1. Öffne die Startseite der App und klicke beim Board „Wetter Jena“ auf
   **Öffnen**.

   ![Die Startseite mit dem Board](images/01-board-oeffnen.png)

2. Klicke links in der Leiste auf **Verbindungen & Daten** und im Baum auf
   **Temperatur Jena**. Klicke oben rechts auf **Widget daraus anlegen**.
   Ein Widget braucht eine Seite, auf der es steht. Das Board hat noch keine.
   Der Dialog sagt das und bietet **Seite anlegen** an. Klicke darauf.

   ![Der Dialog: das Board hat noch keine Seite](images/02-keine-seite.png)

3. Ein kleiner Dialog fragt nach dem Namen der Seite. Er schlägt
   „Seite 1“ vor. Lass den Namen so und klicke auf **Anlegen**.

   ![Der Dialog „Seite anlegen“ mit dem Namen „Seite 1“](images/03-seite-benennen.png)

4. Der Dialog zeigt jetzt die Widgets, die diese Daten lesen können.
   Unter **Auf welche Seite** steht schon die neue Seite „Seite 1“. Klicke auf
   **Rundanzeige**.

   ![Rundanzeige und Seite gewählt](images/04-rundanzeige-waehlen.png)

5. Klicke auf **Anlegen**.
   Die App öffnet die Seite im Modus **Bearbeiten**. Die Rundanzeige steht oben
   links und zeigt noch „–“: Sie weiß noch nicht, welchen Wert sie zeigen soll.
   Fahre mit der Maus über das Widget. Das erste Symbol der Leiste (Zahnrad)
   heißt **Einstellungen**.

   ![Die Rundanzeige auf der Seite, noch ohne Wert](images/05-widget-auf-der-seite.png)

6. Klicke auf **Einstellungen** und rechts auf den Reiter **Daten**.
   Unter **Datenquelle** steht schon „Temperatur Jena“. Darunter steht die Antwort
   der Datenquelle als Baum.

   ![Der Reiter „Daten“ mit der Antwort der Datenquelle](images/06-daten.png)

7. Klicke im Baum auf **current**.
   Unter **Das erhält das Widget** stehen jetzt nur noch die Werte von
   jetzt: die Uhrzeit (`time`), der Abstand der Messung (`interval`) und
   die Temperatur (`temperature_2m`).

   ![„current“ ist gewählt](images/07-auswahl.png)

8. Klicke auf den Reiter **Darstellung**. Fülle aus:
   - **Wert**: `$value.temperature_2m`
   - **Untere Grenze**: `-20`
   - **Obere Grenze**: `40`

   `$value` steht für das, was das Widget bekommt. `.temperature_2m` wählt
   daraus das Feld mit der Temperatur. Links zeigt die Vorschau sofort die
   Zahl.

   ![Wert und Grenzen](images/08-wert.png)

9. Scrolle nach unten zu **Beschriftung**. Fülle aus:
   - **Nachkommastellen**: `1`
   - **Einheit**: `°C`
   - **Bildunterschrift**: `Jena, jetzt`

   ![Nachkommastellen, Einheit, Bildunterschrift](images/09-beschriftung.png)

10. Klicke unten auf **Fertig**.
    Die Einstellungen schließen sich. Die Rundanzeige auf der Seite zeigt
    jetzt die Temperatur.

    ![Die Rundanzeige auf der Seite](images/10-fertig.png)

11. Klicke oben rechts auf **Ansicht**.
    So sieht die Seite für alle aus, die das Board nur ansehen.

    ![Die fertige Seite in der Ansicht](images/11-ansicht.png)

12. Klicke oben links auf **Speichern** (das Symbol mit der Diskette).
    Der orange Punkt daran zeigt, dass die neue Seite und die Rundanzeige noch
    nicht gespeichert sind. Nach dem Klick ist der Punkt weg. Öffnest du das
    Board wieder von der Startseite, steht die Rundanzeige auf „Seite 1“.

    ![Das Board ist gespeichert](images/12-speichern.png)

<!-- steps:end -->

## Ergebnis

Das Board hat eine Seite, „Seite 1“. Sie zeigt eine Rundanzeige mit der Temperatur in Jena.
Die Rundanzeige liest aus „Temperatur Jena“ nur den Teil `current` und zeigt
daraus das Feld `temperature_2m`. Nach dem Neuladen ist die Rundanzeige noch
da.

> **Tipp:** Mit **Verwerfen** statt **Fertig** schließt du die
> Einstellungen, ohne etwas zu ändern. Änderungen greifen erst mit
> **Fertig**.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 4: Der Dialog bietet 19 Widgets an, darunter Video, Lichtquelle
  und Routing. Das Diagramm fehlt.
  [#1460](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1460)
- Schritt 5: Die Symbolleiste des Widgets liegt über dem Widget und
  verdeckt es fast ganz. Fünf von sieben Symbolen ordnen nur die Ebenen.
  [#1464](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1464)
- Schritte 5 bis 8: Die Rundanzeige zeigt „–“ ohne Hinweis. Die
  Einstellungen öffnen auf „Darstellung“, nicht auf „Daten“. Der Wert
  braucht die Schreibweise `$value.feld`, und das Feld „Wert“ ist leer.
  [#1461](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1461)
- Schritt 11: Die Farben der Rundanzeige folgen nicht dem Theme. Die Spur
  ist im dunklen Theme fast weiß.
  [#1462](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1462)

Erledigt seit der ersten Fassung: Ohne Seite bietet **Widget daraus
anlegen** jetzt selbst **Seite anlegen** an
([#1498](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1498)). Der Titel der Einstellungen zeigt den
Namen des Widgets statt der Kennung `li_…`
([#1457](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1457)). Die Hinweise unter den Feldern sind deutsch
([#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)).

## Weiter

[04 · Messwerte als Tabelle](../04-tabelle/README.md)
