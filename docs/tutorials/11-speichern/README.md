# 11 · Speichern, ablegen, herunterladen

## Ziel

Du legst die Arbeit der Tutorials 01 bis 10 dauerhaft ab: Du überschreibst
den gespeicherten Stand mit dem aktuellen, lädst ihn als Datei herunter und
legst eine zweite Fassung daneben.

Die App merkt sich deine Arbeit über ein Neuladen hinweg. Das ist aber noch
kein gespeicherter **Stand**. Ein Stand ist eine abgelegte Fassung des ganzen
Arbeitsstands: Seiten, Widgets, Verbindungen, Datenquellen, Variablen. Er
liegt an einem **Ort**: im Browserspeicher, in einem Ordner auf dem Rechner
oder in einem Git-Repository.

## Voraussetzungen

- Die Tutorials [01](../01-verbindung-anlegen/README.md) bis
  [10](../10-erscheinungsbild/README.md) sind erledigt.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke oben links in der Werkzeugleiste auf **Speichern** (das
   Disketten-Symbol). Sein Hinweis sagt „Noch nirgends gespeichert —
   Speicherort wählen“. Es öffnet sich **Arbeitsstand speichern oder
   laden**. Links stehen die Orte, rechts die Stände im Browserspeicher.
   Dort liegt schon „Wetter%20Jena“ mit „1 Seite · 0 Widgets“.

   ![Der Speicher-Dialog](images/01-speicher.png)

2. Klicke auf den Stand. Er zeigt, was darin liegt: eine leere Seite, eine
   Verbindung, eine Datenquelle. Das ist das Board, wie es in Tutorial 01
   angelegt wurde. Alles danach ist noch nicht darin
   ([#1468](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1468)).

   ![Der alte Stand](images/02-alter-stand.png)

3. Klicke auf **Überschreiben**. Der Stand zeigt jetzt 2 Seiten, 6 Widgets,
   3 Verbindungen, 4 Datenquellen und 1 Variable, und er ist als
   **geladen** markiert.
   Achtung: **Überschreiben** fragt nicht nach.

   ![Der überschriebene Stand](images/03-ueberschrieben.png)

4. Klicke auf **Herunterladen**. Der Browser speichert den Stand als
   JSON-Datei. Mit ihr nimmst du das Board in einen anderen Browser mit.

   ![Herunterladen](images/04-herunterladen.png)

5. Klicke oben auf **← BrowserFileRepo**. Gib unter **Neuen Stand ablegen**
   als **Name** `wetter-jena-sicherung` ein und klicke auf **Ablegen**. Der
   Ort hält jetzt zwei Stände.
   Achtung: Der neue Stand ist danach **geladen**. Der Knopf „Speichern“
   schreibt ab jetzt in ihn, nicht mehr in „Wetter%20Jena“.

   ![Zwei Stände](images/05-zweiter-stand.png)

6. Klicke auf **Zurück zum Board**. Fahre mit der Maus über **Speichern**:
   Der Hinweis lautet jetzt „In „wetter-jena-sicherung“ speichern“. Ein
   Klick darauf speichert ohne weitere Frage.

   ![Der Knopf „Speichern“](images/06-speichern-knopf.png)

7. Öffne die Startseite: Gib in der Adresszeile die Adresse der App ohne
   Pfad ein (zum Beispiel `http://localhost:5175/`). Einen Knopf dafür gibt
   es bei offenem Board nicht
   ([#1435](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1435)).
   Klicke auf den Reiter **Speicher**. Dort stehen dieselben Orte und
   Stände. Mit **Laden** auf einem Stand öffnest du ihn statt des aktuellen
   Arbeitsstands.

   ![Die Stände auf der Startseite](images/07-startseite-speicher.png)

## Ergebnis

Die Arbeit liegt zweimal im Browserspeicher und einmal als Datei. Ab jetzt
speichert ein Klick auf **Speichern** in den geladenen Stand.

> **Hinweis:** Ein Stand im Browserspeicher gehört zu diesem Browser und
> dieser Adresse. Ein anderer Browser oder ein anderer Rechner sieht ihn
> nicht. Zum Weitergeben dient die heruntergeladene Datei. Ein
> **Git-Repository** als Ort braucht Zugangsdaten; das zeigt dieses
> Tutorial nicht.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritte 1 und 2: Der beim Anlegen gewählte Ort hält nur den Anfangsstand.
  „Speichern“ fragt trotzdem wieder nach einem Ort.
  [#1468](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1468)
- Schritte 3 und 5: „Überschreiben“ fragt nicht nach. „Ablegen“ ändert
  stillschweigend, wohin „Speichern“ schreibt. Stände zeigen kein Datum.
  [#1480](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1480)
- Schritte 1 und 4: Der Name erscheint als „Wetter%20Jena“, auch im
  Dateinamen der heruntergeladenen Datei.
  [#1450](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1450)
- Der Ort heißt „BrowserFileRepo“.
  [#1452](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1452)
- Schritt 7: Bei offenem Board führt kein Knopf zur Startseite zurück; das
  „D“ oben links ist kein Link.
  [#1435](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1435)
- Eine heruntergeladene Datei lässt sich in der App über HTTP noch nicht
  wieder öffnen (bekannt:
  [#1424](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1424)).

## Weiter

[12 · Weitere Verbindungen](../12-weitere-verbindungen/README.md)
