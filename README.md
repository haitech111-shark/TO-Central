# TO-Central

TO-Central ist die digitale Schaltzentrale für die Band **Törn On!**. Als Erstes entsteht eine Setlisten-App für Probe und Bühne. Die Band soll Songs aus einem gemeinsamen Repertoire zu Sets zusammenstellen, Setlisten als PDF exportieren und auf der Bühne die persönlichen Lead-Sheets aufrufen können.

Die App ist für den Browser auf iPhone, iPad, Android, macOS und Windows gedacht. Später können weitere Bandaufgaben wie Booking, Telefonnotizen und die Auftrittsorganisation dazukommen.

## Stand und Dokumentation

Der Setlisten-Planer und das Gig-Board bieten eine Mobil- und eine Desktop-Ansicht. Der Bereich Lead-Sheets lässt sich lokal erproben. Weitere Bereiche sind über Platzhalterseiten erreichbar. [Veröffentlichte App öffnen](https://to-zentrale.web.app/)

- [Projektplanung und Funktionsstand](Idee.md)
- [Infrastruktur und Deployment](Infrastruktur.md)
- [Vorgaben für die Implementierung](AGENTS.md)

## Lokal ausprobieren

Starte im Repo `node serve.mjs` und öffne dann [den lokalen Planer](http://127.0.0.1:4173/). Die App startet mit Beispielsongs und speichert Planänderungen und manuell zugeordnete Lead-Sheets im aktuellen Browserprofil. Die gehostete App verwendet Google-Anmeldung und einen gemeinsamen Firestore-Plan. Die Einrichtung und Freigabe stehen in [Infrastruktur.md](Infrastruktur.md#gemeinsamen-bandplan-freigeben). Die Drive-Anbindung ist später vorgesehen.

Für den Test mit der Bandliste importiere `local-data/setlist-2026.json` über **Import / Sicherung → Plan-Datei**. Die Datei enthält die Daten aus dem bereitgestellten PDF und liegt außerhalb des veröffentlichten Ordners. Der Import ersetzt den lokalen Plan. Die JSON-Sicherung enthält Songs und Sets. Die zugeordneten Lead-Sheet-Dateien werden separat im Browser gespeichert.

Die fachlichen Tests für Setlisten und Gigs laufen mit `node --test`. Das lokale Gig-Board speichert Karten im aktuellen Browserprofil. In der gehosteten App werden die Karten separat vom Setlisten-Plan in Firestore gespeichert. Mitgliedskonten können Gigs gemeinsam pflegen. Die Bearbeitung des Setlisten-Plans behält ihre eigene Bearbeitungsfreigabe.

Die Zugriffsregeln für Gigs und Finanzen lassen sich mit der Firebase CLI und Java 21 im lokalen Emulator prüfen. `firebase emulators:exec --project demo-to-central --only firestore "node tests/firestore-gigs.integration.mjs"`
