# 10 · Erscheinungsbild und Sprache

## Ziel

Du schaltest die App auf ein helles Thema, änderst eine einzelne Farbe und
siehst das Board im neuen Aussehen. Zum Schluss findest du die Auswahl der
Sprache.

Ein **Thema** legt alle Farben, Schriften und Formen der App fest. Einzelne
Werte (**Tokens**) lassen sich darüber ändern. Thema und Sprache gelten für
diesen Browser, nicht für ein Board: Wer das Board in einem anderen Browser
öffnet, sieht es in seinem eigenen Thema.

## Voraussetzungen

- [Tutorial 09](../09-ereignisse/README.md) ist erledigt (für dieses
  Tutorial genügt ein Board mit einer Seite).
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke oben rechts auf **Erscheinungsbild** (das halb gefüllte Kreis-
   Symbol). Links stehen die Themen, rechts die Tokens des aktiven Themas.
   Das Thema **Messwarte** ist aktiv: dunkler Grund für Boards, die lange
   laufen.

   ![Der Bereich „Erscheinungsbild“](images/01-erscheinungsbild.png)

2. Klicke auf **Messwarte hell**. Die ganze App wird sofort hell.

   ![Das helle Thema](images/02-hell.png)

3. Klappe rechts **Text und Akzent** auf. Gib bei `--color-accent` den Wert
   `#2e7d32` ein und drücke **Enter**. Die Akzentfarbe (aktive Knöpfe,
   Auswahl) ist jetzt grün. Oben steht „1 Wert geändert“ und daneben **Alle
   zurücksetzen**.

   ![Eine geänderte Akzentfarbe](images/03-akzent.png)

4. Klicke oben auf **Elemente**. Die Seite zeigt Knöpfe, Eingaben und
   Schalter im neuen Aussehen.

   ![Die Elemente im neuen Aussehen](images/04-elemente.png)

5. Öffne die Seite **Jetzt** in der **Ansicht**. Das Board erscheint hell.
   Der Bogen der Rundanzeige bleibt blau: Diese Farbe ist im Widget selbst
   eingestellt, nicht im Thema.

   ![Das Board im hellen Thema](images/05-board-hell.png)

6. Klicke oben rechts auf **DE**. Das Menü bietet **Deutsch** und
   **English**. Die Wahl gilt sofort und bleibt über ein Neuladen erhalten.
   Bleib für die Tutorials bei **Deutsch**.

   ![Die Sprache wählen](images/06-sprache.png)

Zum Schluss: Öffne wieder **Erscheinungsbild**, klicke auf **Alle
zurücksetzen** und dann auf **Messwarte**. So sehen die folgenden Tutorials
aus wie die Bilder.

## Ergebnis

Du kennst die vier Themen, kannst einzelne Farben ändern und zurücksetzen und
weißt, wo die Sprache eingestellt wird.

> **Tipp:** **Als JSON kopieren** legt die Tokens als JSON in die
> Zwischenablage. So kannst du ein angepasstes Aussehen weitergeben.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Einleitung, Schritt 5: Ein Board kann kein Thema mitbringen. Thema und
  Tokens gelten im Browser für alle Boards. Die Seite sagt das nicht.
  [#1479](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1479)
- Schritt 5: Farben, die im Widget stehen (Bogen der Rundanzeige), folgen
  dem Thema nicht.
  [#1462](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1462)

## Weiter

[11 · Speichern, ablegen, herunterladen](../11-speichern/README.md)
