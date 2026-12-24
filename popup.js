import {
  PRAYERS, ARABIC, ALL_PRAYED, getSettings, dateParam, formatTime, nextPrayer, locationLabel,
  dayKey, getPrayed, setPrayed, countBits, streak, displayName, displayArabic, isRamadan,
  qibla, sunPosition, compassPoint, searchPlaces
} from './lib/prayer.js';
import { notable } from './lib/occasions.js';
import { applyTheme } from './lib/theme.js';

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let state = { settings: null, schedule: null, prayed: {} };
let arcDrawnAt = 0;

async function load() {
  const settings = await getSettings();
  applyTheme(settings);
  let { schedule, scheduleError } = await chrome.storage.local.get(['schedule', 'scheduleError']);

  // Fetch if the cache is missing or doesn't cover today.
  if (settings.location && schedule?.days?.[0]?.date !== dateParam(new Date())) {
    const res = await chrome.runtime.sendMessage({ type: 'athan:refresh' });
    schedule = res?.schedule || schedule;
    scheduleError = res?.error || null;
  }

  state = { settings, schedule, prayed: await getPrayed() };
  $('loc').textContent = locationLabel(settings.location);
  const fresh = schedule?.days?.[0]?.date === dateParam(new Date());
  showError(settings.location ? scheduleError : null, !settings.location, fresh);
  render();
  openTab(localStorage.getItem('tab') || 'today');

  const { run } = (await chrome.runtime.sendMessage({ type: 'athan:status' })) || {};
  $('stop').hidden = !(run?.playing && !run.dismissed);
}

function showError(message, needsLocation, haveToday) {
  const el = $('error');
  el.hidden = !message && !needsLocation;
  el.className = 'error';
  el.textContent = '';
  if (needsLocation) {
    el.append('Choose your location to get prayer times. ');
    const a = document.createElement('a');
    a.href = '#';
    a.textContent = 'Set up';
    a.onclick = (e) => { e.preventDefault(); chrome.tabs.create({ url: 'welcome.html' }); window.close(); };
    el.append(a);
  } else if (message && haveToday) {
    // Today's times are cached, so this is only a heads-up.
    el.className = 'error soft';
    el.textContent = 'Offline — showing saved prayer times.';
  } else if (message) {
    el.textContent = message;
  }
}

// Which part of the day it is, for the popup's sky.
function period(day, now) {
  if (!day) return 'isha';
  const t = (name) => Date.parse(day.timings[name]);
  if (now < t('Fajr')) return 'isha';
  if (now < t('Sunrise')) return 'fajr';
  if (now < t('Asr')) return 'dhuhr';
  if (now < t('Maghrib')) return 'asr';
  if (now < t('Isha')) return 'maghrib';
  return 'isha';
}

// ---------------------------------------------------------------- tabs

const TABS = ['today', 'tracker', 'qibla', 'dhikr'];

function openTab(name) {
  if (!TABS.includes(name)) name = 'today';
  for (const t of TABS) {
    $(t).hidden = t !== name;
    $(`t-${t}`).setAttribute('aria-selected', String(t === name));
    $(`t-${t}`).tabIndex = t === name ? 0 : -1;
  }
  try { localStorage.setItem('tab', name); } catch { /* storage unavailable */ }
  if (name === 'qibla') renderQibla();
  if (name === 'dhikr') renderDhikr();
}

for (const t of TABS) {
  const btn = $(`t-${t}`);
  btn.onclick = () => openTab(t);
  btn.onkeydown = (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(t) + step + TABS.length) % TABS.length];
    openTab(next);
    $(`t-${next}`).focus();
  };
}

// ---------------------------------------------------------------- today

const isPrayed = (key, name) => Boolean((state.prayed[key] || 0) & (1 << PRAYERS.indexOf(name)));

async function togglePrayed(name) {
  const key = dayKey();
  state.prayed = await setPrayed(key, name, !isPrayed(key, name));
  render();
}

function render() {
  const { settings, schedule } = state;
  const today = schedule?.days?.[0];
  const tz = today?.timezone;
  const next = nextPrayer(schedule, settings);
  const now = Date.now();
  const key = dayKey();
  const ramadan = isRamadan(today);
  document.body.dataset.theme = period(today, now);

  const list = $('list');
  list.textContent = '';
  if (today) {
    // Imsak only matters in Ramadan; the last third of the night closes the day.
    const rows = [ramadan && 'Imsak', 'Fajr', 'Sunrise', ...PRAYERS.slice(1), 'Lastthird'].filter(Boolean);
    for (const name of rows) {
      const iso = today.timings[name];
      if (!iso) continue;
      const li = document.createElement('li');
      const isPrayer = PRAYERS.includes(name);
      const started = Date.parse(iso) <= now;
      li.className = [
        !isPrayer && 'extra',
        started && 'past',
        isPrayer && !settings.prayers[name] && 'off',
        next && next.iso === iso && 'is-next'
      ].filter(Boolean).join(' ');

      if (isPrayer) {
        const done = isPrayed(key, name);
        const c = document.createElement('button');
        c.className = 'check';
        c.innerHTML = CHECK;
        c.setAttribute('aria-pressed', String(done));
        c.disabled = !started;
        c.title = !started ? `${name} hasn't started yet` : done ? `Unmark ${name}` : `Mark ${name} as prayed`;
        c.setAttribute('aria-label', c.title);
        c.onclick = () => togglePrayed(name);
        li.append(c);
      } else {
        li.append(document.createElement('span'));
      }

      const n = document.createElement('span');
      n.textContent = {
        Imsak: 'Imsak',
        Lastthird: 'Last third'
      }[name] || displayName(name, today);
      if (name === 'Imsak') n.title = 'Suhoor should end by now';
      if (name === 'Lastthird') n.title = 'The last third of the night: a blessed time for Tahajjud and dua';
      const ar = document.createElement('span');
      ar.className = 'ar';
      ar.lang = 'ar';
      ar.textContent = displayArabic(name, today);
      const t = document.createElement('span');
      t.className = 't';
      t.textContent = formatTime(iso, tz);
      li.append(n, ar, t);

      if (isPrayer) {
        const b = document.createElement('button');
        b.className = 'play';
        b.textContent = '▶';
        b.title = `Preview the ${name} athan`;
        b.setAttribute('aria-label', `Preview the ${name} athan`);
        b.onclick = () => preview(name);
        li.append(b);
      } else {
        li.append(document.createElement('span'));
      }
      list.append(li);
    }
  }

  // The next card speaks Ramadan and Jumu'ah.
  const nday = next?.day;
  let label = 'Next prayer';
  if (isRamadan(nday) && next.name === 'Maghrib') label = 'Iftar';
  if (isRamadan(nday) && next.name === 'Fajr') label = 'Suhoor ends';
  $('nextLabel').textContent = label;
  const tag = isRamadan(nday) ? `Ramadan ${nday.hijriDay}` : '';
  $('tag').hidden = !tag;
  $('tag').textContent = tag;
  $('hijri').textContent = today?.hijri || '';
  $('nextName').textContent = next ? displayName(next.name, nday) : '—';
  $('nextAr').textContent = next ? displayArabic(next.name, nday) : '';
  $('nextTime').textContent = next ? formatTime(next.iso, next.timezone) : '';
  renderArc(today, next);
  renderOccasion(today, schedule?.days?.[1]);
  renderTracker();
  tick();
}

// One line about today or tomorrow: Eid, a sunnah fast, an odd night of Ramadan, Jumu'ah.
function renderOccasion(today, tomorrow) {
  const weekly = state.settings.sunnahFasts;
  const now = notable(today, { weekly }).filter((o) => o.kind !== 'friday');
  const soon = notable(tomorrow, { weekly }).filter((o) => o.kind === 'eid' || o.kind === 'fast' || o.kind === 'season');
  const friday = notable(today).find((o) => o.kind === 'friday');
  let pick = null;
  if (now[0]) pick = { ...now[0], title: now[0].kind === 'night' ? now[0].name : `Today: ${now[0].name}` };
  else if (soon[0]) pick = { ...soon[0], title: `Tomorrow: ${soon[0].name}` };
  else if (friday) pick = { ...friday, title: 'Jumu’ah' };
  const el = $('occasion');
  el.hidden = !pick;
  if (!pick) return;
  el.className = `occasion ${pick.kind}`;
  $('oTitle').textContent = pick.title;
  $('oNote').textContent = pick.note;
}

// ---------------------------------------------------------------- sun path

// The sun's arc from sunrise to sunset, dipping below the horizon for Fajr and Isha.
function renderArc(day, next) {
  const svg = $('arc');
  svg.textContent = '';
  arcDrawnAt = Date.now();
  if (!day) return;

  const W = 284, HORIZON = 44, UP = 36, DOWN = 14, PAD = 8;
  const at = (name) => Date.parse(day.timings[name]);
  const rise = at('Sunrise'), span = at('Maghrib') - rise;
  const u = (time) => (time - rise) / span; // 0 at sunrise, 1 at sunset
  const u0 = u(at('Fajr')) - .08, u1 = u(at('Isha')) + .08;
  const x = (v) => PAD + ((v - u0) / (u1 - u0)) * (W - 2 * PAD);
  const y = (v) => HORIZON - (v >= 0 && v <= 1 ? UP : DOWN) * Math.sin(Math.PI * v);
  const line = (a, b) => {
    const pts = [];
    for (let k = 0; k <= 64; k++) {
      const v = a + ((b - a) * k) / 64;
      pts.push(`${x(v).toFixed(1)},${y(v).toFixed(1)}`);
    }
    return `M${pts.join('L')}`;
  };
  const el = (tag, attrs) => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
    return node;
  };

  const now = Math.min(u1, Math.max(u0, u(Date.now())));
  const daylight = now >= 0 && now <= 1;
  const glow = daylight ? '#ffd98a' : '#c8d2ff';
  svg.innerHTML = `<defs><radialGradient id="sunGlow">
    <stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient></defs>`;
  el('line', { class: 'horizon', x1: 0, y1: HORIZON, x2: W, y2: HORIZON });
  el('path', { class: 'path', d: line(u0, u1) });
  if (now > u0) el('path', { class: 'done', d: line(u0, now) });

  for (const name of ['Fajr', 'Sunrise', ...PRAYERS.slice(1)]) {
    const v = u(at(name));
    const isNext = next && next.iso === day.timings[name];
    const mark = el('circle', {
      class: `mark${isNext ? ' next' : v <= now ? ' past' : ''}`,
      cx: x(v).toFixed(1), cy: y(v).toFixed(1), r: name === 'Sunrise' ? 1.8 : isNext ? 3.2 : 2.6
    });
    const title = document.createElementNS(SVG, 'title');
    title.textContent = `${displayName(name, day)} · ${formatTime(day.timings[name], day.timezone)}`;
    mark.append(title);
  }

  el('circle', { fill: 'url(#sunGlow)', cx: x(now).toFixed(1), cy: y(now).toFixed(1), r: 14 });
  el('circle', { class: daylight ? 'sun' : 'moon', cx: x(now).toFixed(1), cy: y(now).toFixed(1), r: daylight ? 5.5 : 4.5 });
}

// ---------------------------------------------------------------- tracker

// One ring per day, five segments (one per prayer), filled as they're ticked off.
function ring(mask) {
  const r = 11, c = 14, step = 72, gap = 14;
  const pt = (deg) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  };
  let out = '';
  PRAYERS.forEach((_, i) => {
    const a = i * step + gap / 2, b = (i + 1) * step - gap / 2;
    out += `<path class="seg${mask & (1 << i) ? ' on' : ''}" d="M${pt(a)}A${r} ${r} 0 0 1 ${pt(b)}"/>`;
  });
  if (mask === ALL_PRAYED) out += `<circle class="core" cx="${c}" cy="${c}" r="3.5"/>`;
  return `<svg viewBox="0 0 28 28" aria-hidden="true">${out}</svg>`;
}

function daysAgo(i) {
  const d = new Date();
  d.setDate(d.getDate() - i);
  return d;
}

function renderTracker() {
  const { prayed } = state;
  const days = $('days');
  days.textContent = '';
  const letter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
  const long = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  for (let i = 6; i >= 0; i--) {
    const d = daysAgo(i);
    const mask = prayed[dayKey(d)] || 0;
    const cell = document.createElement('div');
    cell.className = `day${i === 0 ? ' today' : ''}`;
    cell.title = `${long.format(d)} · ${countBits(mask)} of 5 prayed`;
    cell.innerHTML = ring(mask);
    const label = document.createElement('span');
    label.textContent = letter.format(d);
    cell.append(label);
    days.append(cell);
  }
  const n = streak(prayed);
  const todayCount = countBits(prayed[dayKey()] || 0);
  $('streak').textContent = n ? `${n}-day streak` : '';

  // 28-day heatmap, one row per prayer. Days before anything was ever marked don't count as missed.
  const keys = Object.keys(prayed).sort();
  const first = keys[0] || dayKey();
  const heat = $('heat');
  heat.textContent = '';
  const missed = Object.fromEntries(PRAYERS.map((p) => [p, 0]));
  let marked = 0, possible = 0;
  PRAYERS.forEach((p, row) => {
    const k = document.createElement('span');
    k.className = 'k';
    k.textContent = p[0];
    k.title = p;
    heat.append(k);
    for (let i = 27; i >= 0; i--) {
      const key = dayKey(daysAgo(i));
      const on = Boolean((prayed[key] || 0) & (1 << row));
      const cell = document.createElement('i');
      const counted = key >= first && (i > 0 || on);
      cell.className = on ? 'on' : key < first ? 'future' : '';
      heat.append(cell);
      if (!counted) continue;
      possible++;
      if (on) marked++; else missed[p]++;
    }
  });
  const worst = PRAYERS.reduce((a, b) => (missed[b] > missed[a] ? b : a));
  $('missed').textContent = possible && missed[worst] ? `Most missed: ${worst}` : possible ? 'Nothing missed' : '';

  const best = bestStreak(prayed);
  $('stats').innerHTML = '';
  for (const [value, label] of [
    [`${todayCount}/5`, 'today'],
    [`${best}`, 'best streak'],
    [possible ? `${Math.round((marked / possible) * 100)}%` : '—', '4-week rate']
  ]) {
    const s = document.createElement('div');
    s.className = 'stat';
    const b = document.createElement('b');
    b.textContent = value;
    const sp = document.createElement('span');
    sp.textContent = label;
    s.append(b, sp);
    $('stats').append(s);
  }
}

function bestStreak(prayed) {
  let best = 0, run = 0, prev = null;
  for (const key of Object.keys(prayed).sort()) {
    if (prayed[key] !== ALL_PRAYED) { run = 0; prev = key; continue; }
    const d = new Date(`${key}T12:00:00`);
    d.setDate(d.getDate() - 1);
    run = prev === dayKey(d) && run ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return best;
}

// ---------------------------------------------------------------- qibla

async function coords() {
  const loc = state.settings?.location;
  if (!loc) return null;
  if (loc.lat != null && loc.lng != null) return { lat: +loc.lat, lng: +loc.lng };
  // Cities saved before 1.1 have no coordinates: look them up once.
  const id = `${loc.city}|${loc.country}`;
  const { qiblaGeo } = await chrome.storage.local.get('qiblaGeo');
  if (qiblaGeo?.id === id) return qiblaGeo;
  try {
    const places = await searchPlaces(loc.city, { count: 10 });
    const want = (loc.country || '').toLowerCase();
    const hit = places.find((p) => want && p.country.toLowerCase().includes(want)) || places[0];
    if (!hit) return null;
    const geo = { id, lat: hit.lat, lng: hit.lng };
    await chrome.storage.local.set({ qiblaGeo: geo });
    return geo;
  } catch {
    return null;
  }
}

async function renderQibla() {
  const svg = $('compass');
  const c = await coords();
  if (!c) {
    svg.innerHTML = '';
    $('qDeg').textContent = '—';
    $('qSub').textContent = 'Set your location to find the Qibla.';
    $('qKm').textContent = '';
    $('qTip').hidden = true;
    return;
  }
  const { bearing, km } = qibla(c.lat, c.lng);
  const sun = sunPosition(c.lat, c.lng);
  const C = 100, R = 88;
  const at = (deg, r) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [(C + r * Math.cos(a)).toFixed(1), (C + r * Math.sin(a)).toFixed(1)];
  };
  let s = `<circle class="rim" cx="${C}" cy="${C}" r="${R}"/><circle class="inner" cx="${C}" cy="${C}" r="${R - 22}"/>`;
  for (let d = 0; d < 360; d += 10) {
    const major = d % 90 === 0;
    const [x1, y1] = at(d, R - (major ? 10 : 5));
    const [x2, y2] = at(d, R - 1);
    s += `<line class="tick${major ? ' major' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  for (const [d, l] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
    const [x, y] = at(d, R - 20);
    s += `<text class="${l === 'N' ? 'n' : ''}" x="${x}" y="${y}">${l}</text>`;
  }
  // A soft wedge toward the Qibla, the needle, and a small Kaaba at its tip.
  const [ax, ay] = at(bearing - 9, R - 4), [bx, by] = at(bearing + 9, R - 4);
  s += `<path class="sector" d="M${C} ${C}L${ax} ${ay}A${R - 4} ${R - 4} 0 0 1 ${bx} ${by}Z"/>`;
  if (sun.altitude > 0) {
    const [sx, sy] = at(sun.azimuth, R + 4);
    s += `<line class="sunray" x1="${C}" y1="${C}" x2="${sx}" y2="${sy}"/><circle class="sun" cx="${sx}" cy="${sy}" r="6"><title>The sun now</title></circle>`;
  }
  const [tx, ty] = at(bearing + 180, 26), [nx, ny] = at(bearing, R - 30);
  s += `<line class="tail" x1="${C}" y1="${C}" x2="${tx}" y2="${ty}"/><line class="needle" x1="${C}" y1="${C}" x2="${nx}" y2="${ny}"/>`;
  const [kx, ky] = at(bearing, R - 18);
  s += `<g transform="translate(${kx} ${ky}) rotate(${bearing.toFixed(1)})"><rect x="-7" y="-7" width="14" height="14" rx="1.5" fill="#111"/>` +
    `<rect x="-7" y="-3.5" width="14" height="2.6" fill="#e9c46a"/><title>The Kaaba, Makkah</title></g>`;
  s += `<circle class="hub" cx="${C}" cy="${C}" r="4.5"/>`;
  svg.innerHTML = s;

  $('qDeg').textContent = `${Math.round(bearing)}°`;
  $('qSub').textContent = `${compassPoint(bearing)} · clockwise from true north`;
  $('qKm').textContent = `${Math.round(km).toLocaleString()} km to the Kaaba`;

  // No compass on a laptop, but the sun is a good one.
  const tip = $('qTip');
  tip.hidden = false;
  tip.textContent = '';
  if (sun.altitude > 2) {
    const rel = ((bearing - sun.azimuth + 540) % 360) - 180;
    const b = document.createElement('b');
    if (Math.abs(rel) < 4) {
      b.textContent = 'Face the sun';
      tip.append(b, ' — right now it sits almost exactly in the direction of the Qibla.');
    } else {
      b.textContent = `Face the sun, then turn ${Math.round(Math.abs(rel))}° to your ${rel > 0 ? 'right' : 'left'}.`;
      tip.append(b, ' The Qibla is the gold needle; the dashed line is the sun.');
    }
  } else {
    tip.append('The needle shows the Qibla from true north. When the sun is up, this card also tells you how to find it using the sun.');
  }
}

// ---------------------------------------------------------------- dhikr

// After-prayer tasbih: 33 + 33 + 34 (Sahih Muslim 596).
const DHIKR = [
  { ar: 'سُبْحَانَ اللَّهِ', name: 'SubhanAllah', en: 'Glory be to Allah', n: 33 },
  { ar: 'الْحَمْدُ لِلَّهِ', name: 'Alhamdulillah', en: 'All praise is for Allah', n: 33 },
  { ar: 'اللَّهُ أَكْبَرُ', name: 'Allahu Akbar', en: 'Allah is the Greatest', n: 34 }
];
let tasbih = { phase: 0, count: 0, today: 0, day: '' };

async function loadDhikr() {
  const { tasbih: saved } = await chrome.storage.local.get('tasbih');
  if (saved) tasbih = saved;
  if (tasbih.day !== dayKey()) tasbih = { ...tasbih, today: 0, day: dayKey() };
}

function renderDhikr() {
  const finished = tasbih.phase >= DHIKR.length;
  const ph = DHIKR[Math.min(tasbih.phase, DHIKR.length - 1)];
  const phases = $('phases');
  phases.textContent = '';
  DHIKR.forEach((d, i) => {
    const el = document.createElement('div');
    el.className = `phase${i === tasbih.phase ? ' on' : ''}${i < tasbih.phase ? ' done' : ''}`;
    const b = document.createElement('b');
    b.textContent = d.name;
    el.append(b, `× ${d.n}`);
    phases.append(el);
  });
  if (finished) {
    $('dAr').textContent = 'مَا شَاءَ اللَّهُ';
    $('dCount').textContent = '100';
    $('dOf').textContent = 'complete · tap to start again';
    $('dEn').textContent = 'Tasbih complete. May Allah accept it.';
    $('dRing').style.strokeDasharray = '100 100';
  } else {
    $('dAr').textContent = ph.ar;
    $('dCount').textContent = String(tasbih.count);
    $('dOf').textContent = `of ${ph.n}`;
    $('dEn').textContent = `${ph.name} — ${ph.en}`;
    $('dRing').style.strokeDasharray = `${(tasbih.count / ph.n) * 100} 100`;
  }
  $('bead').setAttribute('aria-label', finished ? 'Tasbih complete. Start again' : `${ph.name}, ${tasbih.count} of ${ph.n}. Press to count`);
  $('dTotal').textContent = tasbih.today ? `${tasbih.today.toLocaleString()} today` : 'Tap the circle or press Space';
}

async function countDhikr() {
  if (tasbih.day !== dayKey()) tasbih = { ...tasbih, today: 0, day: dayKey() };
  if (tasbih.phase >= DHIKR.length) {
    tasbih = { ...tasbih, phase: 0, count: 0 };
  } else {
    tasbih.count++;
    tasbih.today++;
    if (tasbih.count >= DHIKR[tasbih.phase].n) {
      tasbih.phase++;
      tasbih.count = 0;
    }
  }
  renderDhikr();
  await chrome.storage.local.set({ tasbih });
}

$('bead').onclick = countDhikr;
$('dReset').onclick = async () => {
  tasbih = { ...tasbih, phase: 0, count: 0 };
  renderDhikr();
  await chrome.storage.local.set({ tasbih });
};

// ---------------------------------------------------------------- clock

function tick() {
  const next = nextPrayer(state.schedule, state.settings);
  if (Date.now() - arcDrawnAt > 30000) render();
  if (!next) { $('countdown').textContent = ''; return; }
  const ms = next.time - Date.now();
  if (ms <= 0) { render(); return; }
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  $('countdown').textContent = `· in ${h ? `${h}h ` : ''}${String(m).padStart(h ? 2 : 1, '0')}m ${String(sec).padStart(2, '0')}s`;
}

async function preview(prayer) {
  await chrome.runtime.sendMessage({ type: 'athan:preview', prayer });
  window.close();
}

$('preview').onclick = () => preview(null);
$('stop').onclick = async () => {
  await chrome.runtime.sendMessage({ type: 'athan:stop' });
  $('stop').hidden = true;
};
$('settings').onclick = () => chrome.runtime.openOptionsPage();
$('timetable').onclick = () => { chrome.tabs.create({ url: 'timetable.html' }); window.close(); };

setInterval(tick, 1000);
loadDhikr().then(load);
