# Infrastruktur

Die öffentliche Startseite läuft bereits auf Firebase Hosting. Diese Anleitung dokumentiert die Einrichtung und den Weg vom GitHub-Repo bis zur veröffentlichten Seite. [Aktuelle Startseite](https://to-zentrale.web.app/)

## Welches Hosting wähle ich?

Wähle in der Firebase-Konsole **Hosting**. Der Menüpunkt **App Hosting** ist ein separates Angebot für Web-Apps mit serverseitigen Frameworks. TO-Central bleibt im kostenlosen **Spark-Tarif** innerhalb der Hosting-Kontingente. [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart) · [Firebase App Hosting](https://firebase.google.com/docs/app-hosting)

**„Statisch“ beschreibt die Auslieferung der App.** Firebase liefert fertige Dateien wie HTML, CSS und JavaScript an den Browser. Dort kann die App später Songs sortieren, Setlisten bearbeiten und PDFs anzeigen. Gemeinsame Daten und die Anmeldung können wir über Firebase-Dienste ergänzen. Die Hosting-Adresse kann dabei dieselbe bleiben.

## 1. Mit dem Bandkonto anfangen

1. Öffne die [Firebase-Konsole](https://console.firebase.google.com/) mit dem Google-Konto der Band und erstelle ein Projekt, zum Beispiel mit dem Anzeigenamen **Törn On!**.
2. Öffne im Projekt die **Projekteinstellungen** und kopiere die **Projekt-ID**. Das ist der technische Name, der auch im Standardlink `https://<projekt-id>.web.app` steckt. Wir brauchen die ID später in GitHub.
3. Öffne im Projekt den Menüpunkt **Hosting**. Wenn der Assistent einen Schritt mit `firebase init` zeigt, kannst du dort pausieren. Die Hosting-Konfiguration liegt bereits als `firebase.json` im Repo und verweist auf den Ordner `public/`.

Für das bestehende Projekt lautet die Projekt-ID `to-zentrale`. Die Startseite kannst du schon lokal ansehen, indem du `public/index.html` im Browser öffnest.

## 2. GitHub die Veröffentlichung erlauben

Die **Firebase-Konsole** und die **Google Cloud Console** zeigen dasselbe Projekt mit derselben Projekt-ID. In Firebase findest du Hosting und seine Webadresse. In Google Cloud verwaltest du das **Dienstkonto**, mit dem GitHub automatisch veröffentlichen darf. Ein Dienstkonto ist ein technischer Benutzer für den Workflow. Du wählst das vorhandene Projekt aus. [Firebase zum gemeinsamen Projekt](https://firebase.google.com/support/faq/index)

### 2a. In Google Cloud das Dienstkonto anlegen

1. Öffne [Google Cloud → Dienstkonten](https://console.cloud.google.com/iam-admin/serviceaccounts). Prüfe am Profilbild, dass du mit dem Bandkonto angemeldet bist. Wähle oben das Projekt mit der **Projekt-ID aus Abschnitt 1** aus.
2. Klicke auf **Dienstkonto erstellen**. Gib als Namen `github-hosting-deploy` ein. Die automatisch vorgeschlagene Dienstkonto-ID kannst du übernehmen. Klicke auf **Erstellen und fortfahren**.
3. Weise dem Dienstkonto im Abschnitt für den Projektzugriff zwei Rollen zu. Suche zuerst nach **Firebase Hosting Admin** (`roles/firebasehosting.admin`). Wähle **Weitere Rolle hinzufügen** und suche nach **API Keys Viewer** (`roles/serviceusage.apiKeysViewer`). Die erste Rolle erlaubt das Veröffentlichen, die zweite wird von der Firebase CLI benötigt. Schließe den Assistenten ab. Den optionalen Abschnitt, der weiteren Personen Zugriff auf das Dienstkonto gibt, kannst du überspringen. [Anleitung zum Dienstkonto](https://github.com/FirebaseExtended/action-hosting-deploy/blob/main/docs/service-account.md)

### 2b. Den Schlüssel für GitHub erstellen

Öffne in der Liste das neue Dienstkonto `github-hosting-deploy`. Gehe zu **Schlüssel → Schlüssel hinzufügen → Neuen Schlüssel erstellen**, wähle **JSON** und klicke auf **Erstellen**. Der Browser lädt eine Datei herunter. Lass sie außerhalb des Repos und öffne sie lokal mit einem Texteditor. GitHub braucht gleich den vollständigen Dateiinhalt einschließlich der geschweiften Klammern.

### 2c. Projekt-ID und Schlüssel in GitHub hinterlegen

Öffne im GitHub-Repo **TO-Central → Settings → Secrets and variables → Actions**. Dort gibt es zwei Reiter.

| Reiter | Schaltfläche | Name | Wert |
| --- | --- | --- | --- |
| **Variables** | **New repository variable** | `FIREBASE_PROJECT_ID` | Die Projekt-ID aus Firebase, für das bestehende Projekt `to-zentrale`. |
| **Secrets** | **New repository secret** | `FIREBASE_SERVICE_ACCOUNT` | Der vollständige Inhalt der heruntergeladenen JSON-Datei. |

Die Variable sagt GitHub, **wohin** es deployen soll. Mit dem Secret meldet sich der Workflow **als Dienstkonto** an. Prüfe nach dem Speichern, ob beide Namen in ihrem jeweiligen Reiter stehen. Der Secret-Wert wird danach nicht wieder angezeigt. Entferne anschließend die heruntergeladene Schlüsseldatei. Damit ist Abschnitt 2 abgeschlossen.

## 3. Eine Veröffentlichung prüfen

Der Workflow heißt **Firebase Hosting**. Seine Definition liegt im Repo unter [`.github/workflows/firebase-hosting.yml`](.github/workflows/firebase-hosting.yml). GitHub liest diese Datei, sobald sie auf GitHub liegt. Im Reiter **Actions** ist daher kein zusätzlicher Workflow anzulegen. Projekt-ID und Secret aus Abschnitt 2 kannst du bereits vorher speichern.

1. Bringe die gewünschten Änderungen per Push oder Pull Request auf den Branch `main` auf GitHub.
2. Der Push auf `main` startet **Firebase Hosting** automatisch. Für einen späteren manuellen Lauf wähle **Actions → Firebase Hosting → Run workflow** und als Branch `main`.
3. Öffne den Lauf im Reiter **Actions**. Wenn er erfolgreich ist, rufe die Hosting-Adresse aus der Firebase-Konsole auf. Dort sollte **Setlisten** stehen.

Der Ordner `public/` enthält die Web-App und wird öffentlich ausgeliefert. Banddaten liegen in Firestore und persönliche Lead-Sheets kommen später in eine Ablage mit eigenen Zugriffsrechten.

## Bandkalender für Gigs verbinden

1. Öffne in Google Kalender für **Törn On! Anfragen** und **Törn On! Gigs + Proben** jeweils **Einstellungen und Freigabe**. Kopiere unter **Kalender integrieren** die Kalender-ID. Gib den Google-Konten, die Gigs bearbeiten und abgleichen sollen, in beiden Kalendern die Berechtigung **Änderungen an Terminen vornehmen**.
2. Öffne mit einem TO-Central-Adminkonto **Einstellungen → Bandkalender → Kalender-IDs bearbeiten** und speichere beide IDs. Die Google Calendar API muss im Projekt `to-zentrale` aktiviert sein. Falls der OAuth-Zustimmungsbildschirm im Testmodus läuft, müssen die beteiligten Konten dort Zugriff haben. [Google Calendar API im Projekt](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=to-zentrale) · [Google zur Calendar-Autorisierung](https://developers.google.com/workspace/calendar/api/auth)
3. Nutze auf dem Gig-Board **Google-Kalender verbinden** und bestätige den Zugriff mit deinem freigeschalteten Google-Konto. Solange die Verbindung in der geöffneten App gültig ist, werden Änderungen beim Speichern abgeglichen. Bei einem getrennten Konto oder einem fehlgeschlagenen Abgleich bleibt die Karte gespeichert. Über **Kalender abgleichen** kann der Vorgang fortgesetzt werden.

TO-Central behandelt das Gig-Datum als ganztägigen Termin und überträgt Name, Datum und Veranstaltungsort. Beim Abgleich nutzt die App eine Gig-Kennung, damit sie ihre eigenen Termine wiederfindet. Bereits manuell angelegte Termine werden dabei weder übernommen noch verändert. Der Zugriff läuft über die Google-Sitzung des bearbeitenden Mitglieds und erfordert keinen Server im Spark-Tarif. [Google zum browserbasierten OAuth-Zugriff](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## Spielumgebung für die Band

Über **Zur Testumgebung** und **Zur Produktion** wechseln Bandmitglieder mit ihrer üblichen Google-Anmeldung zwischen den Ansichten. Das rote Banner kennzeichnet die Testumgebung. Die Bereichsrechte werden aus der Produktion gelesen. Mitgliederverwaltung, Kalenderverbindung und Versand per WhatsApp stehen in der Produktion zur Verfügung. In der Testumgebung zeigt das Gig-Board die vorgesehene Kalenderzuordnung und die Umfrage eine Vorschau der WhatsApp-Nachricht.

Administratoren können in der Testumgebung mit **Produktivdaten übernehmen** eine neue Kopie vorbereiten und nach Bestätigung aktivieren. Sie enthält Plan, Gigs, Planungsdaten, Checklisten, Historie, Umfragen und die Umfrage-Teilnehmerkonfiguration. Preise, Notizen, Absagegründe und Freitext in der Historie werden ersetzt. Kalender-Verbindungen, Bearbeitungssperren und Anmeldedaten werden nicht kopiert. Alle anderen freigegebenen Bandmitglieder erhalten denselben Testbestand mit ihren üblichen Bereichsrechten.

Der aktive Testbestand liegt in einem eigenen Bereich unter `sandboxData`. Ein neuer Bestand wird erst nach vollständiger Übertragung aktiviert. Ein fehlgeschlagener Kopiervorgang lässt den bisherigen Bestand aktiv. Bei einer Aktualisierung lädt die offene Testansicht die neue Kopie. Sicherungen aus der Testumgebung tragen eine Testkennzeichnung und lassen sich nur dort importieren.

Die Testregeln werden aus den Regeln der Produktionsdaten abgeleitet. Nach Änderungen an diesen Regeln führt `node scripts/sync-sandbox-rules.mjs` beide Fassungen zusammen. CI prüft die Übereinstimmung mit `node scripts/sync-sandbox-rules.mjs --check`.

## Gemeinsamen Bandplan freigeben

Unter **Mitglieder verwalten → Umfrage-Teilnehmende** wählt ein Administrator die üblichen Mitglieder aus den freigeschalteten Google-Adressen aus. Die Auswahl wird beim Erstellen einer Umfrage übernommen. Zum Abstimmen muss das Konto ausgewählt sein und Zugriff auf **Gigs** oder **Gigplanung** haben. Gigplanung darf Umfragen starten, Vertretungen eintragen und Absagegründe lesen. Andere Teilnehmende sehen den Status der Stimmen und Vertretungen. Ein eigener Absagegrund bleibt über **Stimme ändern** zugänglich.

Das angemeldete Administratorkonto mit bestätigter Google-Adresse erscheint auch bei einer älteren UID-Freigabe in der Mitgliedertabelle. Es kann sich für Umfragen auswählen und den Alias über **Alias bearbeiten** in seiner eigenen Zeile pflegen.

Die Einladung unter **In WhatsApp teilen** enthält Gig-Name, Datum und den direkten Link zur Umfrage. Die Bandgruppe wird in WhatsApp ausgewählt. Sobald alle vorgesehenen Plätze besetzt sind, wird die Umfrage abgeschlossen und der Gig wechselt auf **Angenommen**. Ändert sich das Datum einer Anfrage, kann die Gigplanung die Umfrage für das neue Datum neu starten. Dabei werden vorherige Stimmen und Vertretungen zurückgesetzt. Die Gig-Historie enthält das Erstellen und den erfolgreichen Abschluss der Umfrage. Offene Abstimmungen und einzelne Stimmen werden separat in Firestore gespeichert.

Unter **Mitglieder verwalten → Bereichsrechte** lässt sich festlegen, welche Hauptbereiche Bandmitglieder und Band-Orga öffnen dürfen. Der Zugriff auf gemeinsame Gig-Daten ist über Gigs oder Gigplanung möglich. Die Administratoren verwalten die Matrix und haben Zugriff auf alle Bereiche. Änderungen der Matrix werden bei der nächsten Anmeldung oder beim Neuladen der App in der Navigation übernommen. Die Firestore-Regeln prüfen die Berechtigungen bei Datenzugriffen.

Vertrauliche Grunddaten und Historieneinträge liegen in `gigPlanning/{gigId}` und der zugehörigen Unterkollektion `history`. Sie sind über die Bereichsberechtigung für Gigplanung abgesichert. Allgemeine Gig-Änderungen werden bei der Speicherung des Gigs gemeinsam mit dem Historieneintrag geschrieben. Bei älteren Gigs beginnt die Historie mit den ersten erfassten Änderungen nach Veröffentlichung dieser Funktion. Die Sprachumwandlung verwendet die Diktierfunktion des Browsers, sofern verfügbar, oder die Tastatur des Geräts. TO-Central speichert den bestätigten Text. [Browser-Spracherkennung](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

Unter **Gigplanung → Import / Sicherung** können berechtigte Mitglieder die Gigs mit vertraulichen Daten, Checklisten und vollständiger Historie als JSON sichern. Die Datei enthält vertrauliche Angaben im Klartext und muss entsprechend aufbewahrt werden. Beim Import wird die Datei zuerst vollständig geprüft. Nach der Bestätigung werden Gigs mit derselben ID wiederhergestellt. Gigs außerhalb der Sicherung bleiben bestehen. Die Wiederherstellung wird je Gig abgeschlossen. Bei einer Unterbrechung zeigt die App an, wie viele Gigs bereits wiederhergestellt wurden.

Bei der Wiederherstellung wird die Historie zunächst unter `gigPlanning/{gigId}/restores/{version}/history` bereitgestellt und anschließend zusammen mit den wiederhergestellten Gig-Daten aktiviert. Neue Einträge landen danach in der aktiven Historie. Google-Kalendertermine können nach Bedarf über **Kalender abgleichen** aktualisiert werden.

In **Mitglieder verwalten** kann ein Administrator den per Google-Adresse freigeschalteten Konten die Rollen **Bandmitglied**, **Band-Orga** und **Administrator** zuweisen. Ältere E-Mail-Freigaben ohne Rolle gelten als Bandmitglied. Die bereits direkt über die UID eingerichteten Administratoren behalten ihre bisherige Berechtigung. Eine Änderung der E-Mail-Rolle entzieht diesen älteren UID-Administratoren die ursprüngliche Berechtigung nicht. Nach einer Änderung der Rolle ist die App beim betroffenen Mitglied neu zu laden, um die Navigation zu aktualisieren. Die Firestore-Regeln prüfen Berechtigungen bei jedem Zugriff.

1. Registriere in den Firebase-Projekteinstellungen eine Web-App, falls noch keine vorhanden ist. Aktiviere unter **Authentication → Sign-in method** den Anbieter **Google**. Prüfe unter **Authentication → Settings → Authorized domains**, dass die Hosting-Domain zugelassen ist.
2. Richte die Cloud-Firestore-Datenbank im Produktionsmodus am gewählten Standort ein. Prüfe den Standort vor dem Import von Banddaten. Beim Regeln-Deploy kann die Firebase CLI andernfalls automatisch eine fehlende Standarddatenbank anlegen. Sobald die Datenbank existiert, veröffentliche die Zugriffsregeln mit `firebase deploy --only firestore:rules --project to-zentrale`. Der bestehende GitHub-Workflow veröffentlicht die Web-Dateien.

### Weitere Bandmitglieder freischalten

1. Öffne als App-Admin den [Online-Planer](https://to-zentrale.web.app/) und wähle **Mitglieder verwalten → Mitglied freischalten**.
2. Gib die Google-Adresse und bei Bedarf einen Alias ein. Klicke auf **Freischalten**. Der Alias, zum Beispiel der Vorname, erscheint in der Anwesenheitsleiste des Planers.
3. Das Mitglied öffnet den Online-Planer und wählt **Mit Google anmelden**. Das freigeschaltete Konto darf lesen und die Bearbeitung über seinen Namen übernehmen. Die Person mit dem umrandeten Namen hat aktuell die Bearbeitung. Ist nur eine Person aktiv, übernimmt sie automatisch. Über **Sperren** lässt sich eine per E-Mail erteilte Freigabe zurücknehmen.

### Bestehende UID-Freigaben und App-Admin

Bereits eingerichtete UID-Freigaben bleiben gültig und werden weiterhin in Firebase verwaltet. Um die Mitgliederverwaltung für ein bereits freigeschaltetes Konto zu aktivieren, setzt ein Firebase-Projektinhaber in dessen Dokument unter `members` zusätzlich `admin` vom Typ **boolean** auf `true`. Die App verwaltet E-Mail-Freigaben. Adminrechte werden weiterhin in Firebase vergeben.

Eine UID-Freigabe lässt sich bei Bedarf weiterhin so einrichten:

1. Das Bandmitglied öffnet den [Online-Planer](https://to-zentrale.web.app/) und klickt auf **Mit Google anmelden**. Ohne Freigabe zeigt die App die verwendete Google-Adresse und einen Hinweis zur fehlenden Freigabe.
2. Öffne mit dem Bandkonto in Firebase **Authentication → Nutzer**. Suche nach der E-Mail-Adresse des Bandmitglieds und kopiere aus derselben Zeile die **Nutzer-UID**.
3. Öffne im selben Projekt **Firestore → Daten**. Klicke auf die vorhandene Sammlung `members` und dann auf **Dokument hinzufügen**.
4. Trage die kopierte UID als **Dokument-ID** ein. Füge das Feld `enabled` hinzu, wähle den Typ **boolean** und setze den Wert auf **wahr** (`true`). Klicke auf **Speichern**. Gibt es für die UID bereits ein Dokument, bearbeite das vorhandene Feld `enabled`.
5. Das Mitglied lädt den Online-Planer neu. Es kann nun den gemeinsamen Bandplan lesen und bearbeiten. Um die Freigabe später zu entziehen, stelle `enabled` beim Mitglied auf **falsch** (`false`).

Prüfe den Zugriff mit einem freigeschalteten Konto, bevor du die echte Setliste über **Import / Sicherung** als gemeinsamen Bandplan hochlädst. Ein Import ersetzt den gemeinsamen Plan.

Änderungen werden mit einer Versionsprüfung gespeichert. Wenn sich der Plan inzwischen geändert hat, lädt die App den neueren Stand und die Änderung kann erneut ausgeführt werden. Der lokale Testmodus unter `localhost` arbeitet weiterhin mit dem Browser-Speicher. Die Lead-Sheet-Verwaltung bleibt dort verfügbar.
## Vertragsupload in Google Drive

Ein Administrator hinterlegt unter **Einstellungen → Vertragsordner** zentral je einen geschützten Drive-Zielordner für **An Kunden gesendet** und **Unterschrieben zurück**. Die Auswahl gilt für alle Gigs, Konten und Geräte. Hochladende Personen brauchen Schreibzugriff auf die Ordner. Wenn für den Upload eine Google-Freigabe erforderlich ist, startet TO-Central sie nach der Dateiauswahl. Falls Google eine Ordnerauswahl verlangt, muss der zentral hinterlegte Ordner ausgewählt werden. Die Gigplanung zeigt hochgeladene Verträge unter ihrem Dateinamen. Beim Entfernen einer Zuordnung bleibt die Datei in Drive erhalten. Die Testumgebung verwendet Beispielordner und simulierte Zuordnungen.

## Produktionsbackups in Google Drive

Die App speichert benannte JSON-Sicherungen im privaten Ordner `22_Backups` des Google-Kontos `toern.on.band@gmail.com`. Die Sicherung enthält den gemeinsamen Setlistenplan, Gig-Karten, vertrauliche Planungsdaten und die aktive Historie, Bandumfragen einschließlich Antworten und Begründungen, Finanzbuchungen samt Kommentaren, Aufteilungen, Kategorien und Kontostand sowie Kalender-, Umfrage- und Vertragsordnerkonfiguration. Ältere Sicherungen ohne Finanzbereich, Kontostand oder Vertragsordnerkonfiguration lassen die jeweiligen aktuellen Daten bestehen. Konten, Rollen, Testdaten, lokale Lead-Sheet-Dateien und Einträge in Google Kalender bleiben außerhalb dieser Datensicherung.

1. Im Google-Cloud-Projekt `to-zentrale` die Google Drive API und Google Picker API aktivieren. Wenn der Firebase-Browserschlüssel eingeschränkt ist, Google Picker API erlauben und bei Website-Einschränkungen die Hosting-Domain und `https://docs.google.com/*` für Picker zulassen. Bestehende Firebase-Freigaben des Schlüssels beibehalten. Bei einem OAuth-Zustimmungsbildschirm im Testmodus das Bandkonto als Testnutzer hinterlegen.
2. Dem Bandkonto in TO-Central die Rolle Administrator zuweisen. Den Drive-Ordner `22_Backups` privat halten.
3. In der Produktivumgebung mit dem Bandkonto anmelden, **Einstellungen → Backups → Google Drive verbinden** wählen und den vorhandenen Ordner im Google Picker auswählen. Die App fragt nur nach dateibezogenem Zugriff über `drive.file`.
4. **Backup speichern** öffnet die Namenseingabe. Zum Wiederherstellen eine Zeile anhand von Name, Datum und Uhrzeit auswählen und **Backup laden** bestätigen.

Eine Wiederherstellung ersetzt die gesicherten Produktionsbereiche in einer Firestore-Transaktion. Sie unterstützt bis zu 499 betroffene Datendokumente einschließlich Historie und Umfragen, abhängig vom Firestore-Transaktionsgrößenlimit. Während der Wiederherstellung sollten keine parallelen Änderungen erfolgen. Bereits bestehende Termine zu entfernten Gigs bei Bedarf in Google Kalender bereinigen.
