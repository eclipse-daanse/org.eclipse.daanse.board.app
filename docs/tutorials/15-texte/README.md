# 15 · Eine Startseite mit Text

## Ziel

Du legst eine Seite „Start“ an und schreibst darauf mit dem Widget
**Markdown**, was das Board zeigt. So findet sich jemand, der das Board zum
ersten Mal öffnet, zurecht.

**Markdown** ist eine einfache Schreibweise für formatierten Text: `#` für
eine Überschrift, `**fett**`, `-` für eine Aufzählung.

## Voraussetzungen

- [Tutorial 06](../06-seiten/README.md) ist erledigt: Du kennst Seiten und
  ihre Einstellungen. Das Board hat die Seiten „Jetzt“ und „Verlauf“.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke auf **Seiten** und auf die Karte **Neue Seite – Leer starten**.
   Öffne **Seite einrichten** und gib als **Name** `Start` ein. Klicke auf
   **Fertig**.

   ![Die Seite „Start“](images/01-seite-start.png)

2. Ziehe aus der Widget-Palette **Markdown** auf die Seite.
   Das Widget erscheint als weiße Fläche.

   ![Das Markdown-Widget](images/02-markdown.png)

3. Öffne die **Einstellungen** des Widgets. Klicke rechts in das weiße
   Eingabefeld und schreibe:

   ```markdown
   # Wetter in Jena

   Dieses Board zeigt das Wetter in Jena:

   - **Jetzt**: die aktuelle Temperatur von Open-Meteo
   - **Verlauf**: Messwerte des DWD vom 1. Juli 2026 über Bright Sky
   ```

   Nach **Enter** in einer Aufzählung setzt der Editor das `-` für die
   nächste Zeile selbst. Klicke auf **Fertig**.

   ![Der Text im Editor](images/03-text.png)

4. Ziehe das Widget an seiner unteren rechten Ecke größer. Klicke oben
   rechts auf **Ansicht**. Erst hier erscheint der Text.

   ![Die Startseite in der Ansicht](images/04-ansicht.png)

## Ergebnis

Das Board hat eine Seite „Start“ mit einer kurzen Beschreibung. Mit der
Seitenliste (Tutorial 06) wechselst du von dort zu „Jetzt“ und „Verlauf“.

> **Hinweis:** Im Modus „Bearbeiten“ und in der Vorschau der Einstellungen
> bleibt das Widget leer und weiß
> ([#1490](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1490)).
> Das Widget **Seite**, das eine andere Seite einbettet, zeigt zurzeit nur
> einen leeren Rahmen
> ([#1232](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1232)).
> Darum zeigt dieses Tutorial es nicht.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritte 2 bis 4: Das Markdown-Widget ist beim Bearbeiten leer und weiß,
  der Text erscheint nur in der Ansicht. Widget und Editor folgen nicht dem
  Theme. Der Editor markiert deutsche Wörter als Fehler.
  [#1490](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1490)
- Das Widget **Seite** zeigt statt der eingebetteten Seite nur deren
  Kennung und eine leere Fläche.
  [#1232](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1232)
- Auch hier heißt die neue Seite zuerst „Neue Seite“.
  [#1471](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1471)

## Weiter

Zurück zur [Übersicht aller Tutorials](../README.md).
