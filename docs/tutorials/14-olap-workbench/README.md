# 14 · OLAP mit der MDX-Workbench

## Ziel

Du öffnest die **MDX-Workbench**, verbindest sie mit dem öffentlichen
Demo-Server eMondrian (Würfel „Sales“ aus der Beispieldatenbank FoodMart)
und führst eine Abfrage aus. Das Ergebnis siehst du als Pivot-Tabelle und
als Diagramm.

**OLAP-Würfel** halten Kennzahlen (Umsatz, Kunden, Gewinn) nach Dimensionen
(Zeit, Produkt, Region). Abgefragt werden sie mit **MDX** über das Protokoll
**XMLA**. Die Workbench ist ein eigenes Werkzeug neben dem Board: zum
Erkunden eines Würfels und zum Schreiben und Prüfen von MDX.

## Voraussetzungen

- Die App läuft. Ein Board braucht dieses Tutorial nicht.
- Ein aktueller Browser: Chrome oder Edge ab Version 116, Firefox ab 124,
  Safari ab 17.4. Ältere Browser scheitern an jeder XMLA-Anfrage
  ([#1487](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1487)).

## Schritte

1. Gib in der Adresszeile die Adresse der App mit `/workbench` ein (zum
   Beispiel `http://localhost:5175/workbench`). Ein Link dorthin fehlt in
   der App noch
   ([#1489](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1489)).
   Die Workbench begrüßt dich mit zwei Knöpfen.

   ![Die leere Workbench](images/01-workbench.png)

2. Klicke auf **eMondrian-Demo öffnen (FoodMart)**. Oben stehen jetzt
   Server, Katalog „FoodMart“ und Würfel „Sales“. Links steht der Würfel:
   **Measures** (Kennzahlen), **Sets** und **Dimensions**.

   ![Mit dem Demo-Server verbunden](images/02-verbunden.png)

3. Wähle in der Liste **Beispiele…** den ersten Eintrag, **Zwei Kennzahlen
   nach Elementen**. Der Editor zeigt die Abfrage: Kundenzahl und Gewinn
   (Spalten) für die Länder (Zeilen).

   ![Eine Beispielabfrage](images/03-beispiel.png)

4. Klicke auf **Ausführen** (oder **Strg+Enter**). Unten erscheint das
   Ergebnis als **Pivot**: 5.581 Kunden und 339.610,90 $ Gewinn in den USA.
   Daneben steht, wie lange die Abfrage gedauert hat.

   ![Das Ergebnis als Pivot-Tabelle](images/04-ergebnis.png)

5. Klicke unten auf **Diagramm**. Dasselbe Ergebnis erscheint als
   Balkendiagramm, gezeichnet mit dem Diagramm-Widget des Boards.

   ![Das Ergebnis als Diagramm](images/05-diagramm.png)

6. Klicke rechts oben auf **Builder**. Die Abfrage erscheint als Bausteine:
   was auf den Spalten steht, was auf den Zeilen, aus welchem Würfel. Hier
   lässt sich die Abfrage auch ohne MDX ändern, zum Beispiel mit **Achsen
   tauschen**.

   ![Die Abfrage im Builder](images/06-builder.png)

## Ergebnis

Du hast einen OLAP-Würfel erkundet und eine MDX-Abfrage ausgeführt. **Teilen**
neben **Ausführen** kopiert einen Link, der genau diese Abfrage öffnet.

> **Hinweis:** Im Board selbst gibt es dafür die Verbindung **xmla**, die
> Datenquelle **xmla** und das Widget **Pivot-Tabelle**. Eine Datenquelle
> mit selbst geschriebenem MDX zeigt dort zurzeit keine Daten
> ([#1488](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1488)).
> Darum zeigt dieses Tutorial die Workbench.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- Schritt 1: Die Workbench ist nur über die Adresse erreichbar, und von dort
  führt kein Weg zurück ins Board.
  [#1489](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1489)
- Voraussetzung: In Chrome 115 scheitert jede XMLA-Anfrage mit
  „AbortSignal.any is not a function“; der MDX-Editor startet nicht.
  [#1487](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1487)
- Im Board: Eine XMLA-Datenquelle mit geschriebenem MDX verliert die
  Einstellung „Geschriebenes MDX senden“. Vorschau und Pivot-Tabelle
  bleiben leer.
  [#1488](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1488)

## Weiter

[15 · Eine Startseite mit Text](../15-texte/README.md)
