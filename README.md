# Street Rush 🛹

Ein 3D-Endlos-Runner im Browser: Lauf über die Gleise, weich Zügen aus und lass dich nicht vom Kommissar erwischen.
Läuft auf dem Handy (Wischen) und am PC (Tastatur), ohne Installation. Man kann es auch zum Homescreen hinzufügen.

## Features

- **Endlose Strecke** mit 3 Gleisen, stehenden und **entgegenkommenden Zügen**, Rampen, Absperrungen zum Drüberspringen, Schildern zum Drunterrollen und Bauzäunen. Das Spiel wird mit der Zeit immer schneller und schwerer.
- **Realistische Sprunghöhe:** Auf einen Zug kommst du nur über eine **gelbe Rampe** oder mit eingesammelten **Sprungschuhen**.
- **Kommissar:** Läuft hinter dir her. Stößt du seitlich irgendwo an, stolperst du und er holt auf. Passiert das zweimal kurz hintereinander, hat er dich. Frontal gegen ein Hindernis = sofort erwischt.
- **Skateboard statt Hoverboard:** Zweimal tippen (oder Leertaste). Es hält 25 s und schützt dich einmal vor einem Unfall. Boards sind begrenzt und können im Shop nachgekauft werden.
- **Power-ups:** Münzmagnet 🧲, Sprungschuhe 👟, 2× Punkte ✖️, Jetpack 🚀. Alle lassen sich im Shop aufwerten.
- **Münzen sammeln** und damit Skins, Skateboard-Designs, Skateboards und Upgrades kaufen.
- **Fast unendlich viele Skins:** 17 handgemachte Top-Skins (Maskenmann, Baggy King, Gasmasken-Gang, Totenkopf, Drip Lord, Osterhase, Kürbiskopf, Weihnachtself …) plus eine **endlose Galerie** generierter Skins mit Masken, Baggy Jeans, Hoodies, Caps, Ketten, Kopfhörern usw. in vier Seltenheitsstufen.
- **Jahreszeiten-Themen**, die sich automatisch nach dem Datum richten und im Menü auch frei wählbar sind:
  - 🎄 Weihnachten (24. Nov. – 26. Dez.): Schnee, Weihnachtsbäume, Schneemänner, Geschenke, Lichterketten
  - 🎃 Halloween (Oktober): Nacht, Vollmond, Kürbisse, Grabsteine, Geister, Fledermäuse
  - 🐰 Ostern (2 Wochen vor bis 1 Woche nach Ostern): Ostereier, Osterhasen, Blumen
  - 🌸 Frühling, ☀️ Sommer, 🍂 Herbst, ❄️ Winter
- **Rennen gegen Freunde:** Einer erstellt einen Raum und bekommt einen 5-stelligen Code, der andere tritt mit dem Code bei. Beide laufen dieselbe Strecke bis zum Ziel (1.800 m). Der Sieger bekommt 500 Münzen. Ohne Freund geht auch ein Übungsrennen gegen einen Bot.

## Steuerung

| Aktion | Handy | PC |
|---|---|---|
| Spur wechseln | nach links/rechts wischen | ← → oder A/D |
| Springen | nach oben wischen | ↑ oder W |
| Rollen / schnell landen | nach unten wischen | ↓ oder S |
| Skateboard | zweimal tippen oder Board-Knopf | Leertaste |
| Pause | ❚❚ | Esc / P |

## Spielen

Das Spiel ist eine reine Webseite, braucht aber einen Webserver, weil der Browser JavaScript-Module nicht direkt von der Festplatte lädt.

**Am PC testen:**

```bash
python3 -m http.server 8000
# dann im Browser http://localhost:8000 öffnen
```

**Auf dem Handy spielen:** Am einfachsten über GitHub Pages: im Repository unter *Settings → Pages* den Branch auswählen. Dann ist das Spiel unter `https://<benutzer>.github.io/<repo>/` erreichbar und lässt sich über „Zum Home-Bildschirm hinzufügen“ wie eine App starten.

## Mehrspieler – technische Hinweise

- Die Verbindung läuft direkt zwischen den Geräten (WebRTC). Zum Finden des Mitspielers wird der kostenlose öffentliche PeerJS-Vermittlungsserver genutzt, deshalb brauchen beide Internet.
- In manchen Netzen (z. B. einige Mobilfunk- oder Firmennetze) ist eine direkte Verbindung blockiert. Dann hilft es meist, wenn beide im selben WLAN sind.

## Aufbau

```
index.html          Oberfläche
css/style.css       Styling
js/main.js          Menüs, Shop, Lobby, Belohnungen
js/game.js          Spiel-Logik, Physik, Kollisionen, Kamera, Kommissar, Rennen
js/track.js         Streckengenerator, Züge, Hindernisse, Münzen, Power-ups
js/scenery.js       Umgebung, Häuser, Jahreszeiten-Deko, Wetter
js/character.js     3D-Figuren und Animationen, Skateboard
js/skins.js         Skins (handgemacht + endlose Galerie), Boards
js/themes.js        Themen und Datumslogik
js/textures.js      prozedurale Texturen (Graffiti, Fassaden, Züge …)
js/audio.js         synthetische Sounds und Musik
js/net.js           Mehrspieler (PeerJS) und Bot
vendor/             three.js 0.160 und PeerJS 1.5.4 (lokal, damit es auch ohne CDN läuft)
```

Alle Grafiken und Sounds werden im Code erzeugt, es gibt keine externen Bild- oder Audiodateien.
