// Athan corner banner: a small iPhone-style notification that slides up from the bottom-right of the
// active tab when a prayer time arrives. The page underneath stays fully usable.
(() => {
  if (window.__athanBanner) return;

  const ACCENT = { Fajr: '#d7b06a', Dhuhr: '#7fb8ec', Asr: '#e9a35a', Maghrib: '#c9566c', Isha: '#7b84d6' };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function send(msg) {
    try { chrome.runtime.sendMessage(msg)?.catch?.(() => {}); } catch { /* extension reloaded */ }
  }

  const CSS = `
    :host { all: initial }
    .wrap { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: min(372px, calc(100vw - 32px));
      font: 14px/1.35 "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", -apple-system, system-ui, Roboto, sans-serif;
      color: #fff; transform: translateY(140%) scale(.96); opacity: 0;
      transition: transform .55s cubic-bezier(.2, 1.1, .3, 1), opacity .3s ease; }
    .wrap.in { transform: none; opacity: 1 }
    .wrap.out { transform: translateY(140%) scale(.96); opacity: 0; transition: transform .4s cubic-bezier(.5, 0, .75, 0), opacity .35s ease }
    .card { position: relative; overflow: hidden; border-radius: 22px; padding: 12px 14px 12px;
      background: rgba(28, 28, 34, .88); -webkit-backdrop-filter: blur(28px) saturate(180%); backdrop-filter: blur(28px) saturate(180%);
      box-shadow: 0 12px 40px rgba(0, 0, 0, .35), 0 0 0 .5px rgba(255, 255, 255, .18) inset; }
    .card::before { content: ""; position: absolute; inset: 0; pointer-events: none;
      background: radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--a) 38%, transparent), transparent 60%); }
    .top { position: relative; display: flex; align-items: center; gap: 9px; font-size: 12px; opacity: .8; letter-spacing: .02em }
    .ico { width: 20px; height: 20px; border-radius: 6px; display: grid; place-items: center; background: var(--a); color: #1b1b22; font-size: 12px; font-weight: 700 }
    .app { text-transform: uppercase; font-weight: 600; font-size: 11px; letter-spacing: .06em }
    .grow { flex: 1 }
    .x { all: unset; cursor: pointer; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
      background: rgba(255, 255, 255, .16); font-size: 12px; line-height: 1 }
    .x:hover { background: rgba(255, 255, 255, .3) }
    .body { position: relative; display: flex; align-items: center; gap: 12px; margin: 8px 0 10px }
    .t { flex: 1; min-width: 0 }
    .title { font-size: 16px; font-weight: 650 }
    .ar { font-size: 20px; font-family: "Amiri", "Noto Naskh Arabic", "Traditional Arabic", serif; margin-left: 6px; font-weight: 400 }
    .sub { opacity: .75; font-size: 12.5px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
    .eq { display: none; align-items: flex-end; gap: 3px; height: 22px }
    .playing .eq { display: flex }
    .eq i { width: 3px; border-radius: 2px; background: var(--a); height: 30%; animation: eq 1s ease-in-out infinite }
    .eq i:nth-child(2) { animation-delay: -.3s } .eq i:nth-child(3) { animation-delay: -.6s } .eq i:nth-child(4) { animation-delay: -.15s }
    @keyframes eq { 50% { height: 100% } }
    .acts { position: relative; display: flex; gap: 8px }
    .acts button { all: unset; box-sizing: border-box; flex: 1; text-align: center; cursor: pointer; padding: 8px 10px; border-radius: 12px;
      background: rgba(255, 255, 255, .16); font-weight: 600; font-size: 13px }
    .acts button:hover { background: rgba(255, 255, 255, .27) }
    .acts button:focus-visible, .x:focus-visible { outline: 2px solid var(--a); outline-offset: 2px }
    .acts .p { background: var(--a); color: #1b1b22 }
    .acts .p:hover { filter: brightness(1.08); background: var(--a) }
    .acts [hidden] { display: none }
    @media (prefers-reduced-motion: reduce) { .wrap, .wrap.out { transition: opacity .2s } .eq i { animation: none; height: 60% } }
  `;

  let current = null;

  class Banner {
    constructor(p) {
      this.p = p;
      this.host = document.createElement('div');
      this.host.setAttribute('data-athan-banner', '');
      const root = this.host.attachShadow({ mode: 'open' });
      const accent = ACCENT[p.prayer] || '#e9c46a';
      const silent = p.sound === 'silent';
      const stopLabel = p.sound === 'tone' ? 'Stop' : 'Stop athan';
      root.innerHTML = `
        <style>${CSS}</style>
        <div class="wrap" role="alert" aria-live="assertive" style="--a:${accent}">
          <div class="card">
            <div class="top"><span class="ico">☾</span><span class="app">Athan</span><span class="grow"></span><span>now</span>
              <button class="x" aria-label="Dismiss" data-act="x">✕</button></div>
            <div class="body">
              <div class="t">
                <div class="title">It’s time for ${esc(p.title || p.prayer)}<span class="ar">${esc(p.arabic)}</span></div>
                <div class="sub">${esc(p.time)} · ${esc(p.location)}</div>
              </div>
              <div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
            </div>
            <div class="acts">
              ${silent ? '' : `<button data-act="stop">${stopLabel}</button>`}
              ${p.preview ? '' : '<button class="p" data-act="prayed">Mark as prayed</button>'}
            </div>
          </div>
        </div>`;
      this.wrap = root.querySelector('.wrap');
      this.status = root.querySelector('.sub');
      root.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'stop') this.stop();
        else if (act === 'x') this.dismiss();
        else if (act === 'prayed') { send({ type: 'athan:prayed' }); this.dismiss(); }
      });
      document.documentElement.appendChild(this.host);
    }

    run() {
      requestAnimationFrame(() => requestAnimationFrame(() => this.wrap.classList.add('in')));
      send({ type: 'athan:play', id: this.p.id });
    }

    onPlaying() { this.wrap.classList.add('playing'); }

    finish() {
      this.wrap.classList.remove('playing');
      this.status.textContent = this.p.sound === 'athan' || !this.p.sound ? 'Athan complete' : 'Time to pray';
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.close(), 3500);
    }

    dismiss() {
      send({ type: this.p.stopOnClose ? 'athan:stop' : 'athan:dismiss' });
      this.close();
    }

    stop() {
      send({ type: 'athan:stop' });
      this.close();
    }

    close() {
      if (this.closing) return;
      this.closing = true;
      clearTimeout(this.timer);
      this.wrap.classList.remove('in');
      this.wrap.classList.add('out');
      setTimeout(() => {
        this.host.remove();
        if (current === this) current = null;
      }, 450);
    }
  }

  window.__athanBanner = {
    show(payload) {
      try {
        current?.close();
        current = new Banner(payload);
        current.run();
        return true;
      } catch (e) {
        console.warn('[Salah / Namaz: Prayer Reminder] banner failed', e);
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
