// Athan overlay: injected into the active tab (or loaded by athan.html) when a prayer time arrives.
// A smart-display style screen: the page blurs into an ambient sky for the prayer, a paper clock card
// peels from its corner and turns over (WebGL page curl with lighting and cast shadows) to reveal
// the "It's time for ... prayer" card, then the background starts the athan.
(() => {
  if (window.__athanAnime) return;

  const THEME_OF = { Fajr: 'fajr', Sunrise: 'fajr', Dhuhr: 'dhuhr', Asr: 'asr', Maghrib: 'maghrib', Isha: 'isha' };

  // sky = full-screen gradient, horizon = glow at the bottom, accent = card reflection / highlights,
  // glow = light behind the card, bokeh = rgb of out-of-focus lights.
  const THEMES = {
    fajr: {
      sky: 'linear-gradient(180deg, #08112e 0%, #13245a 30%, #34457d 47%, #b8906e 68%, #f1cf92 81%, #fff6e8 100%)',
      horizon: 'rgba(255, 214, 150, .55)', accent: '#d7b06a', glow: 'rgba(255, 226, 176, .55)', bokeh: '255, 228, 186',
      stars: .55, rays: .16, sunrays: 0, chrome: '#fff'
    },
    dhuhr: {
      sky: 'linear-gradient(180deg, #2d86de 0%, #5fa9ec 30%, #a6d0f5 58%, #dcecfb 80%, #f4f9ff 100%)',
      horizon: 'rgba(255, 255, 255, .6)', accent: '#7fb8ec', glow: 'rgba(255, 246, 214, .6)', bokeh: '255, 248, 220',
      stars: 0, rays: .22, sunrays: .5, chrome: '#fff'
    },
    asr: {
      sky: 'linear-gradient(180deg, #e7922f 0%, #f2ad5b 26%, #f6c79f 50%, #ee9a6a 74%, #c9532b 100%)',
      horizon: 'rgba(255, 196, 140, .5)', accent: '#e9a35a', glow: 'rgba(255, 220, 170, .55)', bokeh: '255, 222, 170',
      stars: 0, rays: .18, sunrays: .25, chrome: '#fff'
    },
    maghrib: {
      sky: 'linear-gradient(180deg, #1c0d33 0%, #3d1446 26%, #7a1b3a 50%, #b2334a 70%, #e3828f 88%, #f6b3a6 100%)',
      horizon: 'rgba(255, 150, 140, .5)', accent: '#c9566c', glow: 'rgba(255, 190, 180, .45)', bokeh: '255, 180, 170',
      stars: .25, rays: .12, sunrays: 0, chrome: '#fff'
    },
    isha: {
      sky: 'linear-gradient(180deg, #1a1650 0%, #110f38 30%, #0a0a22 60%, #040409 100%)',
      horizon: 'rgba(90, 100, 200, .25)', accent: '#7b84d6', glow: 'rgba(170, 180, 255, .35)', bokeh: '190, 200, 255',
      stars: 1, rays: .08, sunrays: 0, chrome: '#fff'
    }
  };

  const QUOTES = {
    Fajr: ['Prayer is better than sleep.', 'From the Fajr athan'],
    Dhuhr: ['Indeed, prayer has been decreed upon the believers a decree of specified times.', 'Qur’an 4:103'],
    Asr: ['Maintain with care the prayers and the middle prayer, and stand before Allah, devoutly obedient.', 'Qur’an 2:238'],
    Maghrib: ['So exalted is Allah when you reach the evening and when you reach the morning.', 'Qur’an 30:17'],
    Isha: ['And seek help through patience and prayer.', 'Qur’an 2:45']
  };

  // The words of the athan, cued to the recordings (Adhan4.m4a, and AdhanFajr.m4a for Fajr).
  const TAKBIR = ['اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ', 'Allah is the Greatest, Allah is the Greatest'];
  const SHAHADA = ['أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ', 'I bear witness that there is no god but Allah'];
  const RASUL = ['أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ', 'I bear witness that Muhammad is the Messenger of Allah'];
  const SALAH = ['حَيَّ عَلَى الصَّلَاةِ', 'Come to prayer'];
  const FALAH = ['حَيَّ عَلَى الْفَلَاحِ', 'Come to success'];
  const TATHWIB = ['الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ', 'Prayer is better than sleep'];
  const LAILAHA = ['لَا إِلَٰهَ إِلَّا اللَّهُ', 'There is no god but Allah'];
  // Seconds from the start of each recording at which each phrase begins (a beat early, so the words are up as it is sung).
  const ATHAN_LINES = [
    [0.2, TAKBIR], [5.6, TAKBIR], [20.6, SHAHADA], [35.6, SHAHADA], [52.0, RASUL], [68.0, RASUL],
    [82.1, SALAH], [95.2, SALAH], [107.0, FALAH], [118.6, FALAH], [131.8, TATHWIB], [144.6, TATHWIB],
    [161.4, TAKBIR], [175.3, LAILAHA]
  ];
  const ATHAN_LINES_FAJR = [
    [3.3, TAKBIR], [8.9, TAKBIR], [26.9, SHAHADA], [42.7, SHAHADA], [62.1, RASUL], [72.8, RASUL],
    [96.6, SALAH], [106.8, SALAH], [132.3, FALAH], [143.8, FALAH], [167.9, TATHWIB], [183.7, TATHWIB],
    [204.6, TAKBIR], [209.8, LAILAHA]
  ];
  const DUA = [
    ['اللَّهُمَّ رَبَّ هَٰذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ', 'O Allah, Lord of this perfect call and of the prayer about to be established,'],
    ['آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ', 'grant Muhammad the intercession and the favour,'],
    ['وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ', 'and raise him to the praised station You have promised him.']
  ];
  const DUA_LINE_MS = 5500;

  const SERIF ='"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
  const SANS = '"Segoe UI Variable Display", "Segoe UI", "SF Pro Display", -apple-system, system-ui, Roboto, sans-serif';
  const ARABIC_FONT = '"Amiri", "Scheherazade New", "Noto Naskh Arabic", "Traditional Arabic", "Geeza Pro", serif';

  // ---------------------------------------------------------------- helpers

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const f = (n) => n.toFixed(2);
  const easeInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function send(msg) {
    try { chrome.runtime.sendMessage(msg)?.catch?.(() => {}); } catch { /* extension reloaded */ }
  }

  function pageColor() {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return 'rgb(255, 255, 255)';
  }

  // "05:45" + "AM" in the prayer location's time zone (falls back to the browser's zone).
  function clockParts(date, timeZone) {
    const make = (tz) => new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone: tz });
    let fmt;
    try { fmt = make(timeZone); } catch { fmt = make(undefined); }
    const parts = fmt.formatToParts(date);
    const period = parts.find((p) => p.type === 'dayPeriod')?.value || '';
    const main = parts.filter((p) => p.type === 'hour' || p.type === 'minute' || p.type === 'literal')
      .map((p) => p.value).join('').replace(/[^\d:.]+$/, '').trim();
    return { main, period: period.toUpperCase() };
  }

  function dateLabel(date, timeZone) {
    const opts = { weekday: 'long', day: 'numeric', month: 'long' };
    try { return new Intl.DateTimeFormat(undefined, { ...opts, timeZone }).format(date); } catch { return new Intl.DateTimeFormat(undefined, opts).format(date); }
  }

  // Soft paper grain, shared by the DOM card and the canvas-drawn cover page.
  function paintPaper(ctx, w, h, accent) {
    const g = ctx.createLinearGradient(0, 0, w * .45, h);
    g.addColorStop(0, '#fdfbf7');
    g.addColorStop(1, '#f1ece3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 0, 0, h * .45);
    sky.addColorStop(0, accent + '22');
    sky.addColorStop(1, accent + '00');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const n = Math.round((w * h) / 14);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = Math.random() < .5 ? `rgba(90,70,40,${rnd(.02, .05)})` : `rgba(255,255,255,${rnd(.05, .12)})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, rnd(.5, 1.4), rnd(.5, 1.4));
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // The page that turns away: a live clock card ("Next prayer").
  function drawCover(canvas, W, H, dpr, info, accent) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.save();
    roundRect(ctx, 0, 0, W, H, info.radius);
    ctx.clip();
    paintPaper(ctx, W, H, accent);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const cx = W / 2;
    ctx.fillStyle = '#9a8f80';
    ctx.font = `600 ${f(W * .022)}px ${SANS}`;
    ctx.letterSpacing = `${f(W * .008)}px`;
    ctx.fillText(`NEXT PRAYER  ·  ${info.prayer.toUpperCase()}`, cx, H * .2);

    ctx.letterSpacing = '0px';
    ctx.fillStyle = '#1f2230';
    ctx.font = `200 ${f(W * .2)}px ${SANS}`;
    const mainW = ctx.measureText(info.clock.main).width;
    ctx.fillText(info.clock.main, cx - (info.clock.period ? W * .04 : 0), H * .55);
    if (info.clock.period) {
      ctx.textAlign = 'left';
      ctx.font = `300 ${f(W * .045)}px ${SANS}`;
      ctx.fillStyle = '#6b6459';
      ctx.fillText(info.clock.period, cx - W * .04 + mainW / 2 + W * .015, H * .55);
      ctx.textAlign = 'center';
    }

    ctx.fillStyle = '#8a8072';
    ctx.font = `400 ${f(W * .03)}px ${SANS}`;
    ctx.fillText(info.date, cx, H * .66);

    // Countdown bar, full: the moment has arrived.
    const bw = W * .42, by = H * .8;
    ctx.fillStyle = 'rgba(31,34,48,.1)';
    roundRect(ctx, cx - bw / 2, by, bw, 3, 1.5);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(ctx, cx - bw / 2, by, bw, 3, 1.5);
    ctx.fill();
    ctx.fillStyle = '#8a8072';
    ctx.font = `italic 400 ${f(W * .026)}px ${SERIF}`;
    ctx.fillText('now', cx, by + W * .05);
  }

  // ---------------------------------------------------------------- WebGL page curl

  const VS = `
    attribute vec2 aUV;
    uniform vec2 uSize, uOrigin, uCanvas, uCenter, uN, uShadowDir;
    uniform float uF, uD, uR, uMode;
    uniform vec3 uOff;
    varying vec2 vUV;
    varying vec3 vNrm;
    varying float vS, vZ;
    const float PI = 3.14159265;
    void main() {
      vec2 p = aUV * uSize;
      float s = dot(p, uN) - uD;
      vec3 pos = vec3(p, 0.0);
      vec3 nrm = vec3(0.0, 0.0, 1.0);
      if (uMode < 1.5 && s > 0.0) {
        vec2 base = p - s * uN;
        if (s < PI * uR) {
          float a = s / uR;
          pos = vec3(base + uN * (uR * sin(a)), uR * (1.0 - cos(a)));
          nrm = vec3(-uN * sin(a), cos(a));
        } else {
          pos = vec3(base - uN * (s - PI * uR), 2.0 * uR);
          nrm = vec3(0.0, 0.0, -1.0);
        }
      }
      if (uMode < 1.5) pos += uOff;
      vZ = pos.z;
      if (uMode > 0.5 && uMode < 1.5) { pos.xy += uShadowDir * pos.z; pos.z = 0.0; }
      vec2 world = uOrigin + pos.xy;
      vec2 sp = uCenter + (world - uCenter) * (uF / (uF - pos.z));
      gl_Position = vec4(sp.x / uCanvas.x * 2.0 - 1.0, 1.0 - sp.y / uCanvas.y * 2.0, -pos.z / 4000.0, 1.0);
      vUV = aUV; vNrm = nrm; vS = s;
    }`;

  // Uniforms shared with the vertex shader must use the same (high) precision or linking fails.
  const FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uTex;
    uniform vec2 uSize;
    uniform float uCorner, uAlpha, uR, uMode;
    uniform vec3 uBack, uLight;
    varying vec2 vUV;
    varying vec3 vNrm;
    varying float vS, vZ;
    float roundBox(vec2 p, vec2 b, float r) {
      vec2 q = abs(p - b * 0.5) - (b * 0.5 - r);
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }
    void main() {
      float mask = clamp(0.5 - roundBox(vUV * uSize, uSize, uCorner), 0.0, 1.0);
      if (mask <= 0.0) discard;
      if (uMode > 1.5) {
        // Contact shadow the curl throws onto the card being revealed.
        float a = vS > 0.0 ? 0.42 * smoothstep(0.0, 0.5 * uR, vS) * exp(-max(vS - 0.7 * uR, 0.0) / (1.1 * uR)) : 0.0;
        a *= uAlpha * mask;
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        return;
      }
      if (uMode > 0.5) {
        // Cast shadow of the lifted page, softer the higher it is.
        float a = 0.3 * smoothstep(0.0, 2.0 * uR, vZ) * uAlpha * mask;
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        return;
      }
      vec3 N = normalize(vNrm);
      bool front = N.z >= 0.0;
      vec3 n = front ? N : -N;
      float diff = max(dot(n, uLight), 0.0);
      float shade = 1.0 + 0.55 * (diff - uLight.z);
      vec3 H = normalize(uLight + vec3(0.0, 0.0, 1.0));
      float spec = vS > 0.0 ? pow(max(dot(n, H), 0.0), 48.0) * 0.22 : 0.0;
      vec4 tex = texture2D(uTex, vUV);
      vec3 base = front ? tex.rgb : mix(uBack, tex.rgb, 0.06);
      if (!front) shade *= 0.97;
      // Thin bright rim where the paper rolls over.
      float rim = vS > 0.0 ? smoothstep(0.35, 0.0, abs(N.z)) * 0.06 : 0.0;
      vec3 col = base * shade + spec + rim;
      float a = uAlpha * mask;
      gl_FragColor = vec4(col * a, a);
    }`;

  function createTurner(canvas, cover, geo) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true, depth: true });
    if (!gl) return null;
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
      console.warn('[Salah / Namaz: Prayer Reminder] shader', gl.getShaderInfoLog(s));
      return null;
    };
    const vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[Salah / Namaz: Prayer Reminder] link', gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);

    const NX = 56, NY = 64;
    const uv = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) uv.push(i / NX, j / NY);
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const meshBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const aUV = gl.getAttribLocation(prog, 'aUV');
    gl.enableVertexAttribArray(aUV);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cover);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

    const U = {};
    for (const n of ['uSize', 'uOrigin', 'uCanvas', 'uCenter', 'uN', 'uShadowDir', 'uF', 'uD', 'uR', 'uMode', 'uOff',
      'uTex', 'uCorner', 'uAlpha', 'uBack', 'uLight']) U[n] = gl.getUniformLocation(prog, n);
    const minmax = gl.getExtension('EXT_blend_minmax');
    const light = [-.35, -.55, .76];
    const ll = Math.hypot(...light);

    gl.uniform2f(U.uSize, geo.W, geo.H);
    gl.uniform2f(U.uOrigin, geo.ox, geo.oy);
    gl.uniform2f(U.uCanvas, geo.cw, geo.ch);
    gl.uniform2f(U.uCenter, geo.ox + geo.W / 2, geo.oy + geo.H / 2);
    gl.uniform2f(U.uShadowDir, .32, .5);
    gl.uniform1f(U.uF, 1800);
    gl.uniform1f(U.uCorner, geo.radius);
    gl.uniform3f(U.uBack, .94, .92, .88);
    gl.uniform3f(U.uLight, light[0] / ll, light[1] / ll, light[2] / ll);
    gl.uniform1i(U.uTex, 0);

    const drawMesh = () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    };

    return {
      render({ n, d, R, off = [0, 0, 0], alpha = 1 }) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clearDepth(1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(U.uN, n[0], n[1]);
        gl.uniform1f(U.uD, d);
        gl.uniform1f(U.uR, R);
        gl.uniform3f(U.uOff, off[0], off[1], off[2]);
        gl.uniform1f(U.uAlpha, alpha);
        gl.enable(gl.BLEND);

        // Shadows first, merged with MAX so overlapping layers don't double-darken.
        gl.disable(gl.DEPTH_TEST);
        if (minmax) { gl.blendEquation(minmax.MAX_EXT); gl.blendFunc(gl.ONE, gl.ONE); } else { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
        gl.uniform1f(U.uMode, 2);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.uniform1f(U.uMode, 1);
        drawMesh();

        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.uniform1f(U.uMode, 0);
        drawMesh();
      },
      // Detach before releasing: some browsers paint a lost context's canvas solid white.
      dispose() {
        canvas.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }

  // ---------------------------------------------------------------- styles

  const CSS = `
  :host { all: initial; }
  .ac-root { position: fixed; inset: 0; z-index: 2147483647; overflow: hidden; color: #fff;
    font-family: ${SANS}; -webkit-font-smoothing: antialiased; user-select: none; }
  .ac-root *, .ac-root *::before, .ac-root *::after { box-sizing: border-box; }
  .ac-backdrop { position: absolute; inset: 0; opacity: 0; backdrop-filter: blur(18px) saturate(1.1);
    background: color-mix(in srgb, var(--page) 35%, transparent); }
  .ac-sky { position: absolute; inset: 0; opacity: 0; background: var(--sky); }
  .ac-horizon { position: absolute; left: -10%; right: -10%; bottom: -30vh; height: 70vh; border-radius: 50%;
    background: radial-gradient(closest-side, var(--horizon), transparent); filter: blur(20px); }
  .ac-sunrays { position: absolute; right: -30vmax; top: -30vmax; width: 90vmax; height: 90vmax; opacity: var(--sunrays);
    background: repeating-conic-gradient(from 0deg, rgba(255, 226, 150, .55) 0 3deg, transparent 3deg 13deg);
    -webkit-mask: radial-gradient(closest-side, #000 0, rgba(0,0,0,.6) 35%, transparent 75%);
            mask: radial-gradient(closest-side, #000 0, rgba(0,0,0,.6) 35%, transparent 75%);
    filter: blur(6px); animation: ac-spin 160s linear infinite; }
  @keyframes ac-spin { to { transform: rotate(360deg) } }
  .ac-ray { position: absolute; top: -25vh; height: 150vh; border-radius: 50%; opacity: var(--rays); mix-blend-mode: screen;
    background: linear-gradient(to bottom, rgba(255,255,255,.9), rgba(255,255,255,.25) 45%, transparent 75%);
    filter: blur(28px); transform-origin: 50% 0; animation: ac-ray var(--d) ease-in-out infinite alternate; }
  @keyframes ac-ray { from { transform: rotate(var(--a)) translateX(-3vw) } to { transform: rotate(var(--a)) translateX(3vw) } }
  .ac-star { position: absolute; border-radius: 50%; background: #e6ebff; opacity: var(--stars);
    box-shadow: 0 0 6px rgba(220,228,255,.9); animation: ac-twinkle var(--d) ease-in-out infinite alternate; }
  @keyframes ac-twinkle { from { opacity: calc(var(--stars) * .2) } to { opacity: var(--stars) } }
  .ac-bokeh { position: absolute; border-radius: 50%; mix-blend-mode: screen;
    background: radial-gradient(closest-side, rgba(var(--bokeh), .9), rgba(var(--bokeh), .25) 60%, rgba(var(--bokeh), 0));
    animation: ac-drift var(--d) ease-in-out infinite alternate; }
  @keyframes ac-drift { from { transform: translate3d(0, 0, 0) } to { transform: translate3d(var(--dx), var(--dy), 0) } }
  .ac-glow { position: absolute; left: 50%; top: 50%; width: 120vmin; height: 90vmin; transform: translate(-50%, -50%);
    border-radius: 50%; background: radial-gradient(closest-side, var(--glow), transparent); opacity: .9; }
  .ac-calling .ac-glow { animation: ac-breathe 4s ease-in-out infinite; }
  @keyframes ac-breathe { 0%, 100% { opacity: .75; transform: translate(-50%, -50%) scale(.97) } 50% { opacity: 1; transform: translate(-50%, -50%) scale(1.04) } }

  .ac-top { position: absolute; left: 0; right: 0; top: 0; display: flex; justify-content: space-between; align-items: center;
    padding: 44px 56px; font-size: 28px; letter-spacing: .02em; color: var(--chrome); opacity: 0;
    text-shadow: 0 1px 8px rgba(0,0,0,.25); }
  .ac-top .ac-loc { display: flex; gap: 16px; align-items: center; font-weight: 500; }
  .ac-top .ac-date { opacity: .9; text-align: right; }
  .ac-top .ac-date small { display: block; opacity: .8; font-size: 24px; }

  .ac-stage { position: absolute; inset: 0; display: grid; place-items: center; perspective: 1600px; }
  .ac-enter { width: var(--cw); height: var(--ch); opacity: 0; transform-style: preserve-3d; }
  .ac-stack { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; will-change: transform;
    animation: ac-float 4.4s ease-in-out infinite alternate; }
  /* The gentle float runs on the compositor (the "translate" property composes with the JS tilt transform). */
  @keyframes ac-float { from { translate: 0 -4px } to { translate: 0 4px } }
  @media (prefers-reduced-motion: reduce) { .ac-stack { animation: none } }
  .ac-card { position: absolute; inset: 0; border-radius: var(--radius); overflow: hidden; color: #1f2230;
    background: linear-gradient(160deg, #fdfbf7, #f1ece3);
    box-shadow: 0 1px 0 rgba(255,255,255,.9) inset, 0 0 0 1px rgba(0,0,0,.04),
      0 2px 4px rgba(0,0,0,.08), 0 24px 48px -16px rgba(0,0,0,.35), 0 60px 120px -40px rgba(0,0,0,.45),
      0 40px 120px -20px var(--glow); }
  .ac-card::before { content: ""; position: absolute; inset: 0;
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 14%, transparent), transparent 45%); }
  .ac-paper { position: absolute; inset: 0; width: 100%; height: 100%; }
  .ac-content { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; text-align: center;
    padding: calc(var(--cw) * .075) calc(var(--cw) * .08) calc(var(--cw) * .06); }
  .ac-kicker { font: 600 calc(var(--cw) * .022) / 1 ${SANS}; letter-spacing: .32em; text-transform: uppercase; color: #9a8f80; }
  .ac-headline { margin: calc(var(--cw) * .022) 0 0; font: 600 calc(var(--cw) * .072) / 1.05 ${SERIF};
    letter-spacing: .07em; color: #1b1e2b; }
  .ac-ar { font: 400 calc(var(--cw) * .04) / 1.3 ${ARABIC_FONT}; color: color-mix(in srgb, var(--accent) 75%, #6b5530); margin-top: 2px; }
  .ac-time { margin-top: calc(var(--cw) * .012); font: 200 calc(var(--cw) * .15) / 1 ${SANS}; letter-spacing: -.01em;
    font-variant-numeric: tabular-nums; color: #1f2230; }
  .ac-time small { font: 300 calc(var(--cw) * .036) / 1 ${SANS}; letter-spacing: .08em; color: #6b6459; margin-left: .35em; }
  .ac-pulse { margin-top: calc(var(--cw) * .03); display: flex; align-items: center; gap: 10px; height: 18px;
    font: 500 calc(var(--cw) * .02) / 1 ${SANS}; letter-spacing: .2em; text-transform: uppercase; color: #9a8f80; opacity: 0;
    transition: opacity .8s ease; }
  .ac-calling .ac-pulse { opacity: 1; }
  .ac-dot { position: relative; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
  .ac-dot::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; border: 1.5px solid var(--accent); opacity: 0; }
  .ac-playing .ac-dot::after { animation: ac-ping 2s cubic-bezier(.2,.6,.3,1) infinite; }
  @keyframes ac-ping { 0% { transform: scale(.5); opacity: .9 } 100% { transform: scale(2.2); opacity: 0 } }
  .ac-eq { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; }
  .ac-eq i { width: 2px; height: 30%; border-radius: 1px; background: var(--accent); }
  .ac-playing .ac-eq i { animation: ac-eq .9s ease-in-out infinite alternate; }
  .ac-playing .ac-eq i:nth-child(2) { animation-delay: .25s } .ac-playing .ac-eq i:nth-child(3) { animation-delay: .5s }
  .ac-playing .ac-eq i:nth-child(4) { animation-delay: .75s }
  @keyframes ac-eq { from { height: 20% } to { height: 100% } }
  .ac-foot { margin-top: auto; width: 100%; display: grid; justify-items: center; }
  .ac-foot > * { grid-area: 1 / 1; align-self: end; }
  .ac-quote { margin: 0; max-width: 34em; font: italic 400 calc(var(--cw) * .028) / 1.5 ${SERIF}; color: #5b5550; }
  .ac-quote cite, .ac-w-label { display: block; margin-top: 6px; font: 600 calc(var(--cw) * .017) / 1 ${SANS}; font-style: normal;
    letter-spacing: .22em; text-transform: uppercase; color: #a39885; }
  .ac-words { max-width: 36em; opacity: 0; }
  .ac-w-ar { font: 400 calc(var(--cw) * .046) / 1.5 ${ARABIC_FONT}; color: #2a2733; }
  .ac-dua .ac-w-ar { font-size: calc(var(--cw) * .036); }
  .ac-w-en { font: italic 400 calc(var(--cw) * .026) / 1.45 ${SERIF}; color: #5b5550; }
  .ac-sheen { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: soft-light;
    background: linear-gradient(105deg, transparent 35%, rgba(255,255,255,.9) 50%, transparent 65%); transform: translateX(-120%); }
  .ac-gl { position: absolute; pointer-events: none; }
  .ac-cover { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: var(--radius);
    transform-origin: 0 50%; backface-visibility: hidden; }

  .ac-row { position: absolute; left: 50%; bottom: 44px; transform: translateX(-50%); display: flex; gap: 12px; opacity: 0;
    padding: 12px; border-radius: 36px; background: rgba(10, 16, 36, .22); border: 1px solid rgba(255,255,255,.18);
    backdrop-filter: blur(14px); }
  .ac-chip { padding: 16px 28px; border-radius: 26px; text-align: center; min-width: 156px; color: rgba(255,255,255,.82); }
  .ac-chip b { display: block; font-size: 22px; letter-spacing: .16em; text-transform: uppercase; font-weight: 600; }
  .ac-chip span { font-size: 28px; font-variant-numeric: tabular-nums; font-weight: 300; }
  .ac-chip.on { background: rgba(255,255,255,.92); color: #1f2230; box-shadow: 0 6px 20px rgba(0,0,0,.18); }
  .ac-controls { position: absolute; right: 36px; bottom: 44px; display: flex; gap: 16px; }
  .ac-btn { font: 600 26px/1 ${SANS}; color: #fff; cursor: pointer; padding: 22px 32px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,.35); background: rgba(10,16,36,.28); backdrop-filter: blur(10px);
    transition: background .2s, transform .2s; }
  .ac-btn:hover { background: rgba(10,16,36,.45); transform: translateY(-1px); }
  .ac-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .ac-btn.ac-primary { background: rgba(255,255,255,.94); color: #1b1f3b; border-color: transparent; }
  .ac-btn.ac-primary:hover { background: #fff; }
  .ac-badge { margin-left: 20px; font-size: 22px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
    padding: 8px 16px; border-radius: 999px; background: rgba(0,0,0,.25); border: 1px solid rgba(255,255,255,.3); }
  @media (max-width: 1880px) { .ac-row { display: none } }
  `;

  // ---------------------------------------------------------------- overlay instance

  let current = null;

  class Overlay {
    constructor(payload) {
      this.p = payload;
      this.dead = false;
      this.standalone = location.protocol === 'chrome-extension:';
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.tilt = { x: 0, y: 0, tx: 0, ty: 0 };
      this.build();
    }

    build() {
      const theme = (this.theme = THEMES[THEME_OF[this.p.prayer] || 'isha']);
      this.host = document.createElement('athan-anime-overlay');
      const shadow = this.host.attachShadow({ mode: 'open' });
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        shadow.adoptedStyleSheets = [sheet];
      } catch {
        const style = document.createElement('style');
        style.textContent = CSS;
        shadow.append(style);
      }

      // Card size: a 4:3 display card that fits any window.
      const W = Math.round(Math.min(600, innerWidth * .86, (innerHeight * .64) / .74));
      const H = Math.round(W * .74);
      const radius = Math.round(W * .045);
      this.geo = { W, H, radius };

      const root = document.createElement('div');
      root.className = 'ac-root';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-label', `It's time for ${this.p.title || this.p.prayer} prayer`);
      for (const [k, v] of Object.entries(theme)) root.style.setProperty(`--${k}`, String(v));
      root.style.setProperty('--page', pageColor());
      root.style.setProperty('--cw', `${W}px`);
      root.style.setProperty('--ch', `${H}px`);
      root.style.setProperty('--radius', `${radius}px`);

      const stars = [];
      if (theme.stars) {
        const clusters = Array.from({ length: 4 }, () => [rnd(5, 95), rnd(4, 55)]);
        for (let i = 0; i < 170; i++) {
          const [cx, cy] = i < 110 ? clusters[i % clusters.length] : [rnd(0, 100), rnd(0, 70)];
          const spread = i < 110 ? 9 : 0;
          const size = rnd(.8, 2.4);
          stars.push(`<i class="ac-star" style="left:${f(cx + rnd(-spread, spread) * 1.4)}%;top:${f(cy + rnd(-spread, spread))}%;width:${f(size)}px;height:${f(size)}px;--d:${f(rnd(1.5, 4.5))}s"></i>`);
        }
      }
      const rays = Array.from({ length: 5 }, (_, i) =>
        `<i class="ac-ray" style="left:${f(8 + i * 19 + rnd(-4, 4))}%;width:${f(rnd(9, 18))}vw;--a:${f(rnd(-24, -8))}deg;--d:${f(rnd(10, 18))}s"></i>`).join('');
      const bokeh = Array.from({ length: 16 }, () => {
        const s = rnd(30, 140);
        return `<i class="ac-bokeh" style="left:${f(rnd(-5, 100))}%;top:${f(rnd(-5, 100))}%;width:${f(s)}px;height:${f(s)}px;` +
          `opacity:${f(rnd(.08, .3))};filter:blur(${f(rnd(2, 10))}px);--d:${f(rnd(12, 26))}s;--dx:${f(rnd(-60, 60))}px;--dy:${f(rnd(-40, 40))}px"></i>`;
      }).join('');

      const now = new Date();
      const prayerTime = clockParts(new Date(this.p.iso || now), this.p.timezone);
      const [quote, cite] = this.p.quote || QUOTES[this.p.prayer] || QUOTES.Isha;

      root.innerHTML = `
        <div class="ac-backdrop"></div>
        <div class="ac-sky">
          <div class="ac-horizon"></div>
          <div class="ac-sunrays"></div>
          ${stars.join('')}${rays}${bokeh}
          <div class="ac-glow"></div>
        </div>
        <div class="ac-top">
          <div class="ac-loc"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg><span class="ac-loc-text"></span></div>
          <div class="ac-date"><span class="ac-date-text"></span><small class="ac-hijri"></small></div>
        </div>
        <div class="ac-stage">
          <div class="ac-enter">
            <div class="ac-stack">
              <div class="ac-card">
                <canvas class="ac-paper"></canvas>
                <div class="ac-content">
                  <div class="ac-kicker">It’s time for</div>
                  <h1 class="ac-headline"></h1>
                  <div class="ac-ar" lang="ar"></div>
                  <div class="ac-time"></div>
                  <div class="ac-pulse"><span class="ac-dot"></span><span class="ac-eq"><i></i><i></i><i></i><i></i></span><span class="ac-status">Athan</span></div>
                  <div class="ac-foot">
                    <blockquote class="ac-quote"><span class="ac-quote-text"></span><cite></cite></blockquote>
                    <div class="ac-words" aria-live="polite"><div class="ac-w-ar" lang="ar"></div><div class="ac-w-en"></div><span class="ac-w-label"></span></div>
                  </div>
                </div>
                <div class="ac-sheen"></div>
              </div>
            </div>
          </div>
        </div>
        <div class="ac-row"></div>
        <div class="ac-controls">
          <button class="ac-btn" data-act="hide" title="Hide; the athan keeps playing">Hide</button>
          <button class="ac-btn ac-primary" data-act="stop" title="Stop the athan (Esc)">Stop athan</button>
        </div>`;

      const q = (s) => root.querySelector(s);
      q('.ac-loc-text').textContent = this.p.location || '';
      if (this.p.preview) {
        const b = document.createElement('span');
        b.className = 'ac-badge';
        b.textContent = 'Preview';
        q('.ac-loc').append(b);
      }
      q('.ac-date-text').textContent = dateLabel(now, this.p.timezone);
      q('.ac-hijri').textContent = this.p.hijri || '';
      q('.ac-headline').textContent = `${(this.p.title || this.p.prayer).toUpperCase()} PRAYER`;
      q('.ac-ar').textContent = this.p.arabic || '';
      q('.ac-time').textContent = prayerTime.main;
      if (prayerTime.period) {
        const sm = document.createElement('small');
        sm.textContent = prayerTime.period;
        q('.ac-time').append(sm);
      }
      if (this.p.sound === 'tone') q('.ac-status').textContent = 'Gentle tone';
      if (this.p.sound === 'silent') q('.ac-status').textContent = 'Time to pray';
      if (this.p.sound === 'tone') q('[data-act="stop"]').textContent = 'Stop';
      if (this.p.sound === 'silent') {
        q('[data-act="stop"]').textContent = 'Close';
        q('[data-act="hide"]').remove();
      }
      q('.ac-quote-text').textContent = `“${quote}”`;
      q('.ac-quote cite').textContent = cite;
      for (const t of this.p.times || []) {
        const chip = document.createElement('div');
        chip.className = `ac-chip${t.name === this.p.prayer ? ' on' : ''}`;
        const b = document.createElement('b');
        b.textContent = t.name;
        const s = document.createElement('span');
        s.textContent = t.time;
        chip.append(b, s);
        q('.ac-row').append(chip);
      }

      this.el = {
        root, q, backdrop: q('.ac-backdrop'), sky: q('.ac-sky'), top: q('.ac-top'), row: q('.ac-row'),
        enter: q('.ac-enter'), stack: q('.ac-stack'), card: q('.ac-card'), content: q('.ac-content'), sheen: q('.ac-sheen')
      };

      // Paper grain for the revealed card.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const paper = q('.ac-paper');
      paper.width = Math.round(W * dpr);
      paper.height = Math.round(H * dpr);
      const pctx = paper.getContext('2d');
      pctx.scale(dpr, dpr);
      paintPaper(pctx, W, H, theme.accent);

      // The cover page, and the WebGL surface it curls on (extends past the card for the curl and shadows).
      const cover = document.createElement('canvas');
      drawCover(cover, W, H, dpr, {
        prayer: this.p.title || this.p.prayer, radius, clock: clockParts(now, this.p.timezone), date: dateLabel(now, this.p.timezone)
      }, theme.accent);
      this.cover = cover;

      const gl = document.createElement('canvas');
      gl.className = 'ac-gl';
      const ox = Math.round(W * 1.15), oy = Math.round(H * .6);
      const cw = W + ox + Math.round(W * .45), ch = H + oy * 2;
      const gdpr = Math.min(1.5, window.devicePixelRatio || 1);
      gl.width = Math.round(cw * gdpr);
      gl.height = Math.round(ch * gdpr);
      gl.style.cssText = `left:${-ox}px;top:${-oy}px;width:${cw}px;height:${ch}px`;
      this.el.stack.append(gl);
      this.turner = this.reduced ? null : createTurner(gl, cover, { W, H, ox, oy, cw, ch, radius });
      if (this.turner) {
        this.turnStart();
      } else {
        gl.remove();
        cover.className = 'ac-cover';
        this.el.stack.append(cover);
      }

      root.addEventListener('click', (e) => {
        const act = e.target.closest?.('[data-act]')?.dataset.act;
        if (act === 'stop') this.stop();
        else if (act === 'hide') this.hide();
      });
      root.addEventListener('pointermove', (e) => {
        this.tilt.tx = ((e.clientY / innerHeight) - .5) * -5;
        this.tilt.ty = ((e.clientX / innerWidth) - .5) * 7;
        if (!this.tilting) {
          this.tilting = true;
          requestAnimationFrame(this.idle);
        }
      });
      this.onKey = (e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        this.p.stopOnClose === false ? this.hide() : this.stop();
      };
      window.addEventListener('keydown', this.onKey, true);

      shadow.append(root);
      document.documentElement.append(this.host);
    }

    // Curl geometry for turn progress p (0 = flat, 1 = fully turned over to the left).
    curl(p) {
      const { W, H } = this.geo;
      const th = lerp(.42, .07, easeInOut(clamp(p * 1.15)));
      const n = [Math.cos(th), Math.sin(th)];
      const R = W * lerp(.15, .085, p);
      const dStart = W * n[0] + H * n[1] + 1;
      const dEnd = -Math.PI * R - 6;
      return { n, R, d: lerp(dStart, dEnd, easeInOut(p)) };
    }

    turnStart() {
      this.turner.render(this.curl(0));
    }

    animate(ms, fn) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const step = (now) => {
          if (this.dead) return resolve();
          const k = clamp((now - t0) / ms);
          fn(k);
          if (k < 1) requestAnimationFrame(step); else resolve();
        };
        requestAnimationFrame(step);
      });
    }

    // Pointer parallax, so the card feels like a physical object. Runs only while the tilt is still
    // easing toward the pointer, so a card nobody touches costs no main-thread work (the float is CSS).
    idle = () => {
      if (this.dead) return;
      const t = this.tilt;
      t.x += (t.tx - t.x) * .06;
      t.y += (t.ty - t.y) * .06;
      this.el.stack.style.transform = `rotateX(${f(t.x)}deg) rotateY(${f(t.y)}deg)`;
      if (Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) > .01) requestAnimationFrame(this.idle);
      else this.tilting = false;
    };

    async run() {
      const { backdrop, sky, top, row, enter } = this.el;
      const keep = { fill: 'forwards' };
      const soft = 'cubic-bezier(.2,.7,.2,1)';
      this.turner?.render(this.curl(0));

      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: soft, ...keep });
      sky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, delay: 250, easing: soft, ...keep });
      top.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 900, easing: soft, ...keep });
      row.animate([{ opacity: 0, transform: 'translate(-50%, 10px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 900, delay: 1000, easing: soft, ...keep });
      enter.animate([
        { opacity: 0, transform: 'translate3d(0, 40px, -120px) rotateX(10deg)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0) rotateX(0deg)' }
      ], { duration: 1300, delay: 500, easing: 'cubic-bezier(.16,1,.3,1)', ...keep });

      await sleep(2300);
      if (this.dead) return;

      if (this.turner) {
        // Peel from the corner, roll over to the left, then let the turned page drift away.
        await this.animate(1700, (k) => this.turner.render(this.curl(k)));
        const end = this.curl(1);
        await this.animate(650, (k) => {
          const e = easeOut(k);
          this.turner.render({ ...end, off: [-this.geo.W * .3 * e, -this.geo.H * .04 * e, 70 * e], alpha: 1 - e });
        });
        this.turner.dispose();
      } else if (this.cover.isConnected) {
        // No WebGL (or reduced motion): a plain hinged page flip.
        await this.cover.animate([
          { transform: 'perspective(1400px) rotateY(0deg)', filter: 'brightness(1)' },
          { transform: 'perspective(1400px) rotateY(-89deg)', filter: 'brightness(.8)' }
        ], { duration: this.reduced ? 1 : 900, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).finished.catch(() => {});
        this.cover.style.visibility = 'hidden';
      }
      if (this.dead) return;

      this.el.sheen.animate([{ transform: 'translateX(-120%)' }, { transform: 'translateX(120%)' }],
        { duration: 1600, easing: 'cubic-bezier(.4,0,.2,1)' });
      this.calling();
    }

    calling() {
      if (this.isCalling || this.dead) return;
      this.isCalling = true;
      this.el.root.classList.add('ac-calling');
      send({ type: 'athan:play', id: this.p.id });
    }

    onPlaying() {
      this.el.root.classList.add('ac-playing');
      if (!this.p.words || this.wordsTimer) return;
      // Timers, not rAF, so the words keep pace while the tab is in the background.
      const t0 = performance.now();
      this.line = -1;
      this.lines = this.p.prayer === 'Fajr' ? ATHAN_LINES_FAJR : ATHAN_LINES;
      this.wordsTimer = setInterval(() => {
        const at = (performance.now() - t0) / 1000;
        let i = this.line;
        while (i + 1 < this.lines.length && this.lines[i + 1][0] <= at) i++;
        if (i === this.line) return;
        this.line = i;
        const [ar, en] = this.lines[i][1];
        this.showWords(ar, en, `The athan · ${i + 1} / ${this.lines.length}`);
      }, 200);
    }

    // Cross-fades the quote (or the previous line) into a line of the athan or dua.
    showWords(ar, en, label, { dua = false } = {}) {
      const q = this.el.q;
      const words = q('.ac-words');
      const fade = this.reduced ? 1 : 380;
      const swap = () => {
        if (this.dead) return;
        q('.ac-w-ar').textContent = ar;
        q('.ac-w-en').textContent = en;
        q('.ac-w-label').textContent = label;
        words.classList.toggle('ac-dua', dua);
        words.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
          { duration: fade * 1.4, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
      };
      const quote = q('.ac-quote');
      if (!this.wordsShown) {
        this.wordsShown = true;
        quote.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'ease-in', fill: 'forwards' });
        setTimeout(swap, fade);
        return;
      }
      words.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: fade, easing: 'ease-in', fill: 'forwards' })
        .finished.then(swap, swap);
    }

    async finish() {
      if (this.finishing) return;
      this.finishing = true;
      clearInterval(this.wordsTimer);
      this.el.root.classList.remove('ac-playing');
      this.el.q('.ac-status').textContent = this.p.sound === 'athan' || !this.p.sound ? 'Athan complete' : 'Time to pray';
      // The dua follows only an athan that was heard through to its last line.
      if (this.p.words && this.line === this.lines.length - 1) {
        for (const [ar, en] of DUA) {
          if (this.dead) return;
          this.showWords(ar, en, 'Dua after the athan · Sahih al-Bukhari 614', { dua: true });
          await sleep(DUA_LINE_MS);
        }
      }
      await sleep(2600);
      this.close();
    }

    hide() {
      send({ type: 'athan:dismiss' });
      this.close();
    }

    stop() {
      send({ type: 'athan:stop' });
      this.close();
    }

    close() {
      if (this.closing) return;
      this.closing = true;
      clearInterval(this.wordsTimer);
      window.removeEventListener('keydown', this.onKey, true);
      const done = () => {
        this.dead = true;
        this.turner?.dispose();
        this.host.remove();
        if (current === this) current = null;
        if (this.standalone) window.close();
      };
      this.el.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 550, easing: 'ease-in', fill: 'forwards' }).finished.then(done, done);
    }
  }

  window.__athanAnime = {
    show(payload) {
      try {
        current?.close();
        current = new Overlay(payload);
        current.run();
        return true;
      } catch (e) {
        console.warn('[Salah / Namaz: Prayer Reminder] overlay failed', e);
        return false;
      }
    }
  };

  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!current) return;
      if (msg?.type === 'athan:playing') current.onPlaying();
      else if (msg?.type === 'athan:finished') current.finish();
      else if (msg?.type === 'athan:close') current.close();
    });
  } catch { /* not running inside the extension */ }
})();
