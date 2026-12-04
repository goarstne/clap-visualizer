<div align="center">

# CLAP Visualizer

**Your DAW makes the music. Your browser makes the show. Your iPad takes control.**

[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg)](LICENSE)
![Format: CLAP](https://img.shields.io/badge/Plugin-CLAP-a855f7)
![Platform: Linux ARM64](https://img.shields.io/badge/Linux-ARM64-22c55e)

An audio-reactive VJ playground for REAPER: a lightweight native CLAP effect streams audio and transport to a browser, with a touch controller on your tablet. Built on Linux ARM64 with Omarchy, C++, WebGL2 and Butterchurn.

[**Watch the demo ↗**](https://github.com/goarstne/clap-visualizer/releases/download/v1.1.0/clap-visualizer-demo.mp4) · [**Graffiti tags demo ↗**](https://github.com/goarstne/clap-visualizer/releases/download/v1.1.0/clap-visualizer-tags-demo.mp4) · [**Download & releases**](https://github.com/goarstne/clap-visualizer/releases) · [**Control protocol**](docs/CONTROL.md)

![iPad controller mockup using the real web interface](docs/ipad-control.png)

</div>

## What you can do

- **Mix two visual decks:** A/B crossfader, timed transitions, automatic switching and beat/bar quantization driven by host transport.
- **Explore MilkDrop and shaders:** bundled Butterchurn presets plus nine visual types: spectrum, oscilloscope, circle, tunnel, plasma, stars, grid and the raymarched 3D fractals Mandelbulb and Mandelbox, all modulated by Clubber-style 4D vectors (`[energy, envelope, trigger, pitch]`). Search presets, filter groups and save favorites.
- **Perform with touch:** four assignable XY pads, spring return, effect faders and 16 momentary effects, including blackout, invert, kaleidoscope, RGB split, freeze and strobe.
- **Let it run by itself:** the **🤖 Auto** switch hands the show to the display, tuned for hip-hop. It thinks in bars and phrases: a new look every 8 bars (speed, colour, one strong effect such as kaleidoscope, mirror or trails, a zoom that bounces on the beat), a new preset every 16 bars from your pool, short fills (shockwave, glitch, stutter …) at the end of every four bars, bigger moments and image shots when the drums hit harder than usual, now and then one of your images for 8 bars and a new graffiti look. Breaks stay calm. Strobe, blackout, freeze, stems and the camera stay with you, 🔒 Locked keeps the preset, and switching Auto off brings back your settings. With Link or the REAPER transport it hits the downbeat; without, it counts at 90 BPM.
- **Pages for the iPad:** three icons in the header open full-screen pages with big targets: **📷 Camera** (start, flip, show, depth cut, mosh/VHS/glitch, looks, hold-to-mosh, I-FRAME), **🚀 Fractal** (flight, pace, new start, Mandelbulb/Mandelbox/Menger) and **🎧 DJ** (title, artist, tempo and song part from djay Pro, what Neural Mix lets through, Auto, lyrics, a button that brings the OBS title up). The small controls on the main page stay as they are.
- **Play it like an instrument:** the **🎛 Perform** switch turns the controller into 98 pads (12 × 9 on a landscape tablet), coloured by function: presets from your favourites, the built-in shader visuals, effects that last as long as you hold them, kaleidoscope shapes, images with their blend modes and shots, camera and all graffiti tag looks. Hold **LOCK** and tap an effect to keep it on, press longer for a tooltip. Nothing switches by itself in this mode. Eight hard effects live only here: glitch, stutter, tunnel, neon edges, pixel, vortex, thermal and shockwave.
- **Paint with images:** five image layers with drag, pinch, rotation, opacity, six blend modes, tiling, hue, wobble and bass pulse. Trigger zoom, spin and flash shots; draw light with up to three fingers.
- **Bring a camera in:** **📷 Cam** on the controller puts the live camera of that phone or tablet into an image slot, where it takes blend modes, tiling, hue and all effects like any picture. A webcam on the display computer works too. On the 📷 page of the controller (big faders, six one-tap looks, a huge hold-to-mosh pad) three faders per camera slot make it dirty: **Cam datamosh** (macroblocks smear along the movement and do not come back), **Cam VHS** (tape wobble, tracking band, smeared colour, grain, dropouts, head-switching noise) and **Cam glitch** (shifted rows and blocks, split colours). The kick pushes the mosh and the glitch, the bass splits the colours. In Perform, **CAM MOSH** moshes while held and **I-FRAME** brings the live picture back at once; a new Auto look does that too.
- **Tag the wall & spray lyrics:** a switch turns the controller into a 16:9 canvas. Draw graffiti tags with your finger (or stream strokes directly onto the visuals with **🚿 Live**), choose from three spray-can caps (**Skinny**, **Fat** with aerosol mist and splatter, **Chisel** for 38° calligraffiti), or spray single-stroke handstyle lyrics from a multi-line **📋 Queue** (manual or beat-synced every 2/4/8 bars, with underline, crown, halo or quote flairs). A finished tag is mixed into the visuals and runs through mirror, kaleidoscope, colour and trails. Sixteen buttons replay, burst and wipe the tags, restyle them (pulse, drip, neon, glitch, rainbow), move them in time with the host (zoom, rotation, drift, wave, trail) or melt them into the picture (light, negative, melt).
- **Fly into the fractals:** **🚀 Flight** gives Mandelbulb, Mandelbox and the self-similar Menger sponge an autopilot: the camera dives endlessly into the structure, slows in front of walls (it can never fly through one), is pushed by the kick and rolls with the lead. Pace, **↻ New start** and the choice of fractal are on the 🚀 page of the controller; the first two fade out and start again about once a minute, Menger never ends. With Auto and a song the part sets the pace.
- **Shape the response:** Kick, Bass, Lead and Hats selectors with live level meters, beat trigger indicators and detected pitch note badges. Driven by Clubber-style musical frequency and transient analysis (not AI stem separation).
- **Recall a look:** eight scene slots, beat-linked effects and visual state saved with the REAPER project. Favorites and pad assignments stay in the browser.
- **Keep audio intact:** stereo float/double passthrough; visualization and networking run outside the audio callback.
- **Bring your friends in:** scan a QR code in the plugin window to join from a phone, or start a Cloudflare tunnel with one click and share the link as a ready-made picture. Guests can watch, hear the master bus and play along.
- **Run locally:** plugin-served display and controller over HTTP/WebSocket, with bundled browser libraries and no cloud account.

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
