# 01 · Eine Verbindung anlegen

## Ziel

Du legst ein Board an. Im Board legst du eine REST-Verbindung zum
Wetterdienst [Open-Meteo](https://open-meteo.com/) an. Danach prüfst du, ob
der Dienst erreichbar ist.

Eine **Verbindung** sagt, mit welchem Dienst das Board spricht: die
Basisadresse und das Protokoll. Daten liest erst eine Datenquelle auf dieser
Verbindung. Sie legst du in [Tutorial 02](../02-datenquelle-anlegen/README.md)
an.

## Voraussetzungen

- Die Daanse-Board-App läuft und ist im Browser geöffnet.
- Der Browser erreicht das Internet. Open-Meteo braucht keinen Schlüssel.
- Die Oberfläche ist auf Deutsch. Die Sprache wählst du oben rechts (`DE`).

## Schritte

<!-- steps:start -->

1. Öffne die Startseite der App. Ohne Board zeigt sie „Noch kein Board“.
   Klicke auf **Board anlegen**.

   ![Startseite ohne Board](images/01-start.png)

2. Gib als Name `Wetter Jena` ein.
   Lass bei „Ablegen in“ den vorgeschlagenen Ort stehen. Der Ort
   `BrowserFileRepo` ist der Speicher deines Browsers.

   ![Dialog „Neues Board“](images/02-neues-board.png)

3. Klicke auf **Anlegen**.
   Die App öffnet die erste Seite des Boards im Modus **Bearbeiten**. Links
   steht die Widget-Palette. Ganz links steht die Leiste mit den Bereichen
   des Boards.

   ![Das neue Board im Bearbeitungsmodus](images/03-board-offen.png)

4. Klicke in der Leiste links auf **Verbindungen & Daten** (das markierte
   Symbol).
   Der Bereich zeigt links einen Baum mit Verbindungen und Datenquellen.
   Ein neues Board enthält schon eine Beispielverbindung
   „Test Connection 01“. Du brauchst sie für die Tutorials nicht.

   ![Bereich „Verbindungen & Daten“](images/04-verbindungen-und-daten.png)

5. Klicke über dem Baum auf **Verbindung anlegen** (das Symbol mit dem
   Kettenglied).
   Der Dialog zeigt alle Verbindungstypen. Klicke auf **rest**.

   ![Verbindungstyp wählen](images/05-verbindungstyp.png)

6. Fülle das Formular aus:
   - **Name**: `Open-Meteo`
   - **Adresse**: `https://api.open-meteo.com/`

   Die Adresse ist die Basisadresse des Dienstes. Den Pfad zu den Daten gibt
   später die Datenquelle an.

   ![Formular der REST-Verbindung](images/06-rest-formular.png)

7. Klicke auf **Anlegen**.
   Die Verbindung steht jetzt im Baum. Rechts öffnen sich ihre
   Einstellungen. Unter dem Feld **URL** prüft die App die Adresse. Warte, bis
   dort **Erreichbar (200)** steht.

   ![Die Verbindung ist angelegt und erreichbar](images/07-verbindung-erreichbar.png)

<!-- steps:end -->

## Ergebnis

Das Board „Wetter Jena“ hat eine Verbindung „Open-Meteo“. Die App hat die
Adresse geprüft: Der Dienst antwortet. Nach dem Neuladen der Seite ist die
Verbindung noch da. Im Speicher abgelegt ist der Stand damit aber noch nicht:
Das zeigt Tutorial 12 ([#1468](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1468)).

> **Hinweis:** Die Prüfung fragt genau die eingegebene Adresse ab. Viele
> Dienste antworten auf ihre Basisadresse mit einem Fehler, zum Beispiel
> `https://api.open-meteo.com/v1/` mit 404. Dann steht dort
> **Nicht erreichbar (404)**, obwohl die Datenquellen später funktionieren
> ([#1447](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1447)).

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 3: Ein neues Board öffnet eine leere Seite im Bearbeitungsmodus.
  Der erste sinnvolle Schritt ist aber eine Verbindung. Der Weg dorthin ist
  ein Symbol ohne sichtbare Beschriftung. [#1455](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1455)
- Schritt 2: „Ablegen in“ nennt den Speicherort mit seiner technischen
  Kennung `BrowserFileRepo`. [#1452](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1452)
- Schritt 4: Jeder neue Arbeitsstand enthält eine Test-Verbindung und eine
  Test-Datenquelle, die niemand angelegt hat. [#1451](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1451)
- Schritt 5: Die Beschreibungen der Verbindungstypen sind englisch. Die
  Typnamen sind technische Kennungen. [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)
- Schritt 6 und 7: Dasselbe Feld heißt im Dialog „Adresse“ und in den
  Einstellungen „URL“. [#1449](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1449)
- Schritt 7: Die Prüfung meldet „Nicht erreichbar (404)“ für Dienste, die
  funktionieren. Der Dialog selbst prüft die Adresse nicht. [#1447](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1447)
- Schritt 7: Die Einstellungen beginnen mit der technischen UID als
  bearbeitbarem Feld. [#1457](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1457)
- Eine Verbindung hat keine Vorschau. Daten sieht man erst an einer
  Datenquelle. [#1161](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1161)
- Die App merkt sich die Arbeit über ein Neuladen hinweg, legt sie aber
  nicht im gewählten Speicherort ab. Der Knopf „Speichern“ fragt wieder nach
  einem Ort. [#1468](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1468)
- Der Speicher-Dialog zeigt den Namen „Wetter Jena“ als
  „Wetter%20Jena“. [#1450](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1450)

## Weiter

[02 · Eine Datenquelle anlegen und ansehen](../02-datenquelle-anlegen/README.md)
