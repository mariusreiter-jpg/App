# Anleitung: App vom Tablet aufs Android-Handy (ohne PC)

Diese Anleitung beschreibt, wie du aus Google AI Studio über dein Tablet automatisch eine echte Android-`.apk` (inkl. **Health Connect**, lokalem **SQLite**, **Excel/CSV-Export** über das Android-Teilen-Menü und **Xiaomi-ZIP/CSV-Import**) baust und auf deinem Handy installierst.

## Schritt 1: Projekt aus AI Studio nach GitHub speichern (auf dem Tablet)
1. Tippe oben rechts in AI Studio auf das **GitHub-Symbol** (*Save to GitHub* / *Push to GitHub*) und erstelle ein **privates Repository** (z. B. `eisen-und-biofeedback`).
2. Warte kurz, bis AI Studio alle Dateien (inkl. `.github/workflows/build-android-apk.yml` und dem Ordner `android/`) hochgeladen hat.

## Schritt 2: APK automatisch bauen lassen (ca. 3 Minuten)
1. Öffne dein neues Repository im Browser auf dem Tablet unter `https://github.com/<dein-name>/eisen-und-biofeedback`.
2. Tippe oben auf den Reiter **Actions**.
3. Der Workflow **„Build Android APK“** startet nach dem Hochladen automatisch (falls nicht: links **„Build Android APK“** antippen → rechts **„Run workflow“**).
4. Sobald ein grüner Haken erscheint, tippe auf den abgeschlossenen Lauf und scrolle ganz nach unten zu **Artifacts**.
5. Tippe auf **`Eisen-und-Biofeedback-APK`** – es lädt eine kleine `.zip`-Datei mit der fertigen `Eisen-und-Biofeedback.apk` herunter.

## Schritt 3: APK aufs Handy bringen & installieren
- **Direkt auf dem Handy (am einfachsten):** Öffne dieselbe GitHub-Actions-Seite kurz im Handy-Browser und lade `Eisen-und-Biofeedback-APK` direkt aufs Handy herunter.
- **Oder vom Tablet ans Handy senden:** Entpacke die `.zip` auf dem Tablet und sende `Eisen-und-Biofeedback.apk` per **Quick Share** (Nearby Share) oder **Google Drive** ans Handy.
- Tippe auf dem Handy auf `Eisen-und-Biofeedback.apk` → falls Android fragt, einmalig **„Aus dieser Quelle zulassen“** aktivieren → **Installieren**.

## Schritt 4: Health Connect auf dem Handy aktivieren
1. Öffne **Mi Fitness** einmal kurz und synchronisiere dein Xiaomi Smart Band 11 (Stelle sicher, dass in Mi Fitness der Sync zu Health Connect aktiv ist).
2. Öffne **Eisen & Biofeedback** → unten auf **Mehr** → **Import & Sync** → **Berechtigungen anfordern** → gewünschte Leserechte freigeben → **Jetzt synchronisieren**.

## Updates einspielen
Wenn wir später etwas ändern: Einfach in AI Studio wieder auf **GitHub Push** tippen → GitHub baut automatisch eine neue `.apk` → auf dem Handy drüberinstallieren. Deine gespeicherten Daten bleiben dabei erhalten (vor größeren Updates empfiehlt sich trotzdem ein kurzes `.db`-Backup in Einstellungen → Google Drive).
