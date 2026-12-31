# 🎆 Silvester-Bingo

Eine selbst gehostete Multiplayer-Web-App für **Silvester-Bingo** im festlichen Neujahrs-Design (Mitternachtsblau, Champagner-Gold, Live-Feuerwerk & Neujahrs-Countdown) — gebaut mit reinem Node.js ohne externe Pakete.

## Funktionen

- **Beliebig viele Spieler über Benutzernamen**: Jeder Gast gibt einfach seinen Benutzernamen ein und erhält automatisch eine individuell gemischte Bingo-Karte. Beim erneuten Eingeben desselben Benutzernamens wird die eigene Karte inklusive aller Häkchen wiederhergestellt.
- **Host-Rechte & Spieler-Freigaben**: Der **erste Login** wird automatisch **Host (👑)** und darf die Wortliste bearbeiten, neue Runden starten und über **„Freigaben“** (oder direkt in der Spieler-Ansicht) weitere Spieler gezielt zum Wörter-Bearbeiten freischalten oder wieder sperren. Alle anderen Spieler können nur ihre eigene Karte spielen.
- **Eigene Wörter definieren**: Über **„Wörter bearbeiten“** können der Host und freigeschaltete Spieler die komplette Wortliste frei bearbeiten, einzelne Wörter hinzufügen, die Liste leeren oder per JSON importieren/exportieren. Eine Silvester-Vorlage (30 Begriffe) ist bereits vorkonfiguriert.
- **Flexible Spielfeldgröße**: Unterstützt **3×3**, **4×4** und **5×5** Bingo-Karten sowie ein optionales Freifeld in der Mitte (`🥂 PROST!`).
- **Live-Rangliste & Echtzeit-Updates (SSE)**: Alle verbundenen Geräte sehen sofort den Fortschritt aller Spieler, Live-Benachrichtigungen bei einem **BINGO!** oder **Full House** und können jede Spielerkarte zur Prüfung anklicken.
- **Mobile-First Smartphone-Design**: Feste Daumen-Navigation unten (Karte, Rangliste, Shows, Wörter, Freigaben), kompaktes 5×5-Spielfeld direkt im Blick und Bottom-Sheet-Dialoge für iOS & Android.
- **🌍 Weltweite Silvester-Feuerwerke & Live-Shows**: Direkter In-Page-Player für Live-Feuerwerke aus aller Welt (Sydney, Dubai, Berlin, London, Paris, New York, Rio, Taipei, Hongkong, Singapur, Tokio, Auckland & Multi-Cam) — gruppiert nach Regionen, sortierbar nach Live-Zuschauern/Aufrufen, Show-Größe oder nächster Mitternacht.
- **Festlicher Silvester-Style**: Animiertes Canvas-Feuerwerk (jederzeit pausierbar, respektiert `prefers-reduced-motion`) und Live-Countdown bis Mitternacht.
- **Optionaler Host-Schutz**: Über die Umgebungsvariable `ADMIN_PASSWORD` lassen sich der Wort-Editor und Runden-Resets auf Wunsch absichern.

## Lokal ohne Docker starten

Voraussetzung: **Node.js 18 oder neuer** (keine `npm install`-Abhängigkeiten nötig).

```bash
node server.js
```

Danach im Browser öffnen:

```text
http://localhost:3002
```

## Mit Docker starten

### Mit Docker Compose (empfohlen)

```bash
docker compose up -d --build
```

Die App ist danach unter `http://localhost:3002` erreichbar. Wörter, Spieler und Fortschritte werden dauerhaft im Docker-Volume `silvesterbingo_data` gespeichert.

Zum Stoppen:

```bash
docker compose down
```

### Direkt mit Docker

```bash
docker build -t silvester-bingo .
docker run -d --name silvester-bingo -p 3002:3002 -v silvesterbingo_data:/app/data --restart unless-stopped silvester-bingo
```

## Konfiguration über Umgebungsvariablen (optional)

| Variable | Standard | Beschreibung |
| --- | --- | --- |
| `PORT` | `3002` | Port des HTTP-Servers |
| `HOST` | `0.0.0.0` | Netzwerk-Interface |
| `DATA_FILE` | `./data/bingo.json` | Speicherort für Wortliste und Spielstand |
| `ADMIN_PASSWORD` | *(leer)* | Optionales Passwort zum Schutz des Wort-Editors & Runden-Resets |

## Tests ausführen

```bash
node --test tests/*.test.js
```
