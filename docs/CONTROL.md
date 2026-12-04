# Browser control protocol

Extends [PROTOCOL.md](PROTOCOL.md). Send compact JSON with `type` first. The iPad layout targets 1180×820 CSS pixels in landscape and 820×1180 in portrait.

## Persistent state

Send full state; last writer wins. Unknown fields survive normalization; missing fields use defaults. Legacy `preset`, `gain`, `brightness` map to `deckA`, `fx.gain`, `fx.bright`.

```json
{"type":"state","v":2,"deckA":"<preset>","deckB":"<preset>","xfade":0,"blend":2,"quant":"bar","autoBars":8,"random":true,"locked":false,"fx":{},"sync":{},"scenes":[null,null,null,null,null,null,null,null],"pool":"all","favs":[],"img":[],"stems":{"drums":true,"bass":true,"melody":true,"hats":true},"tag":{"pulse":false,"drip":false,"neon":false,"glitch":false,"rainbow":false,"zoom":false,"spin":false,"drift":false,"wave":false,"trail":false,"add":false,"diff":false,"melt":false}}
```

`auto` (boolean) hands effects, presets, images and graffiti looks to the display's hip-hop director (`autoPlan`/`autoLook` in `web/engine.js`); each display keeps the settings from before and restores them when it is switched off, so run it with one display. `link` (boolean, absent = off) lets an Ableton Link session drive the transport while the host is stopped; the plugin clears it when it loads a saved project. `xfade` ranges from 0 (A) to 1 (B). `blend` is transition time in seconds (0..10). `autoBars` is 0 (off) or 4/8/16/32; automatic changes load the less visible deck and swap. `locked` prevents auto changes. `pool` is `all`, `milk`, `viz` or `favs`; an empty pool falls back to all. `favs` holds up to 200 names. Eight scenes contain null or `{deckA,deckB,xfade,fx,sync,img}`; images are optional, stems are excluded.

| Effect key | Range | Default |
|---|---|---|
| `speed` | 0..3 | 1 |
| `zoom`, `rot`, `warp`, `dx`, `dy` | -1..1 | 0 |
| `gain` | 0.2..3 | 1 |
| `bass`, `mid`, `treb` | 0..3 | 1 |
| `hue` | 0..360 | 0 |
| `sat`, `bright`, `contrast` | 0..2 | 1 |
| `kaleido` | integer 0..12 | 0 |
| `mirror` | integer 0..3 | 0 |
| `trails` | 0..0.97 | 0 |
| `rgb` | 0..1 | 0 |

Zoom multiplies frame zoom by `1 + 0.25*zoom`; rotation adds `0.5*rot`; warp multiplies by `1 + warp`; displacement adds `0.05*value`. Mirror modes: off, horizontal, vertical, both. Kaleidoscope 0/1 disables. Speed zero nearly freezes.

`sync` maps effect keys to beat periods as strings (`1/2`, `1`, `2`, `4`, `8`); absent disables. The deviation from default is multiplied by an envelope decaying linearly from 1 to 0 over the host-beat period. Stopped transport uses values directly.

## Live controls

```json
{"type":"ctl","k":"fx.zoom","v":0.42}
{"type":"ctl","k":"img.2.shot","v":1,"r":"spin"}
{"type":"ctl","k":"img.2.shot","v":0}
```

Keys: `fx.<key>`, `xfade`, `img.<i>.<key>` (i = 0..4). Send at most once per key per animation frame. On release, persist values and send full state. Spring pads first send neutral. Displays smooth controls over about 60 ms; other remotes reflect them. `img.<i>.on` uses 1/0 for visibility while held.

Shots: `zoom` (default, 0.35 s, starts 90% larger), `spin` (0.6 s, grows from zero with two rotations), `flash` (0.5 s, white flash and three opacity pulses). A tap completes the routine; holding keeps the image visible afterward, release fades it out. Saved transforms remain unchanged.

`tp.<n>` (n = 0..2) uses `[x,y]` in -1..1, y upward, while held and 0 on release: fading light and distortion at the finger location.

Momentary keys use 1 on press, 0 on release:

| Key | Effect |
|---|---|
| `m.flash` | White flash, 150 ms decay, at most three per second |
| `m.black`, `m.invert`, `m.freeze` | Blackout, invert colors, near-zero time scale |
| `m.kick` | Artificial bass impulse on press |
| `m.mirror`, `m.kaleido` | Both-axis mirror, six-segment kaleidoscope |
| `m.strobe` | Half-beat flash, at most three per second |
| `m.zoom`, `m.spin` | Maximum zoom or rotation |
| `m.rgb`, `m.trails` | RGB split 1, trails 0.9 |
| `m.hue`, `m.mono` | Hue cycle once per second, saturation zero |
| `m.shake`, `m.turbo` | Random displacement each frame, time scale 3 |
| `m.glitch` | Rows and blocks of the picture jump sideways, RGB split at least 0.5; new pattern every half beat |
| `m.stutter` | The last frame is repeated, a new one passes on every sixteenth |
| `m.tunnel` | Each frame is mixed with the shrunken last frame (uses the trails buffers) |
| `m.edges` | Only outlines remain, in the local colour on black |
| `m.pixel` | Mosaic: 12 rows of blocks on the beat, getting finer (up to 56) until the next one |
| `m.vortex` | Twist around the centre, 1 to 4.2 radians, breathing |
| `m.thermal` | Brightness mapped to a heat palette |
| `m.shock` | One ring per beat runs from the centre outwards and bends the picture |

Displays clear momentary states on disconnect. The remote releases on pointer cancellation, blur and visibility changes.

## Pages of the remote

`remote.html` has three more views next to Canvas and Perform, one at a time: `📷` (`#pg-cam`), `🚀` (`#pg-fractal`) and `🎧` (`#pg-dj`). They only show and set what the small controls already do: the camera page edits `mosh`, `vhs`, `glitch` and `depth` of the image slot that shows the camera (`camSlot()`), starts and stops the device camera and sends the moment `m.cmosh` (held on the big pad or kept on) and `trig iframe`; the fractal page sets `flight`, `flightSpeed`, `quant`, sends `trig respawn` and `trig show` for the three fractals; the DJ page shows the last `djay` message of `tools/djay-bridge.js`, sets `auto`, `lyrics`, `lyricTags`, `lyricOffset` and sends `{"type":"overlay","show":true|false}` to `overlay.html` (title up for 10 s, or away). A `lyrics` message from the bridge also fills the spray queue of the graffiti wall.

## Camera mosh

The three faders above work on the camera picture of every camera slot (the largest value counts) and need WebGL2 float targets for the mosh (without them VHS and glitch still work). The moment `m.cmosh` (pad **CAM MOSH**) moshes while held, whatever the fader says: no refresh, bigger vectors. The trigger `{"type":"trig","k":"iframe","q":"off"}` (pad **I-FRAME**, pending key `iframe`) brings the live frame back everywhere at once; a new Auto look sends it too. One run per camera frame (`requestVideoFrameCallback`), so a 30 fps camera under a 60 fps page does not show a frame twice.

## Fractal flight

`flight` (boolean, default off) switches the autopilot of `web/flight.js` on for the raymarched fractals; `flightSpeed` is 0.25, 0.5, 1, 1.5, 2 or 3. With Auto and a song (prepared or live from djay) the song part scales the pace: calm in breaks, faster in the chorus. The trigger `{"type":"trig","k":"respawn","q":"bar"}` starts a new flight (quantized like the others; pending key `respawn`). The camera dives to a point on the surface at a speed proportional to the distance from it, so it never touches a wall; the kick pushes it forward and widens the picture, the pitch of the lead rolls it. Mandelbulb and Mandelbox fade out and start again when float32 runs out (about once a minute at speed 1); Menger is self-similar and scales the scene by 3 about a corner, so it never ends. The shader reads `uFlight` (x extra iterations, y on, z fade), `uCamPos`, `uCamFwd`, `uCamUp`. The distance estimators in `flight.js` copy the GLSL ones and must stay in step.

## Quantized triggers and feedback

```json
{"type":"trig","k":"load","deck":"B","preset":"<name>","q":"off"}
{"type":"trig","k":"scene","i":3,"q":"bar"}
{"type":"trig","k":"img","i":2,"on":true,"q":"bar"}
```

Actions: `swap` crossfades; `load` loads the named deck without changing mix; `scene` restores slot i; `next`/`prev`/`random` load a pool preset on the less visible deck and swap; `show` does the same with a specified preset; `title` animates `text`; `img` sets visibility to `on` or toggles if absent.

`q`: `off` immediate, `beat` next beat, `bar` next bar, `4bar` next bar divisible by four. Stopped transport or zero BPM executes immediately. One pending action per key; newer replaces older. Images use separate keys `img<i>`. Each display executes independently and sends state afterward. The remote saves scenes itself.

```json
{"type":"thumb","preset":"<name>","data":"data:image/jpeg;base64,..."}
{"type":"pending","k":"swap","beats":2.5}
{"type":"bands","drums":0.42,"bass":0.61,"melody":0.18,"hats":0.25,"kickHit":1,"hatsHit":0,"bassNote":"C2","leadNote":"A4"}
```

Thumbnails: 96×54 JPEG, quality about 0.5, under 6 KiB, once per preset/session after three seconds visible; cached by the remote. Optional pending feedback: about 5 Hz; zero means complete. Bands: about 10 Hz even for disabled sources, 0..1, fast attack and about 0.3 s decay. Feedback includes transient hits (`kickHit`, `hatsHit`: 1 if a hit occurred since the previous message) for UI LED flash feedback and detected musical pitches (`bassNote`, `leadNote`).

Audio bands use frequency/transient filtering: drums (Kick) = transients below 180 Hz; bass = sustained content below 180 Hz; melody (Lead) = sustained content between 180 Hz and 5 kHz; hats = transients between 180 Hz and 5 kHz plus everything above 5 kHz. A selection without `hats` switches the hats with `drums`, and the drums level then covers both. All enabled bypasses exactly; all disabled is silence. Missing/invalid selection defaults to all. Selection affects both engines and image pulse; sensitivity applies afterward.

## Page versions

```json
{"type":"build","sig":-1234567}
```

A page left open across an update keeps running old code and would overwrite the state with what it knows. Each page hashes the served page and script files at load and announces the hash when it connects. A page that receives a different hash fetches the files again and reloads itself once if the server no longer serves what it loaded.

## Graffiti tags

The remote's canvas switch replaces the dashboard with a 16:9 wall. Strokes are drawn with the finger; the finish button sends the tag and clears the wall for the next one.

```json
{"type":"tag","strokes":[{"c":"#ffe600","w":0.018,"cap":"fat","p":[200,700,300,250,400,700]}]}
{"type":"tag","live":1,"strokes":[{"c":"#3dff6e","w":0.018,"cap":"chisel","p":[120,500,220,480]}]}
{"type":"trig","k":"tag","fx":"burst","q":"bar"}
{"type":"tags","n":2}
```

`tag` is transient and not stored. `c` is `#rrggbb`, `w` the line width relative to the picture height (0.003..0.08), `cap` the optional spray nozzle style (`skinny`, `fat`, `chisel`), `p` a flat list of x,y pairs in 0..1000 with the origin at the top left. When `live` (an id) is present, the display updates that tag in-place while the finger draws (or removes it when `strokes` is empty). `VJTags.textToStrokes(text, opts)` converts lyric lines into single-stroke street-handstyle tags with optional flairs (`underline`, `crown`, `halo`, `quotes`, `none`). The remote keeps a tag under 4000 points and thins it out to stay below 60 kB; displays clamp everything and keep the six newest tags. Displays answer every change with `tags` (number on the wall).

Sixteen buttons sit above the wall in two rows. `write` replays the strokes over 1.4 s, `burst` scatters the points and reassembles them (0.9 s) and `wipe` fades all tags out (0.6 s) — these are quantized triggers with pending keys `tag<fx>`. Everything else is a boolean in `state.tag`; scenes do not include them.

| Mode | Effect |
|---|---|
| `pulse` | Scale on the host beat, bass level when stopped |
| `drip` | Paint runs grow over 3.5 s |
| `neon` | Glow with white core instead of black outline |
| `glitch` | Jumping cyan/magenta copies |
| `rainbow` | Cycling colours |
| `zoom` | Breathes in and out, one cycle per four beats |
| `spin` | Rotates around the tag's centre, one turn per eight beats, alternating direction per tag |
| `drift` | Wanders across the picture |
| `wave` | Bends the strokes |
| `trail` | The layer fades instead of clearing, so moving tags leave a tail |
| `add`, `diff`, `melt` | How the tag blends with the picture: add light, difference, or bend and tint the picture underneath. The remote keeps at most one enabled; `melt` wins over `diff` over `add` |

Movement runs on host beats while the transport plays and at 120 BPM otherwise.

## Images, layout and rendering

`make pictures` copies JPG/JPEG/PNG/WebP from `PICTURES` (default `Pictues/`) and generates sorted `index.json`. Layer i uses `src`, or the i-th filename if empty. The `src` `@cam` shows the live camera instead of a file: the stream of a remote that sends its camera, otherwise a webcam on the display's computer.

The camera is negotiated with `cam` messages (WebRTC, see [`web/cam.js`](../web/cam.js)); the video does not pass through the plugin:

```json
{"type":"cam","on":true}
{"type":"cam","want":"<display id>","aspect":1.78}
{"type":"cam","to":"<display id>","sdp":{"type":"offer","sdp":"..."}}
{"type":"cam","from":"<display id>","sdp":{"type":"answer","sdp":"..."}}
```

A remote announces its camera with `on` (false when it stops; displays then drop the stream). A display with a camera slot and no stream sends `want` every 3 s; the camera answers each display with an offer and gets one answer back. ICE candidates travel inside the descriptions. `aspect` (width / height of the running picture) lets remotes draw the camera box in the right shape.

| Image field | Range | Default | Meaning |
|---|---|---|---|
| `src`, `on` | Filename, boolean | empty, false | Source and visibility (about 0.1 s fade) |
| `x`, `y` | -1.5..1.5 | 0 | Center; ±1 screen edge, y upward |
| `s` | 0.05..4 | 0.6 | Scale; 1 fits image |
| `r`, `o` | ±31.4 radians, 0..1 | 0, 1 | Clockwise rotation, opacity |
| `m` | 0..5 | 0 | Normal, Add, Screen, Multiply, Difference, Luma key |
| `pulse`, `spin` | 0..1, -2..2 | 0, 0 | Bass scale, rotation (1 = half turn/second) |
| `tile`, `hue`, `wob` | 1..6, 0..360, 0..1 | 1, 0, 0 | n×n tiles, hue, distortion |
| `depth` | 0..1 | 0 | Camera slots only: depth cut, far parts turn transparent (0 = off) |
| `mosh` | 0..1 | 0 | Camera slots only: datamosh (`web/camfx.js`). Block matching on a 1/8 luma copy, 16 px macroblocks; the last output is smeared along each block's vector. Higher = longer lasting (less refresh and bleed) and bigger vectors |
| `vhs` | 0..1 | 0 | Camera slots only: tape look: wobble, tracking band, chroma smeared to the right, grain, dropouts, head-switching noise |
| `glitch` | 0..1 | 0 | Camera slots only: shifted rows and blocks, split colours; the kick makes it stronger, the bass splits the colours |
| `top` | Boolean | false | Render above effects |

Landscape has four independently scrolling columns: decks/browser; performance/shots; image stage; scenes/effects. Portrait uses two columns and page scrolling. Four effect XY pads store assignments/spring mode in `vstvis_pads`; two image pads affect the selected image. Stage assumes 16:9; other ratios match relative positions, not exact pixels.

`ws.js` handles connectivity, `controls.js` touch widgets, `engine.js` decks/transitions/scenes, `viz.js` shaders/analysis, `tags.js` the graffiti layer, `postfx.js` WebGL2 compositing. `index.html` is the display; `remote.html` the controller. `postfx-test.html` provides pixel checks; `tools/webtest.js` checks analysis and state.

```js
const levels = ShaderViz.analyze(wave, dt, sampleRate);
const viz = ShaderViz.create(); // null without WebGL2
viz.resize(w, h); viz.render(name, levels, fx, dt);
viz.canvas; viz.destroy();
const fx = PostFX.create(canvas); // null without WebGL2
fx.resize(width, height); fx.render(srcA, srcB, params);
fx.setImage(i, image); // null clears layer
fx.setDepth(map, size); // camera depth map from depth.js: size×size bytes, 255 = nearest
fx.destroy();
const tags = VJTags.create();
const strokes = VJTags.textToStrokes('DROP THE BASS', { c: '#ffe600', w: 0.018, cap: 'fat', flair: 'underline', slot: 0 });
tags.add(strokes, now, { live: 1, writeMs: 1000 }); tags.trigger('burst', now);
if (tags.render(now, state.tag, pulse, clock)) params.tag = tags.canvas; // 1280×720, transparent; clock in beats
params.tagBlend = 0; // 1 add, 2 difference, 3 melt
```

`ShaderViz.names` contains ten `◆ ` presets: Spectrum, Oscilloscope, Circle, Tunnel, Plasma, Stars, Grid and the raymarched 3D fractals Mandelbulb, Mandelbox and Menger. German names from older projects are mapped on load. A 1024-sample FFT provides a 512×2 texture (log spectrum 30 Hz..16 kHz, waveform) alongside Clubber-style 4D modulation vectors `uKick`, `uBassBand`, `uLead`, `uHats` (`vec4 [energy, envelope, trigger, pitch]`, each the mean over the FFT bins of 25..120 Hz, 65..390 Hz, 370..1050 Hz and 830 Hz..16 kHz, energy scaled by an auto gain so it does not depend on volume) for musical transient punches (`.z`, spectral flux above its own recent mean) and harmonic pitch tracking (`.w`). Camera controls use zoom/rotation/warp/displacement. dt is already speed-scaled.

PostFX params: `mix`, effect/color values, `invert`/`flash`/`black` (0..1), five `layers`, three touch points `{x,y,a}`, `time` seconds. Pipeline: touch distortion → mirror/kaleidoscope → A/B mix → normal images → graffiti tags (`tag`, a canvas with alpha, uploaded each frame while shown) → RGB split → color → trails → top images → touch light → flash → blackout. Defaults reproduce A; srcB may be null.

Butterchurn hooks wrap `presetEquationRunner.runFrameEquations` and modify `mdVSFrame`; reinstall after every load. `render({audioLevels, elapsedTime})` uses seconds; freeze with a tiny nonzero value because zero means unspecified. Color/inversion run through PostFX. Render hidden decks immediately before mixing.

## Depth parallax

Every image slot has `par` (0 to 1, strength) and `parMode` (0 orbit, 1 sway, 2 nod, 3 beat swing), both settable as `img.<slot>.par` / `img.<slot>.parMode` controls. With `par` above 0 the layer shader moves a virtual camera over the picture's depth map: the near plane stays, the background slides, the strength grows with the kick. Camera slots use the live depth map of `depth.js`; a still picture gets its depth once from the same model (`VJDepth.once`), packed into the alpha channel of its texture. Without the model (`make depth`) the picture only shifts as a whole.

## ISF shaders

`web/isf/*.fs` ([ISF](https://isf.video) generators) are listed in `web/isf/index.json` by `tools/isfindex.py` (`make isf`) and join `ShaderViz.names` as `◆ ISF · <file>`, so presets, pools, favourites and the controller treat them like the built-in shaders. `viz.js` turns the file into GLSL ES 3.00 (inputs become uniforms with their `DEFAULT`, `texture2D` and `gl_FragColor` are mapped, names that clash with ES 3 built-ins are renamed), runs all passes (render targets, persistent ones too; the last pass is the picture) and feeds `TIME` with the shared speed plus a jump on the kick. Image inputs are not supported. A file that does not compile draws black and logs the reason.

## Render scale

The display renders at window size × device pixel ratio (at most 2). `engine.js` `adapt()` keeps the median of the last 20 frame times: above 21 ms (under 48 fps) all canvases step down to 0.8× (0.6× above 36 ms, floor 0.2 of the window); after a quiet 8 s it probes one step up, and a probe that fails within 6 s doubles that wait (up to 60 s). The page stretches the canvases, so only sharpness changes. The last value is kept in `localStorage.vjScale`. `?scale=0.5` pins the scale and switches the adaptation off; `?stats=1` shows fps, scale and canvas size in the corner. The live depth map for the camera runs at most three times a second.

## Pictures page and picture auto

The 🖼 page of `remote.html` (`#pg-pics`) has the gallery, the five slots with a few faders for the selected one, eight layouts, eight looks and the switch of the picture auto. The ⚙ page (`#pg-autocfg`) holds the rest of its settings.

`{"type":"pic","op":"layout","id":"solo|duo|triptych|quad|cascade|pile|tunnel|burst"}` puts the first slots on the stage (the grids use 1, 2, 3 and 4 slots, the others all five; slots after that go off, camera slots stay as they are). `op:"look"` with `id` `clean|pulse|kaleido|dream|depth|ghost|glitch|neon` sets blend, opacity, tiling, mirror, spin, pulse, hue, wobble and parallax of the slots that are on. `op:"next"` makes one new composition, `op:"clear"` switches all pictures off. The display applies them and sends the new state. Geometry changes glide because the layer values are smoothed.

`picAuto` in the state: `on`, `bars` (1, 2, 4, 8, 16), `count` (1 to 5), `layouts` and `moods` (the allowed layout and look ids, empty = all), `pool` (file names that may appear, empty = all pictures), `looks`, `flourish`, `parallax`, `shuffle` (all default true). It runs on the bar clock of the host (90 BPM without a transport) and composes on the first bar after it is switched on and every `bars` bars. Shuffle deals a deck, so each picture appears once before any repeats; without it the list runs in order. While it is on, the 🤖 Auto mode does not touch the pictures.

