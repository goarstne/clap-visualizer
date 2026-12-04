# Changelog

## Unreleased (PR #2)

### Pictures
- **Pictures page (🖼) in the remote:** gallery of `pictures/`, five slots with on/off and four faders, eight layouts (full screen, duo, triptych, quad, cascade, pile, tunnel, burst), eight looks (clean, pulse, kaleido, dream, depth 3D, ghost, glitch, neon).
- **Picture auto:** its own director on the bar clock. Every 1 to 16 bars a composition of 1 to 5 pictures from a shuffled deck, a fitting layout, a look, optional depth parallax and a zoom, spin or flash. Runs without the 🤖 Auto mode, which then leaves the pictures alone. `picAuto` in the state, message `{"type":"pic",...}`, see `docs/CONTROL.md`.
- **Settings on the ⚙ Auto page:** allowed layouts and looks, looks, flourish, parallax, shuffle, reset, all pictures allowed. ★ in the gallery picks the pictures that take part.
- Remote pages no longer cut cards off (`grid-auto-rows: max-content`).

### Depth parallax and ISF shaders
- **Depth parallax** for pictures and the live camera (`par`, `parMode` per image slot): a 3D camera move over the depth map, own implementation.
- **ISF shaders:** loader in `web/viz.js` (multi-pass, persistent buffers, audio inputs), `make isf`, 18 bundled shaders that carry their own MIT notice.

### Performance
- **Adaptive render scale** (0.2 to 1 of the window, last value in `localStorage.vjScale`); `?scale=…` pins it, `?stats=1` shows fps, scale and canvas size.
- Live depth for the camera runs at most three times a second on a cheaper canvas.
- The two heaviest ISF shaders (YONANZOOM, FractalMountain-resourceheavy) are never picked by Random or Auto.

### Tests
- `tools/webtest.js`: render scale, picture director, ISF.
