import { PRAYERS, getSettings, getMonth, formatTime, locationLabel, dateParam, isFriday, isRamadan, displayName } from './lib/prayer.js';
import { notable } from './lib/occasions.js';
import { applyTheme, watchTheme } from './lib/theme.js';

const $ = (id) => document.getElementById(id);
const COLS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
// ?m=YYYY-MM opens a given month.
const asked = /^(\d{4})-(\d{2})$/.exec(new URLSearchParams(location.search).get('m') || '');
let view = asked ? new Date(+asked[1], +asked[2] - 1, 1) : new Date();
view.setDate(1);
let days = [];
let settings;

const monthName = (d) => new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(d);

let loading = 0;

async function load() {
  const mine = ++loading;
  $('error').hidden = true;
  $('title').textContent = monthName(view);
  $('sub').textContent = locationLabel(settings.location);
  document.title = `${monthName(view)} · Prayer timetable`;
  document.body.classList.add('loading');
  try {
    const result = await getMonth(settings, view.getFullYear(), view.getMonth() + 1);
    if (mine !== loading) return;
    days = result;
    render();
  } catch (e) {
    if (mine !== loading) return;
    days = [];
    $('table').tBodies[0].textContent = '';
    $('table').parentElement.hidden = true;
    $('highlights').hidden = true;
    $('banner').hidden = true;
    $('foot').textContent = '';
    $('error').hidden = false;
    $('error').textContent = `${e?.message || 'Couldn’t load prayer times.'} Months you've opened before still work offline.`;
  } finally {
    if (mine === loading) document.body.classList.remove('loading');
  }
}

function render() {
  const tz = days[0]?.timezone;
  $('sub').textContent = `${locationLabel(settings.location)} · ${days[0]?.methodName || 'Aladhan'}${tz ? ` · ${tz}` : ''}`;
  const highlights = [];
  $('table').parentElement.hidden = false;
  const body = $('table').tBodies[0];
  body.textContent = '';
  const todayKey = dateParam(new Date());
  const now = Date.now();
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  let ramadanDays = 0;

  for (const day of days) {
    const [dd, mm, yyyy] = day.date.split('-').map(Number);
    const date = new Date(yyyy, mm - 1, dd);
    const tr = body.insertRow();
    tr.className = [
      day.date === todayKey && 'today',
      Date.parse(day.timings.Isha) < now && day.date !== todayKey && 'past',
      isFriday(day) && 'fri',
      isRamadan(day) && 'ram'
    ].filter(Boolean).join(' ');
    if (isRamadan(day)) ramadanDays++;

    const d = tr.insertCell();
    d.className = 'date';
    const b = document.createElement('b');
    b.textContent = dd;
    const w = document.createElement('span');
    w.textContent = dayFmt.format(date);
    d.append(b, w);

    const h = tr.insertCell();
    h.className = 'hij';
    h.textContent = day.hijriDay ? `${day.hijriDay} ${day.hijriMonthName}` : day.hijri;
    // Occasions and (if wanted) sunnah fasts, as small tags under the Hijri date.
    for (const o of notable(day, { weekly: settings.sunnahFasts }).filter((x) => x.kind !== 'friday')) {
      const tag = document.createElement('span');
      tag.className = `occ ${o.kind}`;
      tag.textContent = o.kind === 'fast' && o.id !== 'weekday' ? `Fast · ${o.name}` : o.name;
      tag.title = o.note;
      h.append(tag);
      if (o.weekly || o.id === 'oddnight') continue;
      // Consecutive days of one occasion (the days of Tashreeq) become one range.
      const last = highlights[highlights.length - 1];
      if (last?.o.id === o.id && last.lastDay === dd - 1) {
        last.lastDay = dd;
        last.end = date;
      } else {
        highlights.push({ o, date, lastDay: dd });
      }
    }

    for (const name of COLS) {
      const c = tr.insertCell();
      if (name === 'Sunrise') c.className = 'dim';
      if (name === 'Dhuhr' && isFriday(day)) {
        const j = document.createElement('span');
        j.className = 'jum';
        j.textContent = 'Jumu’ah';
        c.append(j);
      }
      c.append(formatTime(day.timings[name], day.timezone));
    }
  }

  // This month at a glance.
  const hl = $('highlights');
  hl.textContent = '';
  hl.hidden = !highlights.length;
  const short = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  for (const { o, date, end } of highlights) {
    const chip = document.createElement('div');
    chip.className = `chip ${o.kind}`;
    const b = document.createElement('b');
    b.textContent = o.name;
    const s = document.createElement('span');
    const when = end ? new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).formatRange(date, end) : short.format(date);
    s.textContent = `${when} · ${o.note}`;
    chip.append(b, s);
    hl.append(chip);
  }

  $('banner').hidden = !ramadanDays;
  if (ramadanDays) {
    $('banner').textContent = `☾ Ramadan Mubarak — ${ramadanDays} day${ramadanDays === 1 ? '' : 's'} of Ramadan this month. Fajr marks the end of suhoor and Maghrib is iftar.`;
  }
  const hijriSpan = [days[0], days[days.length - 1]].map((x) => `${x.hijriMonthName} ${x.hijriYear}`);
  $('foot').textContent = `${hijriSpan[0] === hijriSpan[1] ? hijriSpan[0] : hijriSpan.join(' – ')} AH · Times from Aladhan.com${
    PRAYERS.some((n) => settings.offsets[n]) ? ' · includes your minute adjustments' : ''}. Hijri dates are calculated and may differ by a day from local moon sighting.`;}

// ---------------------------------------------------------------- calendar export

const icsDate = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

function downloadIcs() {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Salah / Namaz: Prayer Reminder//Prayer times//EN', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${icsText(`Prayer times · ${locationLabel(settings.location)}`)}`
  ];
  const stamp = icsDate(new Date().toISOString());
  for (const day of days) {
    for (const name of PRAYERS) {
      if (!settings.prayers[name] || !day.timings[name]) continue;
      const title = `${displayName(name, day)} prayer`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${day.date}-${name}@athan-in-chrome`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${icsDate(day.timings[name])}`,
        'DURATION:PT20M',
        `SUMMARY:${icsText(title)}`,
        `DESCRIPTION:${icsText(`${day.hijri} · ${locationLabel(settings.location)}`)}`,
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      );
    }
  }
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `prayer-times-${view.getFullYear()}-${String(view.getMonth() + 1).padStart(2, '0')}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- controls

const shift = (n) => {
  view = new Date(view.getFullYear(), view.getMonth() + n, 1);
  load();
};
$('prev').onclick = () => shift(-1);
$('next').onclick = () => shift(1);
$('now').onclick = () => { view = new Date(); view.setDate(1); load(); };
$('print').onclick = () => window.print();
$('ics').onclick = () => days.length && downloadIcs();
document.addEventListener('keydown', (e) => {
  if (e.target.closest('button') && (e.key === 'Enter' || e.key === ' ')) return;
  if (e.key === 'ArrowLeft') shift(-1);
  if (e.key === 'ArrowRight') shift(1);
});

(async () => {
  settings = await getSettings();
  applyTheme(settings);
  watchTheme();
  if (!settings.location) {
    $('error').hidden = false;
    $('error').textContent = 'Set your location in Settings first.';
    return;
  }
  load();
})();
