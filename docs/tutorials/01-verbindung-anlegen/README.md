# 01 · Eine Verbindung anlegen

## Ziel

Du legst ein Board an. Im Board legst du eine REST-Verbindung zum
Wetterdienst [Open-Meteo](https://open-meteo.com/) an. Die App prüft die
Adresse schon beim Eingeben. Danach fragst du in der Vorschau der Verbindung
die aktuelle Temperatur in Jena ab.

Eine **Verbindung** sagt, mit welchem Dienst das Board spricht: die
Basisadresse und das Protokoll. Daten für Widgets liest eine Datenquelle auf
dieser Verbindung. Sie legst du in
[Tutorial 02](../02-datenquelle-anlegen/README.md) an.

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
   Lass bei **Ablegen in** den vorgeschlagenen Ort **Dieser Browser** stehen:
   Das Board liegt dann im Speicher dieses Browsers.

   ![Dialog „Neues Board“](images/02-neues-board.png)

3. Klicke auf **Anlegen**.
   Die App öffnet die **Übersicht** des Boards. Unter **Erste Schritte** steht,
   was als Nächstes zu tun ist: eine Verbindung zu deinen Daten anlegen.

   ![Die Übersicht des neuen Boards mit „Erste Schritte“](images/03-erste-schritte.png)

4. Klicke auf **Verbindung anlegen**.
   Die App wechselt zu **Verbindungen & Daten** und öffnet den Dialog
   **Verbindung anlegen**. Er zeigt alle Verbindungstypen. Klicke auf **REST**.

   ![Verbindungstyp wählen](images/04-verbindungstyp.png)

5. Fülle das Formular aus:
   - **Name**: `Open-Meteo`
   - **Basisadresse**: `https://api.open-meteo.com/v1/`

   Die App prüft die Adresse, sobald du sie eingegeben hast. Sie meldet
   **Server erreichbar**. Darunter steht, dass die Basisadresse selbst keine
   Daten liefert (HTTP 404). Das ist bei vielen Diensten so; die Daten liegen
   auf Pfaden darunter.

   ![Name und Basisadresse, darunter die Prüfung](images/05-basisadresse.png)

6. Klicke auf **Anlegen**.
   Die Verbindung steht jetzt links im Baum. Rechts öffnet sie sich auf der
   **Vorschau**: Hier fragst du einen Pfad unter der Basisadresse ab. Noch
   fragt sie nichts ab. Sie sagt, was zu tun ist, und erklärt an einem
   Beispiel, wie Basisadresse und Pfad zusammen die Adresse ergeben.
   **Datenquelle daraus anlegen** ist noch grau: Es gibt noch keine Antwort.

   ![Die neue Verbindung öffnet sich auf ihrer Vorschau](images/06-vorschau.png)

7. Gib als **Pfad** `forecast?latitude=50.93&longitude=11.59&current=temperature_2m` ein und klicke auf **Abrufen**.
   Die App meldet **Antwort erhalten (200)** und zeigt die Antwort als Baum:
   den Ort, die Zeitzone und unter `current` die Temperatur von jetzt.
   **Datenquelle daraus anlegen** ist jetzt blau: Dieser Pfad liefert Daten.
   Die App merkt sich den Pfad in diesem Browser.

   ![Die Antwort des Dienstes als Baum](images/07-antwort.png)

8. Klicke oben links auf **Speichern** (das Symbol mit der Diskette).
   Der orange Punkt daran zeigt: Das Board hat Änderungen, die noch nicht
   gespeichert sind. Nach dem Klick zeigt das Symbol kurz einen Haken, und der
   Punkt ist weg. Das Board mit der Verbindung liegt jetzt in „Dieser
   Browser“. Tutorial 02 öffnet es von dort.

   ![Das Board ist gespeichert](images/08-speichern.png)

<!-- steps:end -->

## Ergebnis

Das Board „Wetter Jena“ hat eine Verbindung „Open-Meteo“. Ihre Vorschau
zeigt, was der Dienst unter einem Pfad antwortet. Das Board ist in **Dieser
Browser** gespeichert.

> **Tipp:** **Datenquelle daraus anlegen** macht aus dem abgefragten Pfad
> eine Datenquelle. Das zeigt Tutorial 02.

## Notizen zur Bedienbarkeit

Beim Schreiben aufgefallen: In diesem Tutorial ist zurzeit kein Punkt offen.

Erledigt seit der ersten Fassung dieses Tutorials: #1447, #1448, #1449, #1450, #1451, #1452, #1455, #1457, #1468, #1161.
Die Vorschau fragt beim Öffnen nicht mehr die Basisadresse ab. Das Beispiel nutzt
`api.example.com` und kein Pfad sieht wie ein vorbelegter Wert aus.
**Datenquelle daraus anlegen** geht erst nach einer Antwort mit Daten.

## Weiter

[02 · Eine Datenquelle anlegen und ansehen](../02-datenquelle-anlegen/README.md)
