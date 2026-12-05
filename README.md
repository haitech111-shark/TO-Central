# TO-Central

Schaltzentrale für Törn On! Als Erstes veröffentlichen wir eine kleine Startseite. Damit prüfen wir den Weg von GitHub bis zur Adresse, unter der die Band später die Setlisten-App öffnet.

## Welches Hosting wähle ich?

Wähle in der Firebase-Konsole **Hosting**. Der Menüpunkt **App Hosting** ist ein separates Angebot für Web-Apps mit serverseitigen Frameworks. Für unsere Mini-App reicht der kostenlose **Spark-Tarif** innerhalb der Hosting-Kontingente. [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart) · [Firebase App Hosting](https://firebase.google.com/docs/app-hosting)

**„Statisch“ beschreibt die Auslieferung der App.** Firebase liefert fertige Dateien wie HTML, CSS und JavaScript an den Browser. Dort kann die App später Songs sortieren, Setlisten bearbeiten und PDFs anzeigen. Gemeinsame Daten und die Anmeldung können wir über Firebase-Dienste ergänzen. Die Hosting-Adresse kann dabei dieselbe bleiben.

## 1. Mit dem Bandkonto anfangen

1. Öffne die [Firebase-Konsole](https://console.firebase.google.com/) mit dem Google-Konto der Band und erstelle ein Projekt, zum Beispiel mit dem Anzeigenamen **Törn On!**.
2. Öffne im Projekt die **Projekteinstellungen** und kopiere die **Projekt-ID**. Das ist der technische Name, der auch im Standardlink `https://<projekt-id>.web.app` steckt. Wir brauchen die ID später in GitHub.
3. Öffne im Projekt den Menüpunkt **Hosting**. Wenn der Assistent einen Schritt mit `firebase init` zeigt, kannst du dort pausieren. Die Hosting-Konfiguration liegt bereits als `firebase.json` im Repo und verweist auf den Ordner `public/`.

**An diesem Punkt kannst du erst einmal aufhören.** Sobald das Projekt existiert und du die Projekt-ID gefunden hast, ist der erste Abschnitt erledigt. Die Startseite kannst du schon lokal ansehen, indem du `public/index.html` im Browser öffnest.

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
| **Variables** | **New repository variable** | `FIREBASE_PROJECT_ID` | Die Projekt-ID aus Firebase, zum Beispiel `toern-on-band-12345`. Verwende eure tatsächliche ID. |
| **Secrets** | **New repository secret** | `FIREBASE_SERVICE_ACCOUNT` | Der vollständige Inhalt der heruntergeladenen JSON-Datei. |

Die Variable sagt GitHub, **wohin** es deployen soll. Mit dem Secret meldet sich der Workflow **als Dienstkonto** an. Prüfe nach dem Speichern, ob beide Namen in ihrem jeweiligen Reiter stehen. Der Secret-Wert wird danach nicht wieder angezeigt. Entferne anschließend die heruntergeladene Schlüsseldatei. Damit ist Abschnitt 2 abgeschlossen.

## 3. Die erste Veröffentlichung prüfen

Der Workflow heißt **Firebase Hosting**. Seine Definition liegt bereits im lokalen Checkout unter [`.github/workflows/firebase-hosting.yml`](.github/workflows/firebase-hosting.yml). GitHub liest diese Datei, sobald sie auf GitHub liegt. Im Reiter **Actions** ist daher kein zusätzlicher Workflow anzulegen. Projekt-ID und Secret aus Abschnitt 2 kannst du bereits vorher speichern.

1. Committe die Workflow-Datei zusammen mit `firebase.json`, `public/index.html` und der README. Bringe den Commit per Push oder Pull Request auf den Branch `main` auf GitHub.
2. Der Push auf `main` startet **Firebase Hosting** automatisch. Für einen späteren manuellen Lauf wähle **Actions → Firebase Hosting → Run workflow** und als Branch `main`.
3. Öffne den Lauf im Reiter **Actions**. Wenn er erfolgreich ist, rufe die Hosting-Adresse aus der Firebase-Konsole auf. Dort sollte **Setlisten** stehen.

Der Ordner `public/` wird öffentlich ausgeliefert. Dort liegt nur die Startseite. Die persönlichen Lead-Sheets kommen später in eine Ablage mit eigenen Zugriffsrechten.

## Nächster Meilenstein

Eine Setlistenposition verweist auf einen Song im Repertoire. Pro Song und Bandmitglied kann ein eigenes Lead-Sheet als PDF hinterlegt werden. Die Bühnenansicht öffnet beim Weiterblättern durch die Setliste das PDF des angemeldeten Mitglieds. Vor dem Bühneneinsatz soll die ausgewählte Setliste samt persönlicher PDFs auf dem Gerät offline verfügbar sein.
