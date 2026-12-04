/**
 * Glitch, VHS and datamosh for the camera picture, before it goes into an image layer.
 * Own WebGL2 context; the result is a canvas that PostFX takes like any picture.
 *
 *   VJCamFX.create() -> { process(video, params, audio) -> canvas | null, refresh(), destroy() }
 *   params: { mosh, vhs, glitch (0..1), hold (bool) }   audio: { kick, bass, time }
 *
 * Datamosh the way a codec fails: the picture is split into macroblocks, block matching on a small
 * luma copy finds where each block moved (SAD over 3x3 pixels), and the last *output* is smeared
 * along those vectors instead of showing the new frame. A block is only brought back to the live
 * picture now and then (refresh) or slowly (bleed); refresh() is an I-frame, the whole picture at once.
 * The technique follows the public descriptions of glitch-chain (MIT) and data-mosh (MIT); the code is our own.
 */
(function (root) {
  'use strict';

  const MAX_W = 960, SCALE = 8, BLOCK = 16;

  const HEAD = '#version 300 es\nprecision highp float;\nin vec2 vUv;\nout vec4 outColor;\n';
  const VERT = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const HASH = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n';

  // Luma at 1/8 size: four taps of the bilinear sample make a box average.
  const DOWN = HEAD + `uniform sampler2D uSrc; uniform vec2 uTexel;
void main() {
  vec3 c = texture(uSrc, vUv + uTexel * vec2(-2.0, -2.0)).rgb + texture(uSrc, vUv + uTexel * vec2(2.0, -2.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2(-2.0, 2.0)).rgb + texture(uSrc, vUv + uTexel * vec2(2.0, 2.0)).rgb;
  outColor = vec4(dot(c * 0.25, vec3(0.299, 0.587, 0.114)), 0.0, 0.0, 1.0);
}`;

  // Block matching: where was the content of this pixel in the last frame? Offset in uv units.
  const FLOW = HEAD + `uniform sampler2D uCur, uPrev; uniform vec2 uSmall; uniform int uRange;
void main() {
  vec2 px = 1.0 / uSmall; float best = 1e9; vec2 vec = vec2(0.0);
  for (int dy = -7; dy <= 7; dy++) for (int dx = -7; dx <= 7; dx++) {
    if (abs(dx) > uRange || abs(dy) > uRange) continue;
    vec2 d = vec2(dx, dy) * px; float sad = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(i, j) * px;
      sad += abs(texture(uCur, vUv + o).r - texture(uPrev, vUv + o + d).r);
    }
    // A small penalty for long vectors keeps flat areas from shimmering.
    sad += length(vec2(dx, dy)) * 0.01;
    if (sad < best) { best = sad; vec = d; }
  }
  outColor = vec4(vec, best, 1.0);
}`;

  // The last output, shifted along the block's vector; some blocks (refresh) or a trickle (bleed) come back live.
  const MOSH = HEAD + HASH + `uniform sampler2D uSrc, uPrevMosh, uFlow; uniform vec2 uRes;
uniform float uBlock, uStrength, uRefresh, uBleed, uFirst, uSeed;
void main() {
  vec2 block = floor(vUv * uRes / uBlock), centre = (block + 0.5) * uBlock / uRes;
  vec2 d = texture(uFlow, centre).xy * uStrength;
  vec3 old = texture(uPrevMosh, vUv + d).rgb, fresh = texture(uSrc, vUv).rgb;
  float k = max(max(hash(block + uSeed) < uRefresh ? 1.0 : 0.0, uBleed), uFirst);
  outColor = vec4(mix(old, fresh, k), 1.0);
}`;

  // Picture, then glitch (shifted rows and blocks, split colours), then tape: wobble, tracking band,
  // chroma smeared to the right, grain, dropouts, head switching noise at the bottom.
  const FINAL = HEAD + HASH + `uniform sampler2D uSrc, uMosh; uniform vec2 uRes;
uniform float uMix, uVhs, uGlitch, uRgb, uTime, uSeed;
vec3 base(vec2 uv) { return mix(texture(uSrc, uv).rgb, texture(uMosh, uv).rgb, uMix); }
void main() {
  vec2 uv = vUv; float tick = floor(uTime * 12.0);
  if (uGlitch > 0.0) {
    float band = floor(uv.y * 28.0), h = hash(vec2(band, tick + uSeed));
    if (h < uGlitch * 0.3) uv.x += (hash(vec2(band, tick + 9.0)) - 0.5) * 0.3 * uGlitch;
    vec2 cell = floor(uv * vec2(8.0, 5.0)); float b = hash(cell + tick * 1.7);
    if (b < uGlitch * 0.12) uv += (vec2(hash(cell + 3.0), hash(cell + 5.0)) - 0.5) * 0.12 * uGlitch;
  }
  if (uVhs > 0.0) {
    float line = floor(uv.y * uRes.y * 0.5);
    float wob = sin(uv.y * 40.0 + uTime * 1.5) * 0.0015 + sin(uv.y * 9.0 - uTime * 0.7) * 0.002;
    float jit = (hash(vec2(line, floor(uTime * 30.0))) - 0.5) * 0.003;
    float pos = fract(uTime * 0.07), band = smoothstep(0.07, 0.0, abs(uv.y - pos));
    uv.x += (wob + jit + band * (0.035 + 0.03 * hash(vec2(line, tick)))) * uVhs;
    // The bottom rows tear sideways, as the heads switch.
    uv.x += smoothstep(0.05, 0.0, uv.y) * (hash(vec2(line, tick)) - 0.5) * 0.08 * uVhs;
  }
  vec3 col = vec3(base(uv + vec2(uRgb * 0.012, 0.0)).r, base(uv).g, base(uv - vec2(uRgb * 0.012, 0.0)).b);
  if (uVhs > 0.0) {
    vec3 s = (base(uv - vec2(0.002, 0.0)) + base(uv - vec2(0.006, 0.0)) + base(uv - vec2(0.011, 0.0)) + base(uv - vec2(0.017, 0.0))) * 0.25;
    float ly = dot(col, vec3(0.299, 0.587, 0.114)), sl = dot(s, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(ly) + (s - sl), 0.75 * uVhs);
    col = mix(col, vec3(ly), 0.2 * uVhs);
    col += (hash(uv * uRes + uTime) - 0.5) * 0.13 * uVhs;
    float dl = hash(vec2(floor(uv.y * uRes.y / 3.0), floor(uTime * 20.0)));
    float x0 = hash(vec2(dl, 7.0));
    col = mix(col, vec3(1.0), (dl > 1.0 - 0.01 * uVhs ? 0.9 : 0.0) * step(x0, uv.x) * step(uv.x, x0 + 0.18));
    col += smoothstep(0.06, 0.0, uv.y) * hash(vec2(floor(uv.x * 90.0), floor(uTime * 60.0))) * 0.45 * uVhs;
  }
  outColor = vec4(col, 1.0);
}`;

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  function create() {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    // Block matching needs float targets; without them only the tape and glitch looks work.
    const floats = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program = frag => {
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    const progs = { down: program(DOWN), flow: program(FLOW), mosh: program(MOSH), final: program(FINAL) };
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);

    const texture = (w, h, internal, format, type, filter) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const target = (t, w, h) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { f, t, w, h }; };
    const srcTex = texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);

    let W = 0, H = 0, small = [], mosh = [], flow = null, cur = 0, first = true, iframe = false;
    let frames = 0, seen = -1, watching = null, moshOn = false;

    function size(w, h) {
      for (const r of [...small, ...mosh, flow]) if (r) { gl.deleteFramebuffer(r.f); gl.deleteTexture(r.t); }
      W = canvas.width = w; H = canvas.height = h;
      const sw = Math.max(8, Math.round(w / SCALE)), sh = Math.max(8, Math.round(h / SCALE));
      small = [0, 1].map(() => target(texture(sw, sh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), sw, sh));
      mosh = [0, 1].map(() => target(texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), w, h));
      flow = floats ? target(texture(sw, sh, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR), sw, sh) : null;
      first = true;
    }

    function pass(prog, out, uniforms, inputs) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
      gl.viewport(0, 0, out ? out.w : W, out ? out.h : H);
      gl.useProgram(prog.p);
      inputs.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
      for (const [name, value] of Object.entries(uniforms)) {
        const loc = prog.u[name]; if (loc === undefined) continue;
        if (Array.isArray(value)) gl['uniform' + value.length + 'f'](loc, ...value);
        else if (name === 'uRange') gl.uniform1i(loc, value);
        else gl.uniform1f(loc, value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const samplers = (prog, names) => { gl.useProgram(prog.p); names.forEach((n, i) => gl.uniform1i(prog.u[n], i)); };
    samplers(progs.down, ['uSrc']); samplers(progs.flow, ['uCur', 'uPrev']); samplers(progs.mosh, ['uSrc', 'uPrevMosh', 'uFlow']); samplers(progs.final, ['uSrc', 'uMosh']);

    function process(video, params, audio = {}) {
      if (!video || !video.videoWidth || gl.isContextLost()) return null;
      // One run per camera frame: a 30 fps camera under a 60 fps page would otherwise show the same frame twice and stall the flow.
      if (video.requestVideoFrameCallback && watching !== video) {
        watching = video;
        const tick = () => { frames++; video.requestVideoFrameCallback(tick); };
        video.requestVideoFrameCallback(tick);
      }
      const fresh = !video.requestVideoFrameCallback || frames !== seen;
      const w = Math.min(MAX_W, video.videoWidth) & ~1, h = Math.round(w * video.videoHeight / video.videoWidth) & ~1;
      if (w !== W || h !== H) size(w, h);
      if (!fresh) return canvas;
      seen = frames;

      const m = clamp(params.mosh || 0, 0, 1), hold = !!params.hold, kick = clamp(audio.kick || 0, 0, 1), bass = clamp(audio.bass || 0, 0, 1);
      const useMosh = floats && (m > 0 || hold);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

      const time = audio.time || 0, seed = Math.floor(time * 30) * 0.618;
      if (useMosh) {
        if (!moshOn) first = true; // switched on just now: start from the live picture
        const next = cur ^ 1, fullFirst = first || iframe;
        pass(progs.down, small[cur], { uTexel: [1 / video.videoWidth, 1 / video.videoHeight] }, [srcTex]);
        pass(progs.flow, flow, { uSmall: [small[0].w, small[0].h], uRange: 5 }, [small[cur].t, small[first ? cur : next].t]);
        // Held: no refresh, bigger vectors, the kick pushes harder. Otherwise the slider decides how long it lasts.
        pass(progs.mosh, mosh[cur], {
          uRes: [W, H], uBlock: BLOCK, uStrength: (0.8 + 1.4 * m) * (hold ? 1.5 : 1) * (1 + 1.5 * kick),
          uRefresh: hold ? 0 : (1 - m) * 0.03 + 0.002, uBleed: hold ? 0 : 0.012 * (1 - m), uFirst: fullFirst ? 1 : 0, uSeed: seed
        }, [srcTex, mosh[next].t, flow.t]);
        first = false; iframe = false;
        pass(progs.final, null, { uRes: [W, H], uMix: hold ? 1 : clamp(m * 2, 0, 1), uVhs: params.vhs || 0, uGlitch: (params.glitch || 0) * (0.4 + 0.6 * kick),
          uRgb: clamp(0.1 * (params.vhs || 0) + 0.8 * (params.glitch || 0) * bass, 0, 1), uTime: time, uSeed: seed }, [srcTex, mosh[cur].t]);
        cur = next;
      } else {
        pass(progs.final, null, { uRes: [W, H], uMix: 0, uVhs: params.vhs || 0, uGlitch: (params.glitch || 0) * (0.4 + 0.6 * kick),
          uRgb: clamp(0.1 * (params.vhs || 0) + 0.8 * (params.glitch || 0) * bass, 0, 1), uTime: time, uSeed: seed }, [srcTex, srcTex]);
      }
      moshOn = useMosh;
      return canvas;
    }

    canvas.addEventListener('webglcontextlost', event => event.preventDefault());
    return {
      canvas, process, floats,
      refresh() { iframe = true; },
      destroy() { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    };
  }

  root.VJCamFX = { create };
})(typeof window !== 'undefined' ? window : globalThis);
