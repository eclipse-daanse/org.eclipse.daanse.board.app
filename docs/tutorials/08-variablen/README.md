# 08 · Variablen und Steuerelemente

## Ziel

Du legst eine Variable „Skala“ an. Sie hält die obere Grenze der Rundanzeige
auf der Seite „Jetzt“. Eine **Auswahlliste** auf derselben Seite schreibt in
die Variable. Wer das Board ansieht, wählt damit „bis 20 °C“ oder „bis
40 °C“, und die Rundanzeige passt ihren Bogen an.

Eine **Variable** ist ein benannter Wert. Widgets lesen ihn statt eines
festen Werts. **Steuerelemente** (Auswahlliste, Schieberegler, Schaltfläche,
Umschalter …) schreiben in Variablen. So reagiert eine Seite auf Eingaben.

## Voraussetzungen

- [Tutorial 07](../07-widgets-anordnen/README.md) ist erledigt: Die Seite
  „Jetzt“ hat die Rundanzeige aus Tutorial 03.
- Das Board ist geöffnet (Startseite → **Öffnen**).

## Schritte

1. Klicke links in der Leiste auf **Variablen** (das Zahnrad-Symbol).
   Die Liste ist noch leer. Klicke auf **Variable anlegen**.

   ![Der Bereich „Variablen“](images/01-variablen.png)

2. Fülle aus:
   - **Typ**: `ConstantVariable` (ein fester Wert)
   - **Name**: `Skala` (statt des vorgeschlagenen Namens)
   - **Wert**: `40`

   **Gilt** und **Beschreibbar** bleiben bei **Überall** und **Von außen
   beschreibbar**.

   ![Die neue Variable](images/02-variable.png)

3. Klicke auf **Anlegen**. Die Variable steht in der Liste, mit ihrem Wert.

   ![Die Variable in der Liste](images/03-liste.png)

4. Öffne die Seite **Jetzt** im Modus **Bearbeiten** (Seiten → Karte „Jetzt“
   → **Bearbeiten**). Öffne die **Einstellungen** der Rundanzeige, Reiter
   **Darstellung**. Klicke rechts neben **Obere Grenze** auf **{x}**
   („An eine Variable binden“). Aus dem Zahlenfeld wird eine Auswahl. Wähle
   `Skala`. Klicke auf **Fertig**.

   ![Die obere Grenze liest die Variable](images/04-binden.png)

5. Ziehe aus der Widget-Palette die **Auswahlliste** auf die freie Fläche
   rechts neben die Rundanzeige.

   ![Die Auswahlliste auf der Seite](images/05-auswahlliste.png)

6. Öffne die **Einstellungen** der Auswahlliste, Reiter **Darstellung**.
   Klicke bei **Feste Optionen** zweimal auf **Hinzufügen** und fülle die
   beiden Einträge aus:
   - **Beschriftung** `bis 20 °C`, **Wert** `20`
   - **Beschriftung** `bis 40 °C`, **Wert** `40`

   ![Zwei Optionen](images/06-optionen.png)

7. Klicke unter **Auswahl** rechts neben **Schreibt in Variable** auf
   **{x}** und wähle `Skala`. Klicke auf **Fertig**.

   ![Die Auswahlliste schreibt in „Skala“](images/07-schreibt-in.png)

8. Klicke oben rechts auf **Ansicht**. Wähle in der Auswahlliste
   **bis 20 °C**. Der Bogen der Rundanzeige reicht jetzt nur bis 20 °C und
   ist darum weiter gefüllt.

   ![Die Rundanzeige folgt der Auswahl](images/08-ansicht.png)

## Ergebnis

Die Seite „Jetzt“ hat eine Auswahlliste. Sie schreibt in die Variable
„Skala“, und die Rundanzeige liest daraus ihre obere Grenze. Dasselbe geht
mit jedem Feld, das ein **{x}** hat, und mit den anderen Steuerelementen der
Palette: Schieberegler, Zahlenfeld, Umschalter, Schaltfläche.

> **Achtung:** Ändere den Wert einer Variablen nicht im Bereich
> „Variablen“: Die Änderung kommt bei den Widgets nicht an, auch nicht nach
> einem Neuladen
> ([#1476](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1476)).
> Berechnete Variablen (`ComputedVariable`) können andere Variablen noch
> nicht lesen
> ([#1475](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1475)).
> Darum zeigt dieses Tutorial nur feste Variablen.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Berechnete Variablen lesen andere Variablen als `undefined`.
  [#1475](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1475)
- Ein im Bereich „Variablen“ geänderter Wert erreicht gebundene Widgets
  nicht. Nach einem Neuladen zeigt die Liste keine Werte mehr.
  [#1476](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1476)
- Schritte 1 bis 4: Die Leiste sagt „Variablen“, der Pfad oben
  „Konfiguration“. Die Typen heißen wie Klassen (`ConstantVariable`). „Gilt“
  bietet Seiten an, der Text spricht von Boards. Der Name ist zufällig
  vorbelegt. Dass eine Variable über **{x}** in ein Widget kommt, sagt der
  Bereich nicht.
  [#1477](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1477)
- Schritte 4 bis 7: Die Hinweise unter den Feldern sind englisch.
  [#1448](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1448)

## Weiter

[09 · Ereignisse](../09-ereignisse/README.md)
