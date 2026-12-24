import {
  PRAYERS, ARABIC, METHODS, ALERTS, SOUND_FILES, getSettings, saveSettings, formatTime, locationLabel
} from './lib/prayer.js';
import { attachPlaceSearch } from './lib/place-search.js';
import { THEMES, palette, applyTheme, watchTheme } from './lib/theme.js';

const $ = (id) => document.getElementById(id);
let settings;

function setStatus(text, kind = '') {
  const el = $('status');
  el.textContent = text;
  el.className = `hint ${kind}`;
}

async function save(patch, { refetch = true } = {}) {
  settings = await saveSettings(patch);
  if (!refetch) return;
  if (!settings.location) {
    setStatus('Choose a location to see prayer times.');
    return;
  }
  setStatus('Fetching prayer times…');
  const res = await chrome.runtime.sendMessage({ type: 'athan:refresh' });
  if (res?.error) {
    setStatus(res.error, 'err');
    $('today').hidden = true;
    return;
  }
  const today = res.schedule.days[0];
  if (settings.location.mode === 'auto' && today.timezone && !settings.location.label) {
    const { lat, lng } = settings.location;
    settings = await saveSettings({ location: { ...settings.location, label: `${(+lat).toFixed(3)}, ${(+lng).toFixed(3)} · ${today.timezone}` } });
  }
  renderToday(today);
}

function renderToday(day) {
  setStatus(`${locationLabel(settings.location)} — ${day.methodName || 'Aladhan'}${day.hijri ? ` · ${day.hijri}` : ''}`, 'ok');
  const body = $('today').tBodies[0];
  body.textContent = '';
  for (const name of ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
    const tr = body.insertRow();
    if (name === 'Sunrise' || !settings.prayers[name]) tr.className = 'muted';
    tr.insertCell().textContent = name;
    const ar = tr.insertCell();
    ar.className = 'ar';
    ar.lang = 'ar';
    ar.textContent = ARABIC[name];
    tr.insertCell().textContent = formatTime(day.timings[name], day.timezone);
  }
  $('today').hidden = false;
}

function showMode(mode) {
  $('autoBox').hidden = mode !== 'auto';
  $('cityBox').hidden = mode !== 'city';
}

// ---------------------------------------------------------------- each prayer

function renderPrayers() {
  const box = $('prayers');
  box.textContent = '';
  for (const name of PRAYERS) {
    const row = document.createElement('div');
    row.className = `prow${settings.alerts[name] === 'off' ? ' off' : ''}`;

    const label = document.createElement('div');
    label.className = 'pname';
    const b = document.createElement('b');
    b.textContent = name;
    const ar = document.createElement('span');
    ar.className = 'ar';
    ar.lang = 'ar';
    ar.textContent = ARABIC[name];
    label.append(b, ar);

    const sel = document.createElement('select');
    sel.setAttribute('aria-label', `${name} alert`);
    for (const a of ALERTS) sel.add(new Option(a.name, a.id));
    sel.value = settings.alerts[name];
    sel.onchange = async () => {
      await save({ alerts: { ...settings.alerts, [name]: sel.value } }, { refetch: false });
      row.classList.toggle('off', sel.value === 'off');
    };

    const step = document.createElement('div');
    step.className = 'stepper';
    const out = document.createElement('output');
    const show = () => {
      const v = settings.offsets[name] || 0;
      out.textContent = v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} min` : '±0 min';
      out.classList.toggle('changed', Boolean(v));
    };
    let pending = null;
    const nudge = (d) => {
      const v = Math.max(-30, Math.min(30, (settings.offsets[name] || 0) + d));
      settings = { ...settings, offsets: { ...settings.offsets, [name]: v } };
      show();
      // Several quick clicks become one refetch.
      clearTimeout(pending);
      pending = setTimeout(() => save({ offsets: settings.offsets }), 600);
    };
    const minus = document.createElement('button');
    minus.textContent = '−';
    minus.setAttribute('aria-label', `${name} one minute earlier`);
    minus.onclick = () => nudge(-1);
    const plus = document.createElement('button');
    plus.textContent = '+';
    plus.setAttribute('aria-label', `${name} one minute later`);
    plus.onclick = () => nudge(1);
    step.append(minus, out, plus);
    show();

    row.append(label, sel, step);
    box.append(row);
  }
}

// ---------------------------------------------------------------- appearance

const CLASSIC = { accent: '#e9c46a', bg: '#0e1330', glow: '#2c2470', card: '#161c45' };

function renderThemes() {
  const box = $('themes');
  box.textContent = '';
  for (const t of THEMES) {
    const label = document.createElement('label');
    label.className = 'theme-opt';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'theme';
    radio.value = t.id;
    radio.checked = settings.theme === t.id;

    // A miniature of the theme: its sky, a card and the accent.
    const sw = document.createElement('span');
    sw.className = 'sw';
    const paint = () => {
      const p = { ...CLASSIC, ...palette({ theme: t.id, accent: settings.accent }) };
      sw.style.background = `radial-gradient(120% 90% at 85% 0%, ${p.glow}, ${p.bg} 70%)`;
      sw.style.setProperty('--sw-card', p.card);
      sw.style.setProperty('--sw-accent', p.accent);
    };
    paint();
    sw.innerHTML = '<i class="sw-card"></i><i class="sw-dot"></i>';

    const text = document.createElement('span');
    text.className = 'tt';
    const b = document.createElement('b');
    b.textContent = t.name;
    const hint = document.createElement('span');
    hint.textContent = t.hint;
    text.append(b, hint);
    label.append(radio, sw, text);

    if (t.id === 'custom') {
      // The colour picker sits on the Custom option; dragging previews live, letting go saves.
      const pick = document.createElement('input');
      pick.type = 'color';
      pick.id = 'accent';
      pick.value = /^#[\da-f]{6}$/i.test(settings.accent) ? settings.accent : '#e9c46a';
      pick.setAttribute('aria-label', 'Custom theme colour');
      pick.oninput = () => {
        radio.checked = true;
        settings = { ...settings, accent: pick.value };
        paint();
        applyTheme({ ...settings, theme: 'custom', accent: pick.value });
      };
      pick.onchange = () => chooseTheme('custom', { accent: pick.value });
      label.append(pick);
    }

    radio.onchange = () => chooseTheme(t.id);
    box.append(label);
  }
  $('timeSky').checked = settings.timeSky !== false;
}

async function chooseTheme(id, extra = {}) {
  // Picking a colour theme also gives the popup that theme's sky (it can be switched back).
  const patch = { theme: id, ...extra };
  if (id !== settings.theme && id !== 'classic') patch.timeSky = false;
  if (id === 'classic' && settings.theme !== 'classic') patch.timeSky = true;
  await save(patch, { refetch: false });
  applyTheme(settings);
  $('timeSky').checked = settings.timeSky !== false;
}

// ---------------------------------------------------------------- data

async function exportData() {
  const [{ settings: s, prayed }, { tasbih }] = await Promise.all([
    chrome.storage.sync.get(['settings', 'prayed']), chrome.storage.local.get('tasbih')
  ]);
  const blob = new Blob([JSON.stringify({ app: 'athan-in-chrome', version: 1, settings: s, prayed, tasbih }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `athan-in-chrome-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importData(file) {
  const status = $('dataStatus');
  try {
    const data = JSON.parse(await file.text());
    if (data?.app !== 'athan-in-chrome') throw new Error('This isn’t a Salah / Namaz: Prayer Reminder export.');
    if (data.settings) await chrome.storage.sync.set({ settings: data.settings });
    if (data.prayed) await chrome.storage.sync.set({ prayed: data.prayed });
    if (data.tasbih) await chrome.storage.local.set({ tasbih: data.tasbih });
    await chrome.runtime.sendMessage({ type: 'athan:refresh' });
    status.textContent = 'Imported. Reloading…';
    status.className = 'hint small ok';
    setTimeout(() => location.reload(), 700);
  } catch (e) {
    status.textContent = `Couldn’t import: ${e.message}`;
    status.className = 'hint small err';
  }
}

// ---------------------------------------------------------------- init

async function init() {
  settings = await getSettings();
  applyTheme(settings);
  watchTheme();
  renderThemes();
  $('timeSky').onchange = () => save({ timeSky: $('timeSky').checked }, { refetch: false }).then(() => applyTheme(settings));
  $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  $('shortcuts').onclick = (e) => { e.preventDefault(); chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }); };

  // Location
  const mode = settings.location?.mode || 'auto';
  document.querySelector(`input[name="mode"][value="${mode}"]`).checked = true;
  showMode(mode);
  if (settings.location?.mode === 'city') $('city').value = locationLabel(settings.location);
  if (settings.location?.mode === 'auto') $('autoStatus').textContent = locationLabel(settings.location);

  document.querySelectorAll('input[name="mode"]').forEach((r) => {
    r.onchange = () => showMode(r.value);
  });

  $('detect').onclick = () => {
    const btn = $('detect');
    btn.disabled = true;
    $('autoStatus').textContent = 'Detecting…';
    $('autoStatus').className = 'hint';
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        btn.disabled = false;
        $('autoStatus').textContent = `Found ${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)}`;
        $('autoStatus').className = 'hint ok';
        await save({ location: { mode: 'auto', lat: coords.latitude, lng: coords.longitude } });
        $('autoStatus').textContent = locationLabel(settings.location);
      },
      (err) => {
        btn.disabled = false;
        $('autoStatus').textContent = `Couldn't detect location (${err.message}). Try searching for your city instead.`;
        $('autoStatus').className = 'hint err';
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
    );
  };

  attachPlaceSearch($('city'), $('citySuggest'), async (loc) => {
    $('cityStatus').textContent = '';
    await save({ location: loc });
  });

  // Calculation
  for (const m of METHODS) $('method').add(new Option(m.name, m.id));
  $('method').value = String(settings.method);
  $('method').onchange = () => save({ method: $('method').value });
  $('school').value = String(settings.school);
  $('school').onchange = () => save({ school: Number($('school').value) });

  renderPrayers();

  // Athan & animation
  let testAudio = null;
  let testBtn = null;
  const stopTest = () => {
    testAudio?.pause();
    testAudio = null;
    if (testBtn) testBtn.textContent = testBtn.dataset.label;
    testBtn = null;
  };
  const showVol = () => { $('volOut').textContent = `${Math.round($('volume').value * 100)}%`; };
  $('volume').value = settings.volume;
  showVol();
  $('volume').oninput = () => {
    showVol();
    if (testAudio) testAudio.volume = Number($('volume').value);
  };
  $('volume').onchange = () => save({ volume: Number($('volume').value) }, { refetch: false });

  // Short Athan: the slider's far right end means the whole athan (stored as 0).
  const FULL = Number($('athanSeconds').max);
  const lengthLimit = () => (Number($('athanSeconds').value) >= FULL ? 0 : Number($('athanSeconds').value));
  const showLen = () => {
    const s = lengthLimit();
    $('lenOut').textContent = s ? `${s} seconds` : 'off (full athan)';
  };
  $('athanSeconds').value = settings.athanSeconds || FULL;
  showLen();
  $('athanSeconds').oninput = showLen;
  $('athanSeconds').onchange = () => save({ athanSeconds: lengthLimit() }, { refetch: false });

  for (const id of ['pauseMedia', 'stopOnClose', 'athanWords', 'quietInMeetings', 'badgeCountdown', 'eveReminders', 'sunnahFasts']) {
    $(id).checked = settings[id];
    $(id).onchange = () => save({ [id]: $(id).checked }, { refetch: false });
  }

  const STYLE_HINT = {
    full: 'Stops all videos and audio, pauses what you are doing with a full-page card, and plays the athan.',
    banner: 'A small notification slides up from the bottom-right while the athan plays. You can keep working.',
    none: 'Only a system notification. Nothing is shown over your page.'
  };
  const showStyle = (v) => {
    document.querySelector(`input[name="athanStyle"][value="${v}"]`).checked = true;
    $('styleHint').textContent = STYLE_HINT[v];
  };
  showStyle(settings.animation === false ? 'none' : (settings.athanStyle || 'full'));
  document.querySelectorAll('input[name="athanStyle"]').forEach((r) => {
    r.onchange = () => {
      showStyle(r.value);
      save(r.value === 'none' ? { animation: false } : { animation: true, athanStyle: r.value }, { refetch: false });
    };
  });

  // Reminders (the service worker reschedules on its own when settings change)
  $('reminder').value = String(settings.reminder);
  $('reminder').onchange = () => save({ reminder: Number($('reminder').value) }, { refetch: false });

  for (const btn of [$('testAthan'), $('testTone')]) {
    btn.dataset.label = btn.textContent;
    btn.onclick = () => {
      const again = testBtn === btn;
      stopTest();
      if (again) return;
      const sound = btn.dataset.sound;
      const a = (testAudio = new Audio(SOUND_FILES[sound]));
      testBtn = btn;
      a.volume = Number($('volume').value);
      a.play();
      a.onended = stopTest;
      // Same cut-off and fade as the real athan (offscreen.js), read live so the slider can be tried out.
      a.ontimeupdate = () => {
        const limit = sound === 'tone' ? 0 : lengthLimit();
        if (testAudio !== a || !limit) return;
        const left = limit - a.currentTime;
        if (left <= 0) stopTest();
        else if (left < 2.5) a.volume = Number($('volume').value) * (left / 2.5);
      };
      btn.textContent = '■ Stop';
    };
  }

  $('preview').onclick = () => chrome.runtime.sendMessage({ type: 'athan:preview' });

  $('export').onclick = exportData;
  $('import').onclick = () => $('importFile').click();
  $('importFile').onchange = () => $('importFile').files[0] && importData($('importFile').files[0]);

  // Today
  if (settings.location) {
    const { schedule, scheduleError } = await chrome.storage.local.get(['schedule', 'scheduleError']);
    if (schedule?.days?.[0]) renderToday(schedule.days[0]);
    if (scheduleError) setStatus(scheduleError, 'err');
  } else {
    setStatus('Choose a location to see prayer times.');
  }
}

init();
