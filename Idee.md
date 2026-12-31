# Projektplanung für TO-Central

TO-Central soll für **Törn On!** der gemeinsame Einstieg für Probe, Bühne und Bandorganisation werden. Der erste Funktionsbereich sind die Setlisten. Booking und die Organisation rund um Auftritte können später dazukommen.

## Stand und nächste Etappen

| Etappe | Stand | Ziel und Abnahme |
| --- | --- | --- |
| Setlisten gemeinsam planen | Online verfügbar | Repertoire, Sets und Sammlungen auf Handy und Desktop bearbeiten. Die gewählte Sammlung als Vorschau ansehen, als PDF ausgeben und den Bandplan über JSON sichern und wiederherstellen. |
| Mobile Nutzung im Bandalltag erproben | Laufend | Auf iPhone und Android die Anmeldung, Startbildschirm-Installation, Songbearbeitung mit Tastatur und den PDF-Download durchspielen. Rückmeldungen der Band am jeweiligen Ablauf festhalten. |
| Lead-Sheets für die Band bereitstellen | Lokaler Prototyp | Private PDFs einem Song und einer Rolle zuordnen. In einem Testset eine persönliche Fassung, den Rückgriff auf `Default` und eine fehlende Datei prüfen. Ein Sammel-PDF für ein oder mehrere Sets erstellen. |
| Gig-Board | Umgesetzt | In Desktop und Mobil Karten anlegen, bearbeiten und nach Status filtern. Eine abgelehnte Anfrage bleibt auf dem Board erhalten. |
| Gig-Kalender | Umgesetzt, Einrichtung für die Band ausstehend | Datierte Anfragen vormerken, bestätigte Termine in den Gig-Kalender verschieben und abgesagte Einträge entfernen. |
| Gigplanung und Historie | Umgesetzt | Grunddaten und private Notizen pflegen, aktuelle nächste Aktion sehen, Änderungen chronologisch auf- und zuklappen. |
| Bandumfrage | Umgesetzt | Die Band mit einem WhatsApp-Link befragen, Absagen begründen und Vertretungen bis zur Zusage erfassen. |
| Spielumgebung | Umgesetzt | Die Band kann mit getrennten und bereinigten Testdaten üben. Desktop und Mobil kennzeichnen die Testumgebung rot. |
| Finanzen | Online verfügbar | Bankumsätze schrittweise importieren, kategorisieren und als Jahresauswertung für Calc oder PDF exportieren. |
| Weitere Bandorganisation | Später | Weitere Abläufe rund um Booking und Technik nach Bedarf ergänzen. |

Der Bühnenmodus ist zurückgestellt. Die Konzepte und offenen Fragen zur Bühnenansicht, Live-Playlist, Set-Regie und zum lokalen WLAN bleiben für eine spätere Wiederaufnahme dokumentiert.

### Anmeldung und Zusammenarbeit heute

Die App läuft auf Firebase Hosting und wird über GitHub aus `main` veröffentlicht. Bandmitglieder melden sich mit ihrem Google-Konto an. Berechtigte Admins können Konten in der App freischalten und Aliase vergeben. Die Anwesenheitsleiste im Planer zeigt die über die App verbundenen Mitglieder. Die markierte Person bearbeitet den gemeinsamen Plan exklusiv. Wer allein verbunden ist, übernimmt automatisch. Weitere Mitglieder können die Bearbeitung über ihren Namen übernehmen. Die geplante Set-Regie steuert später die Live-Playlist eines Auftritts.

Der JSON-Export sichert Songs, Kommentare, Markierungen, Sets und Sammlungen. Der Import ersetzt den gemeinsamen Plan in der gehosteten App und den lokalen Plan im lokalen Betrieb. Für die Übernahme der bisherigen Setliste liegt eine Importdatei aus dem Band-PDF von 2026 vor, sofern die Datei im lokalen Arbeitsbereich verfügbar ist.

## Repertoire, Set und Live-Playlist

- **Repertoire:** Jeder Song wird einmal gepflegt. Pro Song kann es ein allgemeines Lead-Sheet und Fassungen für die einzelnen Besetzungsrollen geben, zum Beispiel mit eigenen Notizen.
- **Set:** Eine vorbereitete Songfolge für Probe oder Auftritt. Die Band kann Songs aus dem Repertoire hinzufügen, sortieren und Zugaben vorsehen. Der PDF-Export liefert eine gut lesbare Übersicht der Songfolge.
- **Live-Playlist:** Die Reihenfolge für den laufenden Auftritt. Ein vorbereitetes Set lässt sich als Ausgangspunkt laden. Zusätzliche Songs können eingefügt und Einträge umsortiert oder übersprungen werden. Das gespeicherte Set bleibt dabei erhalten.

Der aktuelle Song verweist auf einen konkreten Playlist-Eintrag. So bleibt beim Umsortieren eindeutig, welches Vorkommen gerade gespielt wird, auch wenn derselbe Song mehrfach in der Playlist steht.

## Setlisten planen und drucken

Eine Set-Sammlung bündelt Sets für eine Veranstaltung oder einen Anlass. Für eine Karnevalsparty können zum Beispiel die vorhandenen Sets B und B2 mit neu angelegten Sets „Karneval 1“, „Karneval 2“ und „Malle Hits“ kombiniert werden. Sammlungen verwenden gemeinsame Sets und haben jeweils eine eigene Reihenfolge für Vorschau und PDF. Änderungen an einem wiederverwendeten Set sind in allen zugehörigen Sammlungen sichtbar.

Im Planungsmodus bleibt das durchsuchbare Repertoire neben den Sets sichtbar. Songs lassen sich per Drag-and-drop aus dem Repertoire in ein Set aufnehmen und innerhalb eines Sets oder zwischen Sets verschieben. Auf Geräten mit Touch-Bedienung sind dieselben Änderungen auch über Aktionen am Song möglich. Die laufende Position im Set passt sich beim Verschieben an. Die bisherigen festen Songnummern entfallen aus Planer und Ausdruck.

Das Repertoire lässt sich alphabetisch in beide Richtungen sortieren. Im Songdialog haben Bearbeiten und Zuordnen jeweils eine eigene Aktion. Sets lassen sich auf der Arbeitsfläche einklappen und verschieben. Ein Song kann auf die Titelanzahl eines eingeklappten Sets gezogen werden. Er wird am Ende eingefügt und das Set klappt auf. Die Anordnung der Karten dient der Bearbeitung. Die Positionsnummer am Set ändert separat seine Reihenfolge in der Vorschau und im PDF. Die Spalten werden von oben nach unten befüllt, dann von links nach rechts.

Jeder Song kann eine Markierung aus acht Farben und einen optionalen Kommentar erhalten. Die Band vergibt eigene Namen für die Farben. Rot und Schwarz können weiterhin die Gesangsbesetzung sichtbar machen. Kommentare erscheinen kleiner unter dem Titel. Die JSON-Sicherung enthält die Zuordnung pro Song und die eigenen Farbnamen. Ältere Sicherungen mit Gesangskategorien behalten ihre Zuordnung.

Eine gemeinsame Druckansicht mit PDF-Export zeigt die ausgewählten Sets und Zusatzblöcke kompakt nebeneinander, wie in der bisherigen Excel-Übersicht. Jeder Block enthält seinen Namen, die laufenden Setpositionen und die farbigen Songtitel.

Die Vorschau übernimmt Blockreihenfolge und Songmarkierungen der gewählten Sammlung. Die interne Positionsnummer eines Sets dient der Sortierung und erscheint im PDF nicht. Neue Sets erscheinen auf der Arbeitsfläche zuerst und erhalten für die Ausgabe die nächste Position. Sets und Sammlungen lassen sich über ihre Optionen nach einer Bestätigung löschen. Die Desktop-Navigation und die Auswahl im Planer verwenden dieselbe Sammlung.

### Bedienung auf dem Handy

Das Kachelmenü führt zu den App-Bereichen. Unten sind **Menü**, **Sets** und **Repertoire** direkt erreichbar. Die Setliste führt in eine Detailansicht mit **+** für die Songauswahl und Pfeiltasten zum Umsortieren. Im Repertoire öffnet **+** das Formular für einen neuen Song. Das Listensymbol am einzelnen Titel öffnet die Set-Zuweisung. Über **Setübersicht öffnen** unter der Liste oder im **…**-Menü erscheint die Vorschau mit PDF-Export.

Bearbeitungsdialoge passen sich dem Platz über der Bildschirmtastatur an. Die Felder scrollen oberhalb der Schaltflächen zum Speichern und Schließen. Die Umsetzung wurde mit simulierter Tastatur geprüft. Der Test auf einem echten iPhone gehört zur mobilen Erprobung. Das Kachelmenü bietet außerdem den Wechsel zur Desktop-Ansicht und **Neu laden**. **Zum Startbildschirm hinzufügen** erscheint beim Öffnen im Browser und bietet den Installationsdialog oder passende Schritte an.

### Lead-Sheets als Sammel-PDF exportieren

PDF-Zuordnung und Sammel-Export sind im lokalen Planer erprobt. Für die gehostete App sind die private Dateiablage und der Zugriff noch umzusetzen.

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

## Bühne und Set-Regie (zurückgestellt)

Bei einer späteren Wiederaufnahme ist der erste Meilenstein eine Bühnenansicht auf einem Gerät mit vorbereitetem Auftrittspaket und persönlichen PDFs bei ausgeschaltetem Internet. Darauf baut der gemeinsame Live-Modus im Bühnen-WLAN auf. Für dessen Abnahme folgen zwei Geräte derselben Playlist, übernehmen die Set-Regie und verbinden sich nach einem Ausfall erneut.

Vor dem Auftritt lädt jedes Mitglied die ausgewählte Songfolge mit den persönlichen PDFs auf sein Gerät. Die App soll anzeigen, welche Unterlagen vorliegen und welche fehlen. In der Bühnenansicht öffnet ein Songwechsel das jeweilige Lead-Sheet. Manuelles Vor- und Zurückblättern soll auch ohne Netz funktionieren.

Jedes Bandmitglied kann die **Set-Regie** übernehmen. Pro Auftritt führt eine Person zur Zeit. Sie kann entweder den nächsten Song **vorschlagen**, während das aktuelle Lead-Sheet offen bleibt, oder den Song **aufrufen**. Geräte im Folgemodus zeigen dann jeweils das persönliche PDF ihres Mitglieds an.

Bei Verbindungsabbruch kann jedes Gerät mit seiner zuletzt verfügbaren Playlist und den heruntergeladenen PDFs weiterspielen. Nach dem Wiederverbinden soll die App den aktuellen Bandstand anzeigen und die Rückkehr in den Folgemodus anbieten.

### PDF-Viewer für Probe und Bühne

- **Mehrseitenansicht:** Der integrierte Viewer zeigt mehrere Seiten eines Lead-Sheets nebeneinander. Auf einem ausreichend großen Bildschirm sollen mindestens drei Seiten gleichzeitig sichtbar sein. Die gewünschte Seitenzahl ist pro Gerät einstellbar. Auf schmalen Displays kann eine einzelne Seite in lesbarer Größe angezeigt werden.
- **Persönliche Notizen:** Im Probenmodus können Musiker Text, Markierungen und handschriftliche Notizen direkt auf einer PDF-Seite platzieren und bearbeiten. Die App speichert sie pro Person und PDF-Version. Das gilt auch beim Rückgriff auf das gemeinsame `Default`-Sheet. Für den Einsatz außerhalb der App ist eine PDF-Kopie mit den eigenen Notizen denkbar.
- **Offline auf der Bühne:** Das vorbereitete Auftrittspaket enthält den Viewer, die benötigten Lead-Sheets und die persönlichen Notizen. Mehrseitenansicht und Notizen sollen ohne Internet verfügbar sein, auch beim manuellen Blättern auf einem Gerät mit vorbereitetem Paket. Beim Songwechsel durch die Set-Regie behält jedes Gerät seine Seitenzahl und zeigt die zum jeweiligen Lead-Sheet gehörenden persönlichen Notizen.

Die Abnahme prüft auf einem großen Bildschirm drei Seiten nebeneinander und auf einem Mobilgerät eine lesbare Ansicht. Bei getrennter Internetverbindung müssen das persönliche Lead-Sheet und die zuvor gespeicherten Notizen geöffnet werden können.

### Lokales Bühnen-WLAN

Der gemeinsame Live-Modus soll auch ohne Internet funktionieren. Dafür ist ein Bühnenrechner mit einem eigenen WLAN-Router vorgesehen. Der Rechner stellt dieselbe Web-App lokal bereit und hält den verbindlichen Stand für den Auftritt. Die Geräte der Band öffnen die lokale Adresse im Browser.

Vor dem Gig wird ein Auftrittspaket mit den ausgewählten Sets, verfügbaren Ersatzsongs und den dafür freigegebenen persönlichen Lead-Sheets auf den Bühnenrechner übertragen. Im Bühnen-WLAN koordiniert der Rechner die Live-Playlist, die Übernahme der Set-Regie und die Songwechsel. Das Paket muss deshalb vor dem Auftritt vollständig vorliegen, und der lokale Zugriff muss auch ohne Verbindung zu Google funktionieren. Fällt das Bühnen-WLAN oder der Rechner aus, bleibt das manuelle Blättern mit den bereits auf dem jeweiligen Gerät verfügbaren Unterlagen der Rückfallweg.

Für einen ersten Praxistest startet der Bühnenrechner bei getrenntem Internet. Zwei Geräte öffnen die App über das Bühnen-WLAN, wechseln die Set-Regie und rufen denselben Song mit jeweils eigenem Lead-Sheet auf. Lokale Adresse, HTTPS und Anmeldung werden dabei auf den vorgesehenen Geräten geprüft.

## Gigs

Das Board, die Kartenpflege und die Google-Kalenderanbindung sind umgesetzt. Neue Karten beginnen als **Anfrage**. Name, optionales Datum, Veranstaltungsort und Notizen lassen sich bearbeiten. Der Status kann in der Karte gesetzt werden. Der Kalenderabgleich verwendet die eingerichteten Bandkalender und die Google-Freigabe des bearbeitenden Mitglieds. Umfrage, Benachrichtigung und chronologischer Verlauf sind für den weiteren Ausbau geplant.

Mit der ersten Kundenanfrage entsteht ein Gig im Status **Anfrage**. Wird die Anfrage abgelehnt, endet dieser Ablauf bei **Abgelehnt**. Für einen Gig, der stattfindet, gilt folgende Reihenfolge:

**Anfrage → Angenommen → Fest → Vertraglich fix → Gig Ready → Nachbearbeitung → Fertig**

| Status | Bedeutung |
| --- | --- |
| **Anfrage** | Die erste Anfrage des Kunden ist eingegangen. |
| **Abgelehnt** | Die Band hat die Anfrage abgelehnt. |
| **Angenommen** | Die Band hat intern entschieden, dass sie den Gig spielen möchte. |
| **Fest** | Die Band und der Kunde haben sich auf den Auftritt geeinigt. |
| **Vertraglich fix** | Der Vertrag ist unterschrieben. |
| **Gig Ready** | Die Vorbereitung ist abgeschlossen. Dazu gehören beispielsweise Ablauf, Technik und Setliste. |
| **Nachbearbeitung** | Der Gig hat stattgefunden. Rechnung, GEMA oder andere Aufgaben können noch offen sein. |
| **Fertig** | Die Nachbearbeitung ist abgeschlossen. |

### Kalender und Bandumfrage

Unter **Umfragen** stehen Gig-Umfragen und Probenumfragen. Für Proben kann die Gigplanung einen Monat oder einen Zeitraum wählen und einzelne Tage auswählen. Wer an der Umfrage teilnimmt, markiert die passenden Tage. Zusagen sind für die Teilnehmenden sichtbar. Ein grünes Häkchen erscheint, sobald alle vorgesehenen Personen an einem Tag Zeit haben. Die Gigplanung kann Einladungen und Erinnerungen über WhatsApp teilen und einen Kommentar zur Nachricht ergänzen. Erinnerungen nennen die Teilnehmenden, die noch keine Antwort gespeichert haben.

1. Beim Erfassen einer Anfrage mit Datum legt TO-Central sofort einen Termin im Kalender **Törn On! Anfragen** an. Bei einer Anfrage ohne Datum entsteht zunächst die Gig-Karte. Der Kalendereintrag wird angelegt, sobald ein Datum für die Anfrage eingetragen wird. Der Eintrag ist dem Gig zugeordnet. Änderungen und erneute Speicherversuche sollen keine doppelten Termine erzeugen.
2. Auf der Karte im Status **Anfrage** startet die Aktion **Umfrage an Band erstellen** eine Verfügbarkeitsabfrage in TO-Central. Die Teilnehmenden werden zentral aus den freigeschalteten Google-Konten konfiguriert. Beim Erstellen übernimmt die Umfrage diese Auswahl für den jeweiligen Gig.
3. TO-Central bereitet eine WhatsApp-Nachricht mit Gig-Name, Datum und direktem Umfragelink zum Teilen in der Bandgruppe vor. Beispiel: „Es gibt eine neue Umfrage für ‚Stadtfest Gütersloh‘ am 21.06.2027. Hier abstimmen: <Link>“.
4. Bei mehrtägigen Gigs werden Beginn und letzter Auftrittstag erfasst. Der Google-Kalender zeigt einen durchgehenden Termin. In TO-Central stimmen die Mitglieder für jeden Tag einzeln ab. Sie können zu jeder Zu- oder Absage einen Kommentar für die Gigplanung hinterlassen. Die Gigplanung kann einen allgemeinen Hinweis für alle Teilnehmenden hinzufügen und Vertretungen pro Person und Tag eintragen. Die Umfrage wird grün, sobald an allen Tagen jede vorgesehene Person zugesagt hat oder vertreten wird.
5. Bei positivem Ergebnis setzt TO-Central das Häkchen **Umfrage erfolgreich** und wechselt den Gig automatisch auf **Angenommen**. Die interne Zusage wird dem Kunden mitgeteilt. Die Kontaktaufnahme kann auf der Gig-Karte festgehalten werden.
6. Sobald Band und Kunde sich geeinigt haben, wird der Gig auf **Fest** gesetzt. TO-Central verschiebt den zugehörigen Termin aus **Törn On! Anfragen** nach **Törn On! Gigs + Proben**.

Wird die Anfrage **abgelehnt**, entfernt TO-Central den zugehörigen Eintrag aus **Törn On! Anfragen**, sofern einer existiert. Die Gig-Karte bleibt mit dem Status **Abgelehnt** und ihrem Verlauf erhalten.

### Gig-Board und Verlauf

Jeder Gig erscheint als Karte auf dem Board. Statusname und Farbe zeigen seine Phase. In der geöffneten Gigplanung steht die Checkliste des aktuellen Status mit der Anzahl offener Aufgaben. Frühere Checklisten lassen sich aufklappen. Manuelle Häkchen können gesetzt und zurückgenommen werden. Beides erscheint in der Historie. **Umfrage erfolgreich** übernimmt die App automatisch aus der Bandumfrage. Abgeschlossene Gigs bleiben auf dem Board sichtbar und erscheinen im Status **Fertig** grün. So sind am Saisonende beispielsweise rund 25 abgeschlossene Gigs auf einen Blick zu sehen.

Die Detailansicht eines Gigs zeigt Ereignisse und zugehörige Dokumente in einem chronologischen Verlauf. Dazu gehören Statuswechsel, E-Mails, Telefonnotizen, Verträge und Umfragen. Telefonnotizen lassen sich eintippen oder diktieren. Der erkannte Text soll vor dem Speichern geprüft und bearbeitet werden können. Als Notiz wird ausschließlich der Text gespeichert. Karte, Verlauf, Umfrage und Notizerfassung sind für Desktop und Mobil vorgesehen.

In der **Gigplanung** lässt sich jede Gig-Karte öffnen. Die Standardansicht des geöffneten Gigs zeigt die vollständige Historie mit ausgeklappten Einträgen. Jeder Eintrag kann einzeln auf- oder zugeklappt werden. Über gemeinsame Aktionen lassen sich alle Historieneinträge auf- und zuklappen.

Im Kopfbereich der geöffneten Gigplanung stehen die aktuellen Grunddaten, unabhängig vom Verlauf der bisherigen Verhandlungen und Aktionen. Dazu gehören:

- Gig-Name, Datum und aktueller Status.
- Kunde und Kundenadresse.
- Veranstaltungsort und Auftrittsadresse.
- Rechnungsadresse.
- Aktuell verhandelter Preis.

Die Grunddaten sind bearbeitbar. Datenschutzrelevante Kunden- und Rechnungsdaten sowie Preise werden ausschließlich über die berechtigte Gigplanung zugänglich gemacht. Die normale Gig-Ansicht verwendet dieselben allgemeinen Angaben zum Auftritt.

Aktionen am Gig wie das Anlegen einer Textnotiz, einer Sprachnotiz oder eine Statusänderung erzeugen einen Eintrag in der Historie. Die Einträge zeigen, was passiert ist und wann, sodass die letzte Aktion und noch anstehende Aufgaben auf einen Blick erkennbar sind. Die vertrauliche Historie ist über den Bereich Gigplanung zugänglich. Die normale Gig-Ansicht zeigt die für die Band vorgesehenen Informationen.

## Finanzen

### Buchungen und Kategorien

- Bankumsätze werden im Format **Excel (CSV CAMT V8)** importiert. Überlappende Exporte ergänzen den Bestand ohne doppelte Buchungen. Bei einem Wiederholungsimport erscheint „Keine neuen Buchungen gefunden.“
- Buchungen lassen sich nach Jahr auswählen, nach Empfänger, Verwendungszweck und Kommentar durchsuchen und nach Kategorie filtern. **Ohne Kategorie** zeigt auch aufgeteilte Buchungen mit noch unzugeordneten Teilbeträgen.
- Einnahmen und Ausgaben haben eigene Kategorien und Unterkategorien. Die Verwaltung zeigt ihre Zuordnungen und erlaubt das Anlegen, Bearbeiten, Verschieben und Löschen. Beim Löschen bleiben die Buchungen erhalten.
- Kategorien können einzelnen oder mehreren gleichartigen Buchungen zugewiesen und direkt bei der Zuweisung angelegt werden. Eine Bankbuchung kann mehrere kategorisierte Teilbeträge enthalten. Ihre Summe muss exakt dem Bankbetrag entsprechen. Kommentare wie „Eintrittsbändchen“ ergänzen die Angaben aus dem Bankexport.

### Kontostand

Der Start-Kontostand gilt am Ende des eingegebenen Stichtags. Die App berechnet den aktuellen Kontostand aus diesem Wert und den danach bis heute importierten Buchungen. Ein bereits gespeicherter Stand mit Stichtag dient als Startwert. Der berechnete Kontostand setzt vollständige Importe seit dem Stichtag voraus.

Die gesamte Kontostand-Anzeige hat wie eine Buchungszeile einen schwarzen Rahmen. Der aktuelle Betrag steht fett und rechtsbündig. Negative Beträge erscheinen rot. Die Summen für Einnahmen, Ausgaben und Saldo stehen in der Jahresauswertung.

### Jahresauswertung und Sicherung

- Einnahmen und Ausgaben werden hierarchisch mit aufklappbaren Kategorien, Unterkategorien und Buchungen dargestellt. Unter jeder Auswertung stehen **Summe Einnahmen**, **Summe Ausgaben** und **Gesamtsumme** als Saldo der Auswahl.
- Mehrere Einnahmen- und Ausgabenkategorien lassen sich gemeinsam filtern, etwa für „Jubiläum 30 Jahre TO“. PDF und LibreOffice Calc (`.fods`) übernehmen die Auswahl, die zugehörigen Buchungen und Teilbeträge, die Kommentare und die Summen.
- Buchungen, Kategorien, Aufteilungen, Kommentare und Start-Kontostand sind im Produktionsbackup enthalten. Die Testumgebung verwendet getrennte Beispieldaten. Der Finanzbereich steht auf Desktop und Mobil zur Verfügung.

## Geplante Dokumentvorlagen

- **Gastspielverträge erstellen.** Die Gigplanung soll einen Vertragsentwurf aus einer Standardvorlage erzeugen. Platzhalter für Veranstalter, Auftrittsort, Termine, Spielzeiten und vereinbarte Gage werden aus dem Gig übernommen. Der Entwurf soll vor der Ausgabe geprüft und ergänzt werden können.
- **Rechnungen von Bandmitgliedern an die Band erstellen.** Bandmitglieder sollen eine Standardvorlage für ihre eigene Rechnung an Törn On! verwenden können. Vorhandene Angaben werden vorausgefüllt. Die ausstellende Person ergänzt und prüft die rechnungsspezifischen Angaben.

## Bandorganisation und Technik

### Rollen und Zugriffsrechte

TO-Central verwendet drei aufeinander aufbauende Rollen. Jedes freigeschaltete Konto erhält eine Rolle.

| Rolle | Zugriff |
| --- | --- |
| **Bandmitglied** | Bandinterne Bereiche wie Gigs, Umfragen, Setlisten und Technik. Allgemeine Gig-Daten dürfen gelesen und bearbeitet werden. |
| **Band-Orga** | Zusätzlich alle vertraulichen Informationen, insbesondere Booking, Preisverhandlungen, Verträge und Finanzen. |
| **Administrator** | Alle Bereiche der Band-Orga sowie Benutzer- und Rollenverwaltung. |

Gigs und **Gigplanung** greifen auf denselben Gig mit derselben ID und demselben Status zu. Im Bereich **Gigs** stehen die bandinternen Informationen. **Gigplanung** ist die erweiterte Bearbeitungsansicht mit den allgemeinen Gig-Daten und den vertraulichen Angaben. Dazu gehören insbesondere Kundenkontakte, verhandelte Preise, Verträge, interne Telefonnotizen und Sprachnotizen.

Unter **Mitglieder verwalten → Bereichsrechte** lässt sich der Zugriff auf die Hauptmenüpunkte für Bandmitglied und Band-Orga unabhängig voneinander konfigurieren. Administratoren haben alle Bereichsrechte und verwalten zusätzlich die Rollen. Die Standardeinstellung gibt Gigplanung und Finanzen der Band-Orga und den Administratoren frei. Die Zugriffsregeln für vertrauliche Gig-Dokumente müssen bei deren Implementierung das Recht für Gigplanung prüfen.

Die vertraulichen Booking- und Finanzdaten werden separat in Firestore abgelegt und durch Zugriffsregeln geschützt. Rollen gelten einheitlich in der Desktop- und Mobilansicht.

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

Die beiden Bandkalender halten bestätigte Gigs und Proben sowie Optionen und Anfragen sichtbar. Der Wechsel zwischen den Kalendern ist im Gig-Ablauf beschrieben.

## App-Daten und Speicherung

- **Banddateien:** Drive bleibt die Ablage für Dokumente. Die App kann passende Dateien verknüpfen und richtet sich beim Dateizugriff nach den vorhandenen Freigaben.
- **Gemeinsame App-Daten:** Cloud Firestore speichert im Spark-Tarif den gemeinsamen Plan und die Zugangs- und Bearbeitungsdaten. Verweise auf Drive-Dateien kommen mit der Lead-Sheet-Anbindung hinzu. Im geplanten Bühnenbetrieb verwaltet der Bühnenrechner Live-Playlist, aktuellen Song und Set-Regie.
- **Ansichten:** Planer, Vorschau und PDF-Ausdruck verwenden dieselben Song- und Set-Daten. Der gemeinsame bearbeitbare Stand wird in der App gepflegt.
- **Persönliche Einstellungen:** Gerätespezifische Einstellungen bleiben lokal. Einstellungen, die das Mitglied auf mehreren Geräten nutzen möchte, können im persönlichen App-Profil gespeichert werden.
- **Offline-Unterlagen:** Die für die Bühne ausgewählte Songfolge und die persönlichen PDFs liegen zusätzlich lokal auf dem jeweiligen Gerät.

Die Web-App ist der gemeinsame Zugang für Apple-Geräte, Windows und Android. Die Oberfläche nutzt interne Anwendungsschnittstellen. Die Geschäftslogik bleibt von der GUI unabhängig, damit ein späterer Desktop-Client sie ebenfalls nutzen kann. Firebase Spark ist gesetzt. Die Startseite ist öffentlich, während der Zugriff auf Banddaten und persönliche PDFs an der jeweiligen Datenquelle abgesichert werden muss.

## Offene Fragen

- Wer darf die Live-Playlist bearbeiten? Die Set-Regie als zuständige Person ist ein Vorschlag.
- Wie wird ein Wechsel der Set-Regie bei gleichzeitiger Übernahme oder instabiler Verbindung bestätigt?
- Wie soll die Bühnenansicht reagieren, wenn bei einem spontan eingefügten Song das persönliche PDF auf einem Gerät fehlt?
- Wie werden Lead-Sheets in Drive eindeutig den Songs zugeordnet, und wie werden Zugriff und Offline-Download im Spark-Rahmen umgesetzt?
- Welche Daten aus dem Auftritt sollen nach dem Gig zurück in die Online-App übernommen werden?
