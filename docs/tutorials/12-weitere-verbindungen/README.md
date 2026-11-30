# 12 · Weitere Verbindungen: GraphQL und Endpunkte suchen

## Ziel

Du verbindest das Board mit einer **GraphQL**-Schnittstelle und fragst die
Länder Europas ab. Danach suchst du im Katalog **GovData** nach offenen
Daten zum Thema Wetter.

Außer REST kennt die App diese Verbindungstypen:

| Typ | Wofür |
|-----|-------|
| `graphql` | Abfragen an eine GraphQL-Schnittstelle |
| `rss` | Nachrichten-Feeds (RSS, Atom) |
| `ws` | WebSocket: der Server schickt neue Werte von selbst |
| `mqtt` | Messwerte über einen MQTT-Broker, ebenfalls ohne Nachfragen |
| `xmla` | OLAP-Würfel, siehe Tutorial 14 |

## Voraussetzungen

- Ein Board ist geöffnet (Startseite → **Öffnen**). Dieses Tutorial
  baut auf [Tutorial 11](../11-speichern/README.md) auf, braucht aber keine
  Inhalte daraus.

## Schritte

1. Klicke auf **Verbindungen & Daten**, dann auf **Verbindung anlegen** und
   auf **graphql**. Fülle aus:
   - **Name**: `Countries API`
   - **Url**: `https://countries.trevorblades.com/`

   Klicke auf **Anlegen**.

   ![Eine GraphQL-Verbindung](images/01-graphql-verbindung.png)

2. Klicke auf **Datenquelle anlegen** und auf **graphql**. Fülle aus:
   - **Name**: `Länder Europas`
   - **Verbindung**: `Countries API`
   - **Query**:
     `{ countries(filter: { continent: { eq: "EU" } }) { name capital currency } }`

   Die Abfrage fragt nach allen Ländern Europas, je mit Name, Hauptstadt
   und Währung.

   ![Eine GraphQL-Datenquelle](images/02-graphql-datenquelle.png)

3. Klicke auf **Anlegen**. Die **Vorschau** ist ein GraphiQL-Editor. Klicke
   auf den runden Knopf **▶**. Rechts erscheint die Antwort: eine Liste
   `countries`.

   ![Die Antwort in GraphiQL](images/03-graphiql.png)

4. Klicke über dem Baum auf **Endpunkte suchen** (das Lupen-Symbol mit dem
   Globus). Gib `Wetter` ein und drücke **Enter**. Die App sucht im Katalog
   GovData und zeigt passende Datensätze mit Format, Herausgeber und
   Datum. **Filter** schränkt nach Format und Kartenausschnitt ein.

   ![Die Suche nach Wetterdaten](images/04-endpunkte-suchen.png)

   Ein Klick auf einen Treffer und **Weiter** legen daraus eine Verbindung
   und eine Datenquelle an. Bei vielen Treffern endet das mit „Nicht
   erreichbar (Fehler)“: Der Server erlaubt keinen Zugriff aus dem Browser
   (CORS)
   ([#1482](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1482)).

## Ergebnis

Das Board hat eine GraphQL-Verbindung mit einer Datenquelle. Du weißt, wo
die Suche nach offenen Daten liegt und wo ihre Grenzen sind.

> **Hinweis:** Die Liste der Länder lässt sich noch nicht als Tabelle
> zeigen: Eine GraphQL-Datenquelle bietet keine Tabelle an
> ([#1483](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1483)).
> RSS-Feeds lassen sich zurzeit gar nicht laden
> ([#1481](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1481)).
> Darum zeigt dieses Tutorial kein Widget.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen. Jeder Punkt hat ein Ticket.

- RSS: Jede Anfrage geht über einen öffentlichen Demo-Proxy, der mit 403
  ablehnt. Die Vorschau bleibt ohne Meldung leer.
  [#1481](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1481)
- Schritte 2 und 3: Das Feld **Query** ist einzeilig. GraphiQL ist hell und
  englisch, läuft erst nach Klick und meldet Fehler in der Konsole. Eine
  Liste lässt sich nicht als Tabelle zeigen.
  [#1483](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1483)
- Schritt 4: Die Suche startet nur mit Enter. Beschreibungen zeigen rohes
  Markdown und HTML, Formate als lange URIs. Gefundene Endpunkte scheitern
  oft an CORS, ohne Erklärung.
  [#1482](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1482)
- Im Baum steht unter einer Datenquelle „2 Boards · 3 Widgets“, obwohl es
  ein Board mit zwei Seiten ist.
  [#1484](https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/issues/1484)

## Weiter

[13 · Geodaten: eine WFS-Datenquelle](../13-geodaten/README.md)
