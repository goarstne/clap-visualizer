<div align="center">

<img src="docs/banner.jpg" alt="CLAP Visualizer: graffiti track tags, 3D fractals, live VJ studio" width="100%">

# 🎛️ CLAP Visualizer

### Any sound in. Live visuals out. Your iPad on the faders.

[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg)](LICENSE)
![Plugin: CLAP](https://img.shields.io/badge/Plugin-CLAP-a855f7)
![Linux ARM64](https://img.shields.io/badge/Linux-ARM64-22c55e)
[![djay Pro: OSC](https://img.shields.io/badge/djay%20Pro-OSC%20support-f59e0b)](docs/DJAY_OSC.md)
![Twitch: OBS overlay](https://img.shields.io/badge/Twitch-OBS%20overlay-9146ff)
![WebGL2](https://img.shields.io/badge/WebGL2-Butterchurn%20%2B%20raymarching-ef4444)
![Ableton Link](https://img.shields.io/badge/Ableton-Link-111827)

**CLAP Visualizer is a live VJ studio that runs in the browser.** Feed it with *whatever makes your sound*: a DAW, a DJ app, a mixer or any audio input. It paints the music with MilkDrop presets and raymarched 3D fractals, tags the artist and track name onto the screen as graffiti, mixes in a glitched live camera, and lets an auto-director run the show while you stay in control from a tablet.

[**▶ Watch the demo**](https://github.com/goarstne/clap-visualizer/releases/download/v1.1.0/clap-visualizer-demo.mp4) · [**🎨 Graffiti demo**](https://github.com/goarstne/clap-visualizer/releases/download/v1.1.0/clap-visualizer-tags-demo.mp4) · [**Releases**](https://github.com/goarstne/clap-visualizer/releases) · [**Control protocol**](docs/CONTROL.md) · [**djay OSC**](docs/DJAY_OSC.md)

![iPad controller mockup using the real web interface](docs/ipad-control.png)

</div>

## Pick your way in

The visuals always run in a browser (WebGL2). What changes is how the sound and the tempo get there:

| | **🎚 Plugin in a DAW** | **🎧 Live mode, no DAW** | **🍎 djay Pro on the Mac** | **🎤 Any audio input** |
|---|---|---|---|---|
| **For** | Producing, mixing, mastering sessions | DJ sets with a mixer or sound card | Streaming a djay Pro set to Twitch | Everything else: line in, loopback, microphone |
| **Sound comes from** | The CLAP effect on a REAPER (or other CLAP host) track or master | PipeWire input, or what an output plays | A loopback device such as BlackHole | The browser's audio input (`?input=`) |
| **Tempo and beat from** | Host transport | Ableton Link | djay Pro over OSC | Beat analysis in the browser |
| **Track name, song part, stems** | no | no | **yes**, from djay's OSC | no |
| **Runs on** | Linux (ARM64 tested) | Linux | macOS | any machine with Node 18+ and a browser |
| **Start with** | `make install`, add the effect | `clapvisualizer` start window | `node tools/djay-bridge.js` | `node tools/djay-bridge.js`, open `/?input=1` |

All four serve the **same display, controller and overlay pages** and speak the same WebSocket protocol, so everything below works in every mode. Details: [plugin setup](#setup-linux-arm64-reaper-and-omarchy), [live mode](#live-mode-without-reaper), [djay Pro and Twitch](#streaming-a-djay-pro-set-to-twitch-macos-obs), [Link](#ableton-link-djay-pro-traktor-live).

## 🎧 djay Pro OSC support

CLAP Visualizer speaks **[algoriddim djay Pro](https://www.algoriddim.com/djay-pro-mac)'s built-in OSC**. Switch on *Enable OSC* in djay (Settings → Advanced), start `node tools/djay-bridge.js` and the show follows your set, with no plugin and no extra software on the DJ side.

| djay Pro sends | CLAP Visualizer does |
|---|---|
| **Deck on air** (crossfader, line faders, play state, meters) | Picks the deck you actually hear, also in a 4-deck setup |
| **Tempo, bar, beat phase, song position** | Beat grid for quantized triggers, beat pulse and every tempo-synced effect, with a true play/stop that Link cannot tell |
| **Artist and title** | Sprays them onto the wall as graffiti, shows the OBS lower third, fetches synced lyrics |
| **Song part** (verse, chorus, ...) | The Auto director changes pace and camera with the part; fractal flight speeds up in the chorus |
| **Neural Mix stems** | With the drums turned out, the visuals play a calm break; vocals and drums scale the reaction |
| **Cue and hot-cue jumps** | Cut to a new preset and camera look on the cue |
| **Crossfader** | Optional **DJ Mix** link: the visual crossfader follows the audio crossfader |

OSC runs one way (djay to the visualizer), so nothing in your djay setup can be changed from here. Full address list and design notes: [docs/DJAY_OSC.md](docs/DJAY_OSC.md). *djay and algoriddim are trademarks of algoriddim GmbH; this is an independent open-source project and not affiliated with or endorsed by algoriddim.*

## Gallery

### Artist and track, sprayed on the wall

Load a track in djay Pro and its **artist and title are tagged onto the screen as animated graffiti**, written stroke by stroke in neon, with halo and underline flairs, mixed into the picture so it runs through mirror, kaleidoscope, colour and trails. It wipes itself after twelve seconds and never repeats for a track you already showed (reset button on the DJ page).

<table>
<tr>
<td width="50%"><img src="docs/shots/display-tag-track-1.jpg" alt="Kendrick Lamar, HUMBLE. tagged in neon on a plasma background"><br><sub><b>Kendrick Lamar · HUMBLE.</b> on a plasma shader</sub></td>
<td width="50%"><img src="docs/shots/display-tag-track-2.jpg" alt="Dr. Dre, Still D.R.E. tagged in pink and cyan neon"><br><sub><b>Dr. Dre · Still D.R.E.</b> in pink and cyan neon</sub></td>
</tr>
</table>

For the stream, **`overlay.html`** is a transparent 1920×1080 OBS browser source with a lower-third that slides in when a track starts:

<img src="docs/shots/overlay-card.jpg" alt="OBS lower third with title, artist, BPM and song part" width="520">

### Visuals

<table>
<tr>
<td width="33%"><img src="docs/shots/IM-PixelTunnel.jpg" alt="ISF shader: pixel tunnel"><br><sub><b>ISF</b> · PixelTunnel</sub></td>
<td width="33%"><img src="docs/shots/IM-KaleidoKnot.jpg" alt="ISF shader: kaleido knot"><br><sub><b>ISF</b> · KaleidoKnot</sub></td>
<td width="33%"><img src="docs/shots/IM-Fold-V3-Final.jpg" alt="ISF shader: fold"><br><sub><b>ISF</b> · Fold V3</sub></td>
</tr>
</table>

**Picture layouts and looks** from the 🖼 page, shown with the public-domain demo pictures:

<img src="docs/shots/pictures-layouts.jpg" alt="Eight picture layouts" width="900">
<img src="docs/shots/pictures-looks.jpg" alt="Eight picture looks" width="900">

**Depth parallax** turns a flat picture into a small 3D scene, here the Pillars of Creation (public domain):

<img src="docs/shots/depth-parallax.gif" alt="Depth parallax on a Hubble picture" width="560">


<table>
<tr>
<td width="33%"><img src="docs/shots/display-mandelbulb.jpg" alt="Raymarched Mandelbulb"><br><sub><b>Mandelbulb</b>: raymarched 3D fractal with autopilot flight</sub></td>
<td width="33%"><img src="docs/shots/display-menger.jpg" alt="Menger sponge"><br><sub><b>Menger sponge</b>: the camera dives in and never ends</sub></td>
<td width="33%"><img src="docs/shots/display-tunnel.jpg" alt="Tunnel shader"><br><sub><b>Built-in shaders</b> next to 250+ MilkDrop presets</sub></td>
</tr>
</table>

### The controller

Everything is played from a tablet (or any browser). Landscape iPad is the main layout, phones work too.

<table>
<tr>
<td colspan="2"><img src="docs/shots/remote-main.jpg" alt="Main controller page"><br><sub><b>Main page</b>: decks, crossfader, presets, five image layers, XY pads, 16 momentary effects, scenes and effect faders</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/shots/remote-perform.jpg" alt="Perform pads"><br><sub><b>🎛 Perform</b>: 98 colour-coded pads, one hand, no menus</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/shots/remote-camera.jpg" alt="Camera page"><br><sub><b>📷 Camera</b>: datamosh, VHS, glitch, looks, hold-to-mosh</sub></td>
<td width="50%"><img src="docs/shots/remote-fractal.jpg" alt="Fractal page"><br><sub><b>🚀 Fractal</b>: flight, pace, new start</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/shots/remote-dj.jpg" alt="DJ page"><br><sub><b>🎧 DJ</b>: djay Pro track, tempo, song part, stems, lyrics</sub></td>
<td width="50%"><img src="docs/shots/remote-auto.jpg" alt="Auto director settings"><br><sub><b>🤖 Auto</b>: the director's looks, fills and pools</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/shots/remote-pictures.jpg" alt="Pictures page"><br><sub><b>🖼 Pictures</b>: gallery, slots, eight layouts, eight looks and the picture auto</sub></td>
<td width="50%"><img src="docs/shots/remote-picture-auto.jpg" alt="Picture auto settings"><br><sub><b>⚙ Auto page</b>: which layouts and looks the picture auto may use</sub></td>
</tr>
</table>

The graffiti wall, the sound-card start window, the plugin window and the QR share picture are shown further down.

## Features

### 🎚️ Mixing and visuals
| | |
|---|---|
| **Two visual decks** | A/B crossfader, timed blends (0 to 10 s), swap, next/prev/random, automatic switching, quantized to beat, bar or 4 bars from the host transport |
| **MilkDrop** | Bundled Butterchurn presets with search, group filter, favourites and pool filter (All / Milk / Shader / Favs) |
| **Ten built-in shaders** | Spectrum, oscilloscope, circle, tunnel, plasma, stars, grid and the raymarched **Mandelbulb**, **Mandelbox** and **Menger sponge** |
| **ISF shaders** | 18 bundled generators plus any [ISF](https://isf.video) file you drop into `web/isf/` (`make isf`): multi-pass, persistent buffers, audio inputs; they join pools, favourites and the Auto director |
| **Musical analysis** | Kick, bass, lead and hats as Clubber-style 4D vectors (`[energy, envelope, trigger, pitch]`), live meters, trigger lights and detected note names |
| **Stem selectors** | Kick, Bass, Lead and Hats switches decide which part of the sound drives the visuals |
| **Effects** | 16 momentary effects (flash, blackout, invert, freeze, kick, mirror, kaleido, strobe, zoom, spin, RGB split, trails, hue, mono, shake, turbo) plus 8 hard ones in Perform (glitch, stutter, tunnel, neon edges, pixel, vortex, thermal, shockwave) |
| **Faders and XY pads** | 18 effect faders, each linkable to the beat, four assignable XY pads with spring return |
| **Scenes** | Eight slots, tap to load, hold to save, saved with the project |

### 🖼️ Images, camera and graffiti
| | |
|---|---|
| **Five image layers** | Drag, pinch, rotate, opacity, six blend modes, tiling, mirror, flips, invert, hue, wobble, bass pulse, alpha and stretch reaction, depth cut, pin across scenes |
| **Depth parallax** | A DepthFlow-style 3D camera move over any picture or the live camera: orbit, sway, nod or a swing with the bar, driven by the kick; depth from Depth Anything |
| **Pictures page (🖼)** | Gallery of everything in `pictures/`, five slots, one tap puts a picture into the selected slot; **eight layouts** (full screen, duo, triptych, quad, cascade, pile, tunnel, burst) and **eight looks** (clean, pulse, kaleido, dream, depth 3D, ghost, glitch, neon) in one tap each |
| **Picture auto** | Its own director for pictures: every 1 to 16 bars a new composition of 1 to 5 pictures with a fitting layout, a look, optional depth parallax and a zoom, spin or flash on the bar. Every picture comes up once before any repeats; ★ in the gallery picks which pictures take part; the ⚙ page limits layouts and looks. Runs without the 🤖 Auto mode, which then leaves the pictures alone |
| **Image shots** | Zoom, spin and flash one-shots, plus light drawing with up to three fingers |
| **Live camera** | Phone, tablet or webcam into any image slot over WebRTC |
| **Camera FX** | **Datamosh** (macroblocks smear with the motion), **VHS tape** (wobble, tracking band, dropouts, head-switching noise) and **glitch**; six one-tap looks, hold-to-mosh, I-FRAME to bring the picture back |
| **Depth cut** | Depth Anything V2 keeps what is close and makes the background transparent |
| **Graffiti wall** | Draw tags with your finger, three spray-can caps (skinny, fat with aerosol mist, chisel), live spraying, undo, wipe |
| **Tag looks and motion** | Pulse, drips, neon, glitch, rainbow, zoom, spin, drift, wave, trail, light, negative, melt, all tempo-synced |
| **Lyric tagging** | Multi-line queue sprayed as single-stroke handstyle with underline, crown, halo or quote flairs, manual or every 2/4/8 bars |

### 🚀 Fractals
| | |
|---|---|
| **Autopilot flight** | The camera dives endlessly into Mandelbulb, Mandelbox and Menger, brakes in front of walls, is pushed by the kick and rolls with the lead |
| **Controls** | Pace (0.25× to 3×), new start, choice of fractal; with Auto and a song, the song part sets the pace |

### 🤖 Auto director (made for hip-hop)
| | |
|---|---|
| **Thinks in bars and phrases** | New look every 8 bars, new preset every 16, fills at the end of every 4 bars, bigger moments when the drums hit harder |
| **Reads the song** | Verse, chorus and breaks from djay Pro; with the drums out in Neural Mix it plays a calm break |
| **Camera director** | Cycles full-screen tiles, rotation, mirror, flips and invert on bars, cues and segments |
| **You stay in charge** | Intensity, pools, which parts are automatic, 🔒 lock the preset; strobe, blackout, freeze and stems stay manual; switching Auto off restores your settings |

### 🎧 DJ and streaming
| | |
|---|---|
| **djay Pro bridge (macOS)** | `tools/djay-bridge.js` reads djay's OSC: deck on air, tempo, bar, song position, song part, Neural Mix stems and cue jumps; no plugin, no npm packages |
| **Twitch overlay** | `overlay.html` is a 1920×1080 OBS browser source with artist, title, BPM and part, shown when a track starts |
| **Synced lyrics** | From local `.lrc`/`.txt`, LRCLIB or lyrics.ovh, sprayed onto the wall as graffiti; reload button on the DJ page |
| **Ableton Link** | Follow the tempo and bar of djay Pro, Traktor or Live |
| **Live mode** | No DAW: start window for Linux with *Live* and *Live + Auto DJ*, sound from a sound-card input or from what an output plays |
| **Any audio input** | `?input=BlackHole` (or `?input=1`) analyses a browser audio input on any machine, no plugin needed |

### 📱 Control and sharing
| | |
|---|---|
| **Touch-first remote** | Relative faders, XY pads, momentary and latching buttons, big iPad pages for Camera, Fractal and DJ |
| **Perform mode** | 98 pads (12 × 9 landscape), coloured by function, LOCK to keep effects on |
| **Phones and guests** | QR code in the plugin window, start page for remote-only or display + remote, optional one-click Cloudflare tunnel |
| **Listen along** | Hear the master bus on any device (16-bit stereo, about 1.5 Mbit/s) |
| **Self-updating pages** | Open pages hash the served files and reload themselves after an update |
| **Local and private** | No cloud account, bundled libraries, WebSocket only for pages served by the host |

### 🔊 Audio and plugin
| | |
|---|---|
| **Clean passthrough** | Stereo float/double passthrough; analysis and networking run outside the audio callback |
| **Host integration** | CLAP state extension keeps the controller state in the DAW project |
| **Open protocol** | Plain JSON over WebSocket, documented in [PROTOCOL.md](docs/PROTOCOL.md) and [CONTROL.md](docs/CONTROL.md) |

## Graffiti tags

Flip the **Canvas** switch on the controller and the dashboard becomes a wall in the 16:9 shape of the display. Draw with one or several fingers, pick from eight colours, three widths and three spray-can nozzles (**⋅ Skinny** for clean lines, **💨 Fat** for soft aerosol mist and overspray splatter, **✒ Chisel** for angled calligraffiti strokes), undo a stroke or clear the wall. While a tag is being written, a live aerosol nozzle cone sprays at the active stroke tip, and paint drips form at slow turns and bottom edges.

- **🚿 Live spray:** switch **Live** on to stream strokes to the display while your finger moves across the wall; undo and clear update the live tag in place, and **Tag done** locks it onto the wall so the next stroke starts a fresh layer.
- **🥫 Lyric tagging & line queue:** type a shoutout or open **📋 Queue** to paste multi-line song lyrics (saved in the browser). Tap **🥫 Spray line** (or pick **Auto: 2 / 4 / 8 Bars**) to convert the active line into single-stroke street-handstyle paths with bookend sizing, natural word pauses and optional graffiti flairs (**＿ Line**, **👑 Crown**, **😇 Halo**, **❝ Quotes**, **∅ Plain**) and spray it onto the wall in musical time.

**Tag done** sends a drawn tag to the display, where it is mixed into the picture before colour, RGB split and trails and follows mirror and kaleidoscope, so it runs through the effects instead of sitting on top. Up to six tags stay on the wall.

![The wall with a finished tag, ready to send](docs/graffiti-wall.jpg)

Sixteen buttons above the wall shape what the tags do:

| Group | Buttons |
|---|---|
| One-shots, optionally on the next beat or bar | **Write** replays the strokes, **Burst** scatters and reassembles them, **Wipe** clears the wall |
| Looks | **Pulse** on the host beat, **Drips** of running paint, **Neon**, **Glitch**, **Rainbow** |
| Movement in the tempo of the host | **Zoom**, **Rotation**, **Drift**, **Wave**, and **Trail** for a fading tail |
| Melting into the picture | **Light** adds the tag, **Negative** inverts what lies beneath, **Melt** bends and tints the visuals |

![The tag on the display with neon, rainbow and pulse](docs/graffiti-tags.jpg)

The looks and movements combine freely and are saved with the REAPER project; the tags themselves are not stored. [Watch the 90-second graffiti demo ↗](https://github.com/goarstne/clap-visualizer/releases/download/v1.1.0/clap-visualizer-tags-demo.mp4)

## Setup: Linux ARM64, REAPER and Omarchy

The native plugin is Linux-only and uses an X11/XCB window. On an Omarchy Wayland desktop, REAPER's plugin window needs XWayland. Build on the same architecture as your REAPER installation; an ARM64 `.clap` cannot load in an x86_64 host.

1. Install build dependencies on your Arch/Omarchy system:

   ```bash
   sudo pacman -S --needed base-devel git pkgconf cairo libxcb qrencode
   ```

2. Install [REAPER for Linux](https://www.reaper.fm/download.php). For ARM64 choose **Linux aarch64**, extract the archive and run its supplied `install-reaper.sh`. The development machine uses native aarch64 REAPER 7.79. No Windows bridge is needed.

3. Clone, build and install:

   ```bash
   git clone https://github.com/goarstne/clap-visualizer.git
   cd clap-visualizer
   make -j"$(nproc)"
   make install
   ```

   This installs `~/.clap/clapvisualizer.clap` and its adjacent `clapvisualizer.web/` assets. Override the destination with `make install CLAP_DIR=/your/clap/path`. Keep the web directory beside the plugin.

4. In REAPER, rescan the CLAP path in **Preferences → Plug-ins → CLAP** if needed, then add **CLAP Visualizer** to the master FX chain (or a stereo track). Use one instance per port. Play your project so REAPER processes the effect and supplies its transport.

5. Click the **Display** link in the plugin window, or open `http://localhost:8765/` in a WebGL2-capable browser on your computer. Use fullscreen on a second monitor or projector. On the iPad, join the same LAN and open `http://YOUR-COMPUTER-IP:8765/remote.html` in Safari. The plugin window lists LAN addresses. Landscape is the main performance layout; portrait uses two columns.

The iPad controls the browser display; it does not load the native plugin. The mockup above shows the actual interface in an iPad-sized Chromium viewport inside an illustrated tablet frame.

### Your own pictures

Personal images are **excluded from Git**: `Pictues/` (the original local folder), `Pictures/`, `pictures/` and generated `web/pictures/` are ignored. Add JPG, JPEG, PNG or WebP files to a folder of your choice, then run:

```bash
make install PICTURES=/absolute/path/to/your/images
```

Only the first five image slots are shown at a time; each can select a file from the imported list. `make pictures` rebuilds the generated web image folder. It does not delete the source images. Demo images are separate public-domain works with [source credits](demo/CREDITS.md).

### Streaming a djay Pro set to Twitch (macOS, OBS)

This path needs no plugin: `tools/djay-bridge.js` (Node, no packages) serves the pages, relays the controller and listens for djay Pro's OSC. Details of the OSC side: [docs/DJAY_OSC.md](docs/DJAY_OSC.md).

1. **djay Pro:** Settings (⌘ ,) → Advanced → *Enable OSC*, IP `127.0.0.1`, port `10000`.
2. **Start the bridge:** `node tools/djay-bridge.js`, then run `make pictures` once for the image buttons.
3. **Sound for the visuals and the stream:** install a loopback device such as [BlackHole 2ch](https://existential.audio/blackhole/) and, in *Audio MIDI Setup*, make a *Multi-Output Device* of your speakers plus BlackHole as djay's output. Open the display as `http://localhost:8765/?input=BlackHole`; the browser asks for the microphone once and analyses that input (the sound is not played back).
4. **OBS:** add the display as a *Window Capture* of the Chrome window (fullscreen with **F**), because a camera and a microphone prompt need a normal browser. Add the BlackHole device as *Audio Input Capture*. Put `http://localhost:8765/overlay.html` on top as a *Browser source* of 1920×1080: it shows artist, title, BPM and song part of the deck on air for 10 s when a track starts (`?always=1` keeps it up).
5. **Camera of the deck:** open `http://localhost:8765/remote.html`, pick an image slot and tap **📷 Cam**; blend modes, effects and the depth cut work on it like on any picture.

The deck on air is found from crossfader, line faders and play state. It drives the transport (tempo, bar, song position), the Auto director follows the song part (`Verse`, `Chorus` …) and, with the drums turned out in Neural Mix, plays a calm break. Synced lyrics are fetched from LRCLIB (artist and title are sent there) and sprayed as graffiti. `node tools/djaytest.js` tests the bridge.

### Live camera

Select an image slot on the controller and tap **📷 Cam**: the slot now shows the camera of that device, **Flip** switches between back and front camera. Hold the slot to go back to a picture. One camera is shown at a time; every open display gets it.

- **Phones and tablets need the internet link.** Browsers only hand out the camera on `https`, so open the controller through the `https://….trycloudflare.com` address (see below), not through `http://YOUR-COMPUTER-IP:8765`. The video itself still travels directly between the devices over WebRTC; expect a delay of a fraction of a second.
- **A webcam on the display computer** is used when a slot is set to the camera and no phone is sending. The browser asks for permission once on `http://localhost:8765`.
- **Cam depth cut** keeps what is close to the camera and makes the background transparent, so the visuals run behind you. Raise the fader until only the foreground is left. The display computer estimates the depth of the camera picture with [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) on its CPU, a few times per second, and only while the fader is up. Run `make depth` once before `make install`: it downloads the model and onnxruntime-web (41 MB) into `web/vendor/depth/`. Without them the fader does nothing.
- Guests outside your network connect through a public STUN server (`stun.l.google.com`); some mobile networks block that and show no picture.

### Ableton Link: djay Pro, Traktor, Live

The visuals can follow the tempo and bar of a DJ app over [Ableton Link](https://www.ableton.com/link/) instead of the REAPER transport, for example algoriddim **djay Pro** on a laptop, iPad or phone in the same network.

1. Switch Link on in the DJ app first (djay Pro: settings, *Ableton Link*).
2. Then tap **🔗 Link** on the controller. The status bar shows the tempo and `Link 1` for one connected app.

While REAPER plays, its transport keeps priority; while it is stopped (for example when the DJ audio only comes in through an armed track), Link sets tempo, beat and bar. Quantized triggers, beat-synced effects and the beat pulse then land on the DJ's downbeat, with a bar of four beats. Link does not tell whether the DJ app plays, so the visuals keep running on its beat as long as a Link app is connected.

The order matters: Link keeps the tempo of the session that has existed longer, so a visualizer switched on before the DJ app would set the DJ app to its own 120 BPM. That is why the switch is always off after REAPER opens a project. Link needs UDP multicast in the network (port 20808); some guest Wi-Fis block it.

### Live mode: without REAPER

For a DJ set the visualizer does not need a DAW. `make install` also installs a start window: run `clapvisualizer` or pick **CLAP Visualizer** in the app menu, then choose

- **Live + Auto DJ** – Link and 🤖 Auto are on and the display opens full screen (Brave or Chromium in kiosk mode, with a profile of its own), so the visuals run by themselves,
- **Live** – Link is on and you play the visuals from the controller, or
- **DAW** to open REAPER as before.

For both live modes a second list asks where the music comes from: an input of the sound card (the DJ mixer or djay goes into it), or *what plays on* an output. Both choices are remembered. Closing the small live window also closes the full-screen display.

Live mode records the source with PipeWire (`pw-record`), runs the plugin in a small host of its own (`clapvisualizer-live`) and shows the plugin window with the links and QR codes. **Link is on from the start** here, so switch it on in djay before you start the visualizer. Without a Link app the visuals still react to the sound, with no beat grid. Closing the window ends live mode. The controller settings, favourites and scenes of live mode are kept in `~/.config/clapvisualizer/live.json`, separate from REAPER projects. REAPER with the plugin and live mode use the same port 8765, so run one at a time.

The start window needs `zenity`, `jq` and PipeWire (`pw-record`, `pactl`). The single inputs of a Scarlett 2i2 are mono sources; the visuals then get the same signal on both sides.

### Networking and compatibility

The server binds to **all interfaces on port 8765**, without login or TLS. Use a trusted LAN: connected clients can receive audio, control visuals and read the served web assets, including imported images. Do not forward the port to the internet; use the internet link below instead. If a firewall is active, allow TCP 8765 from your tablet's LAN only.

### Phones, QR codes and the internet link

<img src="docs/plugin-window.png" alt="Plugin window with links, two QR codes and the internet link switch" width="640">

The plugin window lists the addresses as links and shows a QR code for the first network address. It opens the start page, which asks whether the device should be the **remote only** or **display + remote** on one page:

| Start page | Display + remote |
|---|---|
| <img src="docs/start-choice.png" alt="Start page with the two choices" width="380"> | <img src="docs/start-both.jpg" alt="Display on top, controller below" width="300"> |

**Sound:** the display has a switch in the bottom left corner (on a big screen it appears on touch or pointer movement). Tap it to hear the master bus on that device. The stream is 16-bit stereo, about 1.5 Mbit/s per listener, and plays roughly a quarter of a second late.

**Start internet link** runs a [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) and shows its `https://….trycloudflare.com` address as a link and a second QR code. It needs `cloudflared` (`sudo pacman -S cloudflared`), no account and no open port. The link is off until you start it, gets a new random address every time and stops with the plugin.

<img src="docs/share-qr.png" alt="Share picture with the QR code of the internet link" width="300" align="right">

**Copy QR picture for sharing** puts this picture on the clipboard (via `wl-copy` or `xclip`), ready to paste into a chat. The addresses in these screenshots are examples.

There is still no login: everyone who has the address can watch, listen, control and load the imported images, so share it like a password. The plugin only accepts WebSocket connections from its own pages, so other websites open in your browser cannot listen in.

<br clear="right">

Set environment variables **before starting REAPER**:

```bash
VSTVIS_PORT=8766 reaper
# Development override instead of installed assets:
VSTVIS_WEB_DIR="$PWD/web" VSTVIS_PORT=8766 reaper
```

The `VSTVIS_*` settings, plugin identifier `org.vstvisualizer.visualizer` and browser storage keys retain their original names for compatibility. This project implements CLAP, with no VST build. Existing users should replace the old `vstvisualizer.clap` installation and its web folder after backing up; do not keep both plugin copies enabled.

If the display is blank, check WebGL2 support and browser console errors. For a disconnected remote, check the LAN IP, port, firewall and that the effect is processing. A port collision leaves audio passthrough running but prevents that instance from serving the UI.

## Development and checks

The CLAP headers are vendored at the revision recorded in [`third_party/clap/REVISION`](third_party/clap/REVISION). No SDK download or JavaScript package installation is needed for the plugin.

```bash
# Tests also need Python 3, Node.js and a working X11/XWayland DISPLAY:
make test
# Run the actual plugin in the included test host, without REAPER:
VSTVIS_WEB_DIR="$PWD/web" tools/fakehost 0 build/clapvisualizer.clap
```

`make test` covers native audio passthrough, state persistence, HTTP path handling, WebSocket framing and relay, browser-side analysis/state logic, and the clickable native window. [`tools/touchtest.js`](tools/touchtest.js) additionally exercises touch controls in landscape and portrait Chromium emulation, and [`tools/camtest.js`](tools/camtest.js) sends Chromium's fake camera from a remote to three displays; both need a local Playwright installation. Real iPad Safari and other host/OS combinations are not certified by those tests. [`tools/depthtest.js`](tools/depthtest.js) checks the depth cut of the camera layer the same way. [`tools/perftest.js`](tools/perftest.js) plays the performance pads in an iPad 12.9" emulation. [`tools/linktest.js`](tools/linktest.js) (part of `make test`) lets a Link peer at 133 BPM drive the stopped test host, [`tools/livetest.js`](tools/livetest.js) does the same for live mode with audio on stdin.

The [demos](https://github.com/goarstne/clap-visualizer/releases/tag/v1.1.0) use the real plugin in the test host, an original synthesized track, touch automation and public-domain images. They demonstrate the browser workflow rather than a screen recording of REAPER. See [demo recording instructions](docs/DEMO.md).

## License

Project code is [MIT licensed](LICENSE). Bundled CLAP headers and Butterchurn libraries retain their accompanying licenses. The plugin is built with [Ableton Link](https://github.com/Ableton/link) (`third_party/link`, GPL-2.0-or-later, with asio under the Boost Software License), so the compiled `clapvisualizer.clap` as a whole is distributed under the GPL-2.0-or-later; the project's own source stays MIT. The camera effects (`web/camfx.js`) are our own code, following the published methods of [glitch-chain](https://github.com/mariobilly/glitch-chain) and [data-mosh](https://github.com/niccolofanton/data-mosh) (both MIT) for block-matching datamosh. Demo artwork attribution and public-domain information are listed in [media credits](demo/CREDITS.md).

## Credits and acknowledgements

This project stands on a lot of open work. Thank you to everyone below.

### Bundled or built with

| Project | What it does here | License |
|---|---|---|
| [**Butterchurn**](https://github.com/jberg/butterchurn) and [**butterchurn-presets**](https://github.com/jberg/butterchurn-presets) (incl. the extra pack) | WebGL MilkDrop engine and the 250+ presets of the decks | MIT |
| [**MilkDrop**](https://www.geisswerks.com/milkdrop/) by Ryan Geiss | The preset format and look everything above grew from; many presets are by Geiss, Flexi, Martin, Rovastar, Unchained, Zylot and others | n/a |
| [**Clubber**](https://github.com/wizgrav/clubber) | Idea of band vectors `[energy, envelope, trigger, pitch]` behind the shader analysis (own implementation in `web/viz.js`) | n/a |
| [**CLAP**](https://github.com/free-audio/clap) | The plugin API; headers are vendored in `third_party/clap` | MIT |
| [**Ableton Link**](https://github.com/Ableton/link) | Tempo and beat sync with DJ apps; vendored in `third_party/link` | GPL-2.0-or-later |
| [**bareimage/ISF**](https://github.com/bareimage/ISF) | The 18 bundled ISF shaders (only files that carry their own MIT notice; originals by @dot2dot, some based on twigl.app shaders by @YoheiNishitsuji, see each file header) | MIT per file |
| [**ISF**](https://isf.video) by Vidvox | The shader format that `web/viz.js` loads | open spec |
| [**Depth Anything V2**](https://github.com/DepthAnything/Depth-Anything-V2) (via [onnx-community](https://huggingface.co/onnx-community/depth-anything-v2-small)) | Background cut of the camera picture | Apache-2.0 |
| [**onnxruntime-web**](https://github.com/microsoft/onnxruntime) | Runs the depth model in the browser | MIT |
| [**LRCLIB**](https://lrclib.net) and [lyrics.ovh](https://lyrics.ovh) | Synced and plain lyrics for the song mode | public APIs |
| [**Playwright**](https://github.com/microsoft/playwright) | Touch, camera and depth browser tests | Apache-2.0 |

### Tools it works with

[REAPER](https://www.reaper.fm/), [djay Pro](https://www.algoriddim.com/djay-pro-mac) (OSC), [OBS Studio](https://obsproject.com/), [BlackHole](https://github.com/ExistentialAudio/BlackHole) (loopback audio on macOS), [PipeWire](https://pipewire.org/) (live mode on Linux) and [Cloudflare quick tunnels](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) (internet link).

### Studied for technique

These projects shaped how the camera effects and the fractal flight were designed. Code is our own (`web/camfx.js`, `web/flight.js`); where a method is followed, the project is named in the licence section above.

| Project | What we took from it |
|---|---|
| [**glitch-chain**](https://github.com/mariobilly/glitch-chain) (MIT) | Stacked live-webcam datamosh, RGB split and glitch chain |
| [**data-mosh**](https://github.com/niccolofanton/data-mosh) (MIT) | Block matching: resample the last picture along motion vectors, add quantised residual |
| [**Js-CameraExperiment**](https://github.com/kevingrillet/Js-CameraExperiment) | WebGL webcam glitch: line shifts, channel split, block corruption |
| [**KinoDatamosh**](https://github.com/keijiro/KinoDatamosh) | Motion-vector and block accumulation logic for datamosh |
| [**CRTFilter.js**](https://github.com/Ichiaka/CRTFilter), [**crt-fx**](https://github.com/stefanlegg/crt-fx), [a CRT/VHS GLSL gist](https://gist.github.com/abrinsmead/be7d2d2209d0dd3097000af369867927) and [**vhs-crt**](https://github.com/nnmgrp/vhs-crt) | Tracking band, tape grain, colour bleed and dropouts of the VHS look |
| [**DepthFlow**](https://github.com/BrokenSource/DepthFlow) (AGPL-3.0) | The idea of a 3D camera over a depth map; our parallax is a short ray march in the layer shader, no code used |
| [**Parsec**](https://github.com/zoomacroom-games/Parsec) (GPL-3.0) | Reference for distance-estimated 3D fractals and keyframed flight; no code used |
| **Fractr** (MIT) | Reference for browser fractal rendering; it has no auto-flight, so the distance-feedback autopilot is ours |

Demo artwork comes from Wikimedia Commons (public domain), see [media credits](demo/CREDITS.md). The demo music was synthesised for this project.
