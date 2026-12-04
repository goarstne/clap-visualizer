# djay Pro OSC – Integrationskonzept für CLAP Visualizer

Quelle: [Algoriddim djay Pro for Mac – Sending OSC to other apps](https://help.algoriddim.com/user-manual/djay-pro-mac/settings/osc)

## 1. Überblick über djay Pro OSC

- **Aktivierung in djay Pro (Mac/Windows):** `djay Pro → Settings (⌘ ,) → Advanced → Enable OSC` (Ziel-IP und UDP-Port angeben, z. B. `127.0.0.1` und `10000` lokal oder LAN-IP des Visualizer-Rechners).
- **Richtung:** Nur ausgehend (djay Pro sendet seinen kompletten Status per **UDP**, kann aber nicht über OSC ferngesteuert werden).
- **Taktung:** Kontinuierliche Werte (Playback-Position, Level-Meter) mit **60 Hz**; selten ändernde Werte (Play/Pause, Loop, Track-Metadaten, Stems, Segmente) **nur bei Änderung**.
- **Adress-Schema:** Alle Adressen beginnen mit `/djay`. Decks sind `turntable1` bis `turntable4`, der Mixer ist `mixer`.

### Relevante OSC-Adressen

| Bereich | Adressen (Beispiel Deck 1) | Werte / Bedeutung |
| --- | --- | --- |
| **Mixer** | `/djay/mixer/crossfader` | `0.0` (links), `0.5` (Mitte), `1.0` (rechts) |
| | `/djay/mixer/turntable1/lineFader`, `/externalLineFader` | Line-Fader `0.0..1.0` (inkl. USB-MIDI-Mixer) |
| | `/djay/mixer/turntable1/eq/low`, `/mid`, `/high` | EQ-Regler `-1.0..1.0` |
| | `/djay/mixer/turntable1/filter/position`, `/type` | Filter-Knob `-1.0..1.0`, Filter-Typ |
| | `/djay/mixer/turntable1/meter` | Pre-Fader-Pegel in dB (`-300..+24`, rot ab `0`) |
| **Song** | `/djay/turntable1/song/loaded` | `1` / `0` |
| | `/djay/turntable1/song/title`, `/artist`, `/album`, `/genre` | ASCII-Text (Sonderzeichen als `\123`-Escapes) |
| | `/djay/turntable1/song/duration`, `/bpm`, `/key` | Länge (s), Basis-BPM, Tonart (`0` = C-Dur, `1` = a-Moll, …) |
| **Playback** | `/djay/turntable1/playback/playing` | `1` / `0` |
| | `/djay/turntable1/playback/bpm`, `/key`, `/time` | Aktuelle BPM, Tonart (inkl. Pitch), Zeitposition (s) |
| | `/djay/turntable1/playback/bar`, `/beat`, `/phase`, `/barPhase` | Takt (ab 1), Beat (`1..4`), Beat-Phase (`0..1`), Bar-Phase (`0..4`) |
| | `/djay/turntable1/playback/segment/type`, `/upcomingType` | Aktuelle & kommende Song-Sektion (z. B. `Verse`, `Chorus`) |
| **Loop** | `/djay/turntable1/loop/active`, `/beats`, `/inTime`, `/outTime` | Loop aktiv (`1`/`0`), Länge in Beats, In/Out (s) |
| **FX (1–3)** | `/djay/turntable1/fx/1/type`, `/active`, `/dryWet` | Effektname, aktiv (`1`/`0`), Dry/Wet (`0..1`) |
| | `/djay/turntable1/fx/1/parameterIsStepped`, `/parameterSteppedValue`, `/parameterContinuousValue` | Effekt-Parameter (Beats oder `0..1`) |
| **Neural Mix™** | `/djay/turntable1/neuralmix/{drums,bass,harmonic,vocals}/audibleVolume` | Tatsächliche Stem-Lautstärke inkl. Mute/Solo/EQ/Crossfader (`0..2.0`) |
| | `/djay/turntable1/neuralmix/{drums,bass,harmonic,vocals}/{level,mute,solo}` | Stem-Fader (`0..1`), Mute (`1`/`0`), Solo (`1`/`0`) |
| | `/djay/turntable1/neuralmix/eq/{low,mid,high}` | Neural-Mix-EQ (`0..2.0`) |

---

## 2. Sinnvolle Integrationen in CLAP Visualizer

### A. Präziser Transport & echtes Play/Stop (Upgrade zu Ableton Link)
- **Problem bisher:** Ableton Link meldet nicht, ob djay Pro gerade spielt oder pausiert ist (vgl. `README.md`), und kennt keine Song-Taktnummern.
- **Lösung mit OSC:** Aus `/playback/{playing,bpm,bar,beat,barPhase,time}` sowie `crossfader` + `lineFader` (bzw. `externalLineFader`) wird automatisch das aktive **On-Air-Deck** bestimmt. Daraus lässt sich direkt das bestehende `transport`-Event (`bpm`, `playing`, `beat = (bar - 1) * 4 + barPhase`) speisen – optional als höhere Priorität gegenüber Ableton Link.

### B. Live Song-Struktur für Auto-DJ (ohne Offline-`songprep.py`)
- **Problem bisher:** `tools/songprep.py` benötigt lokale Audiodateien und schätzt Song-Teile offline.
- **Lösung mit OSC:** `/playback/segment/type` und `/playback/segment/upcomingType` liefern live für **jeden** Track (auch Streaming-Quellen) die Song-Struktur.
- **Einbindung in `web/engine.js`:** Der `autoPlan`/`autoLook`-Director reagiert direkt auf die echte Sektion:
  - Ruhige Looks in `Intro`, `Verse`, `Outro`
  - Build-up-Fills anhand von `upcomingType` kurz vor dem Übergang
  - Maximale Energie / Preset-Wechsel / Strobe-Salve exakt beim Einstieg in `Chorus` / `Drop`

### C. Live-Lyrics & Track-Titel direkt in die Graffiti-Engine
- **Datenbasis:** `/song/{title,artist,album,genre,duration,key}` + `/playback/time` (60 Hz).
- **Einbindung in `web/tags.js` & `tools/songprep.py`:**
  1. **Track-Overlay / Handstyle-Tag:** Sobald ein neuer Track on-air geht, optional `Artist – Title` über `trig: title` oder `VJTags.textToStrokes` einblenden.
  2. **Automatische Live-Lyrics:** Sobald `artist`, `title` und `duration` eingehen, im Hintergrund über **LRCLIB** die zeitcodierte `.lrc`-Datei laden (Logik bereits in `tools/songprep.py` vorhanden), lokal cachen und exakt zu `/playback/time` als Graffiti-Lyrics auf die Wand sprühen.
  3. **Harmonische Farbgebung:** Optional `/playback/key` (0..23) auf eine Grund-Farbpalette (`fx.hue`) abbilden.

### D. Mixer-Crossfader → Visual Deck A/B (`xfade`)
- **Datenbasis:** `/djay/mixer/crossfader` (`0..1`).
- **Einbindung:** Optionaler Toggle auf der Fernbedienung (*„Follow DJ Crossfader“*): Koppelt den DJ-Crossfader direkt an den Visual-Crossfader `xfade` (Deck A ↔ Deck B). Ist ein Visual-Deck komplett ausgeblendet, kann automatisch ein neues Preset für den nächsten Übergang vorgeladen werden.

### E. Neural Mix™ Stems → Echte Break- & Vocal-Reaktion
- **Datenbasis:** `/neuralmix/{drums,bass,harmonic,vocals}/audibleVolume` (`0..2.0`).
- **Einbindung:**
  - Sind die **Drums rausgedreht** (`audibleVolume == 0`), fährt der Visualizer Beat-Bounce/Strobe sofort in den ruhigen Break-Modus.
  - Bei **Vocals solo** können Graffiti-Tags/Lyrics optisch hervorgehoben werden.
  - Beim Wiedereinsetzen der Drums zündet sofort wieder der volle Peak-Look.

### F. Filter-Sweeps, Loops & DJ-FX → PostFX-Modulation
- `/mixer/turntableN/filter/position` (`-1..1`) → moduliert bei Filter-Sweeps z. B. `fx.warp`, `fx.rgb` oder `fx.trails`.
- `/loop/active` + `/loop/beats` (kurze Loops `<= 1` Beat) → triggert optional `m.stutter`, `m.glitch` oder `m.zoom`.
- `/fx/1..3/{active,dryWet}` → spiegelt DJ-Effekte subtil im PostFX-Shader (`web/postfx.js`).

---

## 3. Architektur-Vorschlag

Da Browser kein rohes UDP empfangen können, läuft der OSC-Empfänger auf der Server-/Host-Seite. Ein minimaler OSC-Parser für `/djay/...` (4-Byte-Alignment, Type-Tags `,f`, `,i`, `,s`, Big-Endian) benötigt ca. 60–80 Zeilen Code ohne externe Bibliotheken.

### Komponenten
1. **UDP-OSC-Listener (Default-Port `10000`, `VSTVIS_OSC_PORT`):**
   - **Variante A (Quick-Start / macOS-tauglich):** Eigenständige Node.js-Bridge (`tools/djay-osc-bridge.js`), die UDP `10000` von djay Pro empfängt und gedrosselt per WebSocket an den laufenden Visualizer-Server (`/ws`) sendet.
   - **Variante B (Nativ):** Direkter nicht-blockierender UDP-Socket in der Server-Loop von `plugin/clapvisualizer.cpp`.
2. **Master-Deck-Aggregation:**
   - Ermittelt aus `crossfader`, `lineFader`/`externalLineFader`, `playing` und `meter` das dominante Deck (1–4) und filtert die 60-Hz-Flut auf gedrosselte Events (~20 Hz für kontinuierliche Werte, sofort für diskrete Events wie `song`, `segment`, `loop`, `neuralmix`).
3. **WebSocket-Nachrichtenformat (Entwurf):**

```json
{
  "type": "djay",
  "deck": 1,
  "playing": true,
  "bpm": 124.0,
  "bar": 33,
  "beat": 1,
  "barPhase": 0.12,
  "time": 62.45,
  "xfade": 0.0,
  "segment": "Chorus",
  "upcoming": "Verse",
  "song": {
    "title": "Track Name",
    "artist": "Artist Name",
    "genre": "Hip-Hop",
    "duration": 214.5,
    "key": 1
  },
  "stems": { "drums": 1.0, "bass": 1.0, "harmonic": 1.0, "vocals": 1.0 },
  "filter": 0.0,
  "loop": { "active": false, "beats": 4 }
}
```

4. **UI-Schalter in `web/remote.html`:**
   - Kompakter **🎛 djay OSC**-Status/Toggle (analog zu `🔗 Link`) sowie einzelne Optionen: *Follow Crossfader*, *Auto Lyrics*, *Filter/Loop FX*.

---

## 4. Umsetzungsplan in 3 Stufen

1. **Stufe 1 (Quick Win):** UDP-OSC-Empfänger (`tools/djay-osc-bridge.js` oder in `clapvisualizer.cpp`) + Master-Deck-Auswahl + `{"type":"djay", ...}`-Event + Anbindung an Transport, Auto-DJ (`segment`/`upcomingType`) und Track-Titel-Overlay.
2. **Stufe 2 (Performance):** Crossfader-Sync (`xfade`), Neural-Mix-Stem-Reaktion und Filter-/Loop-FX-Modulation (jeweils einzeln auf der Remote umschaltbar).
3. **Stufe 3 (Live-Lyrics):** Automatisches LRCLIB-Fetching anhand der OSC-Song-Metadaten (inkl. lokalem Cache) → Live-Graffiti-Lyrics synchron zu `/playback/time`.
