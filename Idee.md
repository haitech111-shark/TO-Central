# Die Idee hinter TO-Central

TO-Central soll für **Törn On!** der gemeinsame Einstieg für Probe, Bühne und Bandorganisation werden. Der erste Funktionsbereich sind die Setlisten. Booking und die Organisation rund um Auftritte können später dazukommen.

## Repertoire, Set und Live-Playlist

- **Repertoire:** Jeder Song wird einmal gepflegt. Pro Song kann es ein allgemeines Lead-Sheet und Fassungen für die einzelnen Besetzungsrollen geben, zum Beispiel mit eigenen Notizen.
- **Set:** Eine vorbereitete Songfolge für Probe oder Auftritt. Die Band kann Songs aus dem Repertoire hinzufügen, sortieren und Zugaben vorsehen. Der PDF-Export liefert eine gut lesbare Übersicht der Songfolge.
- **Live-Playlist:** Die Reihenfolge für den laufenden Auftritt. Ein vorbereitetes Set lässt sich als Ausgangspunkt laden. Zusätzliche Songs können eingefügt und Einträge umsortiert oder übersprungen werden. Das gespeicherte Set bleibt dabei erhalten.

Der aktuelle Song verweist auf einen konkreten Playlist-Eintrag. So bleibt beim Umsortieren eindeutig, welches Vorkommen gerade gespielt wird, auch wenn derselbe Song mehrfach in der Playlist steht.

## Setlisten planen und drucken

Eine Set-Sammlung bündelt Sets für eine Veranstaltung oder einen Anlass. Für eine Karnevalsparty können zum Beispiel die vorhandenen Sets B und B2 mit neu angelegten Sets „Karneval 1“, „Karneval 2“ und „Malle Hits“ kombiniert werden. Sammlungen verwenden gemeinsame Sets und haben jeweils eine eigene Reihenfolge für Vorschau und PDF. Änderungen an einem wiederverwendeten Set sind in allen zugehörigen Sammlungen sichtbar.

Im Planungsmodus bleibt das durchsuchbare Repertoire neben den Sets sichtbar. Songs lassen sich per Drag-and-drop aus dem Repertoire in ein Set aufnehmen und innerhalb eines Sets oder zwischen Sets verschieben. Auf Geräten mit Touch-Bedienung sind dieselben Änderungen auch über Aktionen am Song möglich. Die laufende Position im Set passt sich beim Verschieben an. Die bisherigen festen Songnummern entfallen aus Planer und Ausdruck.

Das Repertoire lässt sich alphabetisch in beide Richtungen sortieren. Im Songdialog haben Bearbeiten und Zuordnen jeweils eine eigene Aktion. Sets lassen sich auf der Arbeitsfläche einklappen und verschieben. Ein Song kann auf die Titelanzahl eines eingeklappten Sets gezogen werden. Er wird am Ende eingefügt und das Set klappt auf. Die Anordnung der Karten dient der Bearbeitung. Die Positionsnummer am Set ändert separat seine Reihenfolge in der Vorschau und im PDF. Die Spalten werden von oben nach unten befüllt, dann von links nach rechts.

Die Gesangsbesetzung ist pro Song hinterlegt. Rote Songtitel markieren Songs der Sängerin, schwarze Titel Songs des Keyboarders oder anderer Personen. Die Farben machen beim Umsortieren und auf dem Ausdruck sichtbar, wenn viele Songs der Sängerin aufeinanderfolgen.

Eine gemeinsame Druckansicht mit PDF-Export zeigt die ausgewählten Sets und Zusatzblöcke kompakt nebeneinander, wie in der bisherigen Excel-Übersicht. Jeder Block enthält seinen Namen, die laufenden Setpositionen und die farbigen Songtitel.

Über **Vorschau** lässt sich der aktuelle Plan direkt in der App als kompakte Übersicht öffnen. Sie übernimmt Blockreihenfolge, Positionen und Gesangsfarben aus der Druckansicht. Auf kleinen Bildschirmen können die Blöcke untereinander stehen, damit die Titel lesbar bleiben. Beim Zurückwechseln in den Planer bleibt der Bearbeitungsstand erhalten.

### Lead-Sheets als Sammel-PDF exportieren

Der eigene Hauptbereich **Lead-Sheets** verwaltet PDF-Zuordnungen und nutzt die geplanten Sets für den Sammel-PDF-Export. Für eine ausgewählte Besetzung lässt sich ein einzelnes Set, eine Auswahl mehrerer Sets oder der gesamte Plan als zusammenhängendes PDF exportieren. Für den Gitarristen kann beispielsweise Block B als eine Datei heruntergeladen werden. Die App fügt alle Seiten der persönlichen Lead-Sheets in der Reihenfolge der Sets und Songs zusammen.

Der Export kann auch zur Vorbereitung von Gastmusikern verwendet werden. Die App erstellt die Datei aus den Lead-Sheets, für die die exportierende Person Zugriff hat. Vor dem Export zeigt sie an, für welche Songs ein verwendbares Lead-Sheet fehlt.

### Lead-Sheets in Drive

```text
02_Musik_und_Setlisten/
└── Leadsheets/
    ├── Default/
    ├── Guitar/
    ├── Bass/
    ├── Drums/
    ├── Vocal/
    └── Keys/
```

Jedes Bandmitglied nutzt die Fassung seiner Besetzungsrolle. Beim Export für Gastmusiker kann die passende Rolle ausgewählt werden. Die App sucht für jeden Song zuerst in diesem Rollenordner. Wenn für den Song dort keine Fassung hinterlegt ist, verwendet sie das Lead-Sheet aus `Default`. Fehlen beide Fassungen, meldet sie das fehlende Lead-Sheet. Dieselbe Regel gilt für die Bühnenansicht, das Offline-Auftrittspaket und den Sammel-PDF-Export.

Die Bühnenansicht und die Übersicht vor dem Sammel-PDF-Export zeigen pro Song ein kleines Kürzel für die tatsächlich verwendete Fassung, zum Beispiel **G** für `Guitar` oder **D** für `Default`. Eine Beschriftung mit dem ausgeschriebenen Ordnernamen erklärt das Kürzel. Fehlende Lead-Sheets werden ausdrücklich gekennzeichnet.

## Bühne und Set-Regie

Vor dem Auftritt lädt jedes Mitglied die ausgewählte Songfolge mit den persönlichen PDFs auf sein Gerät. Die App soll anzeigen, welche Unterlagen vorliegen und welche fehlen. In der Bühnenansicht öffnet ein Songwechsel das jeweilige Lead-Sheet. Manuelles Vor- und Zurückblättern soll auch ohne Netz funktionieren.

Jedes Bandmitglied kann die **Set-Regie** übernehmen. Pro Auftritt führt eine Person zur Zeit. Sie kann entweder den nächsten Song **vorschlagen**, während das aktuelle Lead-Sheet offen bleibt, oder den Song **aufrufen**. Geräte im Folgemodus zeigen dann jeweils das persönliche PDF ihres Mitglieds an.

Bei Verbindungsabbruch kann jedes Gerät mit seiner zuletzt verfügbaren Playlist und den heruntergeladenen PDFs weiterspielen. Nach dem Wiederverbinden soll die App den aktuellen Bandstand anzeigen und die Rückkehr in den Folgemodus anbieten.

### Lokales Bühnen-WLAN

Der gemeinsame Live-Modus soll auch ohne Internet funktionieren. Dafür ist ein Bühnenrechner mit einem eigenen WLAN-Router vorgesehen. Der Rechner stellt dieselbe Web-App lokal bereit und hält den verbindlichen Stand für den Auftritt. Die Geräte der Band öffnen die lokale Adresse im Browser.

Vor dem Gig wird ein Auftrittspaket mit den ausgewählten Sets, verfügbaren Ersatzsongs und den dafür freigegebenen persönlichen Lead-Sheets auf den Bühnenrechner übertragen. Im Bühnen-WLAN koordiniert der Rechner die Live-Playlist, die Übernahme der Set-Regie und die Songwechsel. Das Paket muss deshalb vor dem Auftritt vollständig vorliegen, und der lokale Zugriff muss auch ohne Verbindung zu Google funktionieren. Fällt das Bühnen-WLAN oder der Rechner aus, bleibt das manuelle Blättern mit den bereits auf dem jeweiligen Gerät verfügbaren Unterlagen der Rückfallweg.

Für einen ersten Praxistest startet der Bühnenrechner bei getrenntem Internet. Zwei Geräte öffnen die App über das Bühnen-WLAN, wechseln die Set-Regie und rufen denselben Song mit jeweils eigenem Lead-Sheet auf. Lokale Adresse, HTTPS und Anmeldung werden dabei auf den vorgesehenen Geräten geprüft.

## Bandorganisation und Technik

Die App ist der zentrale Einstieg für Bandmitglieder. Eine Ansicht wie **Nächster Gig** kann Ablauf, Setliste und die für das angemeldete Mitglied freigegebenen Unterlagen zusammen anzeigen. Die Drive-Ordner können zusätzlich als eigene Ansicht angeboten werden.

Google Drive bleibt die Dateiablage. Die sechs Hauptordner und ihre Freigaben richten sich weiterhin nach Aufgabenbereichen. Jahresordner kommen dort zum Einsatz, wo sie bei der Suche helfen.

| Bereich | Geplante Ablage |
| --- | --- |
| **01 Gigs und Ablaufpläne** | Pro Auftrittsjahr ein Ordner, darin je Gig Adresse, Zeiten, Ablaufplan und bei Bedarf das exportierte Setlisten-PDF. |
| **02 Musik und Setlisten** | Repertoire-Unterlagen, Standard-Sets und Probenmitschnitte als jahresübergreifende Bereiche. |
| **03 Technik und Stage** | Aktuelle Rider, Stageplots und Mixer-Szenen sowie ein Archiv für ältere Fassungen. |
| **04 Promo und Social Media** | Pressekit, Fotos, Logos und eigene Ordner für zeitgebundene Kampagnen. |
| **05 Booking und Verträge** | Veranstalterkontakte, offene Anfragen und vertrauliche Verträge nach Auftrittsjahr. Für denselben Gig dient der datierte Ordnername aus Bereich 01 als Orientierung. |
| **06 Finanzen und GEMA** | Rechnungen, Belege, Gagen und GEMA-Unterlagen pro Jahr. |

Zwei Bandkalender halten bestätigte Gigs und Proben sowie Optionen und Anfragen sichtbar. Später kann die App Telefonnotizen mit Wiedervorlage und ein Kanban-Board mit Aufgaben pro Auftritt ergänzen.

## App-Daten und Speicherung

- **Banddateien:** Drive bleibt die Ablage für Dokumente. Die App kann passende Dateien verknüpfen und richtet sich beim Dateizugriff nach den vorhandenen Freigaben.
- **Gemeinsame App-Daten:** Cloud Firestore ist im Rahmen von Firebase Spark für das bearbeitbare Repertoire, die Sets und Verweise auf Drive-Dateien vorgesehen. Im lokalen Bühnenbetrieb verwaltet der Bühnenrechner Live-Playlist, aktuellen Song und Set-Regie. Dafür ist kein eigener App-Ordner in Drive nötig.
- **Ansichten:** Planer, Vorschau und PDF-Ausdruck verwenden dieselben Song- und Set-Daten. Für den Einstieg ist eine einmalige Übernahme aus der bisherigen Excel-Liste vorgesehen. Anschließend wird der bearbeitbare Stand in der App gepflegt.
- **Persönliche Einstellungen:** Gerätespezifische Einstellungen bleiben lokal. Einstellungen, die das Mitglied auf mehreren Geräten nutzen möchte, können im persönlichen App-Profil gespeichert werden.
- **Offline-Unterlagen:** Die für die Bühne ausgewählte Songfolge und die persönlichen PDFs liegen zusätzlich lokal auf dem jeweiligen Gerät.

Die Web-App ist der gemeinsame Zugang für Apple-Geräte, Windows und Android. Die Oberfläche nutzt interne Anwendungsschnittstellen. Die Geschäftslogik bleibt von der GUI unabhängig, damit ein späterer Desktop-Client sie ebenfalls nutzen kann. Firebase Spark ist gesetzt. Die Startseite ist öffentlich, während der Zugriff auf Banddaten und persönliche PDFs an der jeweiligen Datenquelle abgesichert werden muss.

## Offene Fragen

- Wer darf die Live-Playlist bearbeiten? Die Set-Regie als zuständige Person ist ein Vorschlag.
- Wie wird ein Wechsel der Set-Regie bei gleichzeitiger Übernahme oder instabiler Verbindung bestätigt?
- Wie soll die Bühnenansicht reagieren, wenn bei einem spontan eingefügten Song das persönliche PDF auf einem Gerät fehlt?
- Wie werden Lead-Sheets in Drive eindeutig den Songs zugeordnet, und wie werden Zugriff und Offline-Download im Spark-Rahmen umgesetzt?
- Welche Daten aus dem Auftritt sollen nach dem Gig zurück in die Online-App übernommen werden?
