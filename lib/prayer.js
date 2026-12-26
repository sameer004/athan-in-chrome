// Shared prayer-time helpers used by the service worker, popup, options, timetable and welcome pages.

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

// Every timing kept from the Aladhan response (Imsak / Lastthird are shown, never announced).
const TIMINGS = ['Imsak', 'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Midnight', 'Lastthird'];

export const ARABIC = {
  Imsak: 'الإمساك',
  Fajr: 'الفجر',
  Sunrise: 'الشروق',
  Dhuhr: 'الظهر',
  Jumuah: 'الجمعة',
  Asr: 'العصر',
  Maghrib: 'المغرب',
  Isha: 'العشاء',
  Lastthird: 'الثلث الأخير'
};

// Aladhan calculation method ids.
export const METHODS = [
  { id: 'auto', name: 'Auto (Aladhan picks for your location)' },
  { id: '2', name: 'ISNA — Islamic Society of North America' },
  { id: '3', name: 'MWL — Muslim World League' },
  { id: '4', name: 'Umm al-Qura University, Makkah' },
  { id: '5', name: 'Egyptian General Authority of Survey' },
  { id: '1', name: 'University of Islamic Sciences, Karachi' },
  { id: '15', name: 'Moonsighting Committee Worldwide' },
  { id: '8', name: 'Gulf Region' },
  { id: '16', name: 'Dubai' },
  { id: '9', name: 'Kuwait' },
  { id: '10', name: 'Qatar' },
  { id: '11', name: 'Majlis Ugama Islam Singapura' },
  { id: '17', name: 'JAKIM, Malaysia' },
  { id: '20', name: 'KEMENAG, Indonesia' },
  { id: '12', name: 'UOIF, France' },
  { id: '13', name: 'Diyanet İşleri Başkanlığı, Turkey' },
  { id: '14', name: 'Spiritual Administration of Muslims of Russia' },
  { id: '18', name: 'Tunisia' },
  { id: '19', name: 'Algeria' },
  { id: '21', name: 'Morocco' },
  { id: '22', name: 'Comunidade Islâmica de Lisboa, Portugal' },
  { id: '23', name: 'Ministry of Awqaf, Jordan' },
  { id: '7', name: 'Institute of Geophysics, University of Tehran' },
  { id: '0', name: 'Shia Ithna-Ashari (Jafari)' }
];

export const SOUND_FILES = { athan: 'assets/Adhan4.m4a', athanFajr: 'assets/AdhanFajr.m4a', tone: 'assets/tone.wav' };

// How each prayer is announced.
export const ALERTS = [
  { id: 'athan', name: 'Athan' },
  { id: 'tone', name: 'Gentle tone' },
  { id: 'silent', name: 'Silent card' },
  { id: 'off', name: 'Off' }
];

export const DEFAULT_SETTINGS = {
  location: null, // { mode: 'auto' | 'city', lat, lng, city, country, label }
  method: 'auto',
  school: 0, // Asr: 0 = Standard (Shafi/Maliki/Hanbali), 1 = Hanafi
  alerts: { Fajr: 'athan', Dhuhr: 'athan', Asr: 'athan', Maghrib: 'athan', Isha: 'athan' },
  offsets: { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 }, // minutes added to the calculated time
  volume: 0.85,
  athanSeconds: 0, // play only the first N seconds of the athan, 0 = all of it
  animation: true, // false = notification only
  athanStyle: 'full', // 'full' page card | 'banner' corner popup (when animation is on)
  stopOnClose: true,
  pauseMedia: true,
  athanWords: true, // show the words of the athan on the card while it plays
  quietInMeetings: true, // notification only while a Meet / Zoom / Teams call is open
  reminder: 10, // minutes before each prayer, 0 = off
  badgeCountdown: true, // "12m" on the toolbar icon in the last hour
  eveReminders: true, // the evening before Eid, Arafah, Ashura, Ramadan
  sunnahFasts: false, // also Mondays, Thursdays and the white days (popup, timetable, evening reminder)
  theme: 'classic', // 'classic' | 'blue' | 'pink' | 'custom' (lib/theme.js)
  accent: '#e9c46a', // the custom theme's colour
  timeSky: true // the popup's sky follows the time of day instead of the theme
};

export async function getSettings() {
  const { settings: saved } = await chrome.storage.sync.get('settings');
  const s = saved || {};
  // Before 1.1 each prayer was on/off with one sound for all; carry that over.
  const legacy = s.alerts ? {} : Object.fromEntries(PRAYERS.map((n) => [n, s.prayers?.[n] === false ? 'off' : (s.sound || 'athan')]));
  const settings = {
    ...DEFAULT_SETTINGS,
    ...s,
    alerts: { ...DEFAULT_SETTINGS.alerts, ...legacy, ...(s.alerts || {}) },
    offsets: { ...DEFAULT_SETTINGS.offsets, ...(s.offsets || {}) }
  };
  delete settings.sound;
  // Derived: which prayers are announced at all.
  settings.prayers = Object.fromEntries(PRAYERS.map((n) => [n, settings.alerts[n] !== 'off']));
  return settings;
}

export async function saveSettings(patch) {
  const { prayers, ...current } = await getSettings();
  const next = { ...current, ...patch };
  delete next.prayers;
  await chrome.storage.sync.set({ settings: next });
  return getSettings();
}

// Identifies which inputs a cached calendar was fetched for.
export function settingsKey(s) {
  const loc = s.location || {};
  return JSON.stringify([loc.mode, loc.lat, loc.lng, loc.city, loc.country, s.method, s.school, PRAYERS.map((n) => s.offsets?.[n] || 0)]);
}

export function dateParam(d) {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${d.getFullYear()}`;
}

export const monthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`;

// Turns an Aladhan timing into an ISO string. With iso8601=true the API already
// returns ISO; the "HH:MM (TZ)" branch is only a fallback.
function toIso(value, date) {
  if (/^\d{4}-\d{2}-\d{2}T/.test(value || '')) return value;
  const m = /^(\d{1,2}):(\d{2})/.exec(value || '');
  if (!m) return null;
  const [dd, mm, yyyy] = date.split('-').map(Number);
  return new Date(yyyy, mm - 1, dd, +m[1], +m[2]).toISOString();
}

function toDay({ timings, date, meta }) {
  const out = {};
  for (const name of TIMINGS) out[name] = toIso(timings[name], date.gregorian.date);
  const h = date.hijri;
  return {
    date: date.gregorian.date, // DD-MM-YYYY, same format as dateParam()
    weekday: date.gregorian.weekday?.en || '',
    timings: out,
    timezone: meta?.timezone,
    methodName: meta?.method?.name,
    hijri: h ? `${h.day} ${h.month?.en} ${h.year} AH` : '',
    hijriAr: h ? `${h.day} ${h.month?.ar} ${h.year}` : '',
    hijriDay: Number(h?.day) || 0,
    hijriMonth: Number(h?.month?.number) || 0,
    hijriMonthName: h?.month?.en || '',
    hijriYear: Number(h?.year) || 0
  };
}

// One Gregorian month of prayer times. Coordinates are used whenever we have them; older
// city settings without coordinates fall back to Aladhan's own city lookup.
export async function fetchMonth(settings, year, month) {
  const loc = settings.location;
  if (!loc) throw new Error('No location set');

  // tune: Imsak,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Sunset,Isha,Midnight
  const o = settings.offsets || {};
  const tune = [0, o.Fajr, 0, o.Dhuhr, o.Asr, o.Maghrib, 0, o.Isha, 0].map((v) => Number(v) || 0).join(',');
  const params = new URLSearchParams({ school: String(settings.school), iso8601: 'true', tune });
  if (settings.method !== 'auto') params.set('method', String(settings.method));

  let url;
  if (loc.lat != null && loc.lng != null) {
    params.set('latitude', String(loc.lat));
    params.set('longitude', String(loc.lng));
    url = `https://api.aladhan.com/v1/calendar/${year}/${month}?${params}`;
  } else {
    params.set('city', loc.city);
    params.set('country', loc.country || '');
    url = `https://api.aladhan.com/v1/calendarByCity/${year}/${month}?${params}`;
  }

  let res;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('Can’t reach the prayer-times service. Check your connection.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.code !== 200 || !Array.isArray(body.data)) {
    const detail = typeof body?.data === 'string' ? body.data : `HTTP ${res.status}`;
    throw new Error(`Prayer times unavailable: ${detail}`);
  }
  return body.data.map(toDay);
}

// A month of prayer times from the on-device cache, fetched when missing. Shared by the service
// worker and the pages, so a page never depends on the worker being awake (or up to date).
export async function getMonth(settings, year, month) {
  const key = settingsKey(settings);
  const mk = monthKey(year, month);
  const { calendar } = await chrome.storage.local.get('calendar');
  if (calendar?.key === key && calendar.months[mk]) return calendar.months[mk];

  const days = await fetchMonth(settings, year, month);
  const { calendar: latest } = await chrome.storage.local.get('calendar');
  const months = latest?.key === key ? latest.months : {};
  months[mk] = days;
  // Keep from last month onwards (the timetable can still look further back; it just refetches).
  const prev = new Date();
  prev.setDate(1);
  prev.setMonth(prev.getMonth() - 1);
  const oldest = monthKey(prev.getFullYear(), prev.getMonth() + 1);
  for (const k of Object.keys(months)) if (k < oldest) delete months[k];
  await chrome.storage.local.set({ calendar: { key, months } });
  return days;
}

export function formatTime(iso, timeZone) {
  if (!iso) return '--:--';
  const opts = { hour: 'numeric', minute: '2-digit' };
  try {
    return new Intl.DateTimeFormat(undefined, { ...opts, timeZone }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat(undefined, opts).format(new Date(iso));
  }
}

// The next enabled prayer across the cached days, or null.
export function nextPrayer(schedule, settings, now = Date.now()) {
  for (const day of schedule?.days || []) {
    for (const name of PRAYERS) {
      if (settings && !settings.prayers[name]) continue;
      const t = Date.parse(day.timings[name]);
      if (t > now) return { name, iso: day.timings[name], time: t, timezone: day.timezone, day };
    }
  }
  return null;
}

// ---------------------------------------------------------------- the day's character

export const isFriday = (day) => day?.weekday === 'Friday';
export const isRamadan = (day) => day?.hijriMonth === 9;

// "Jumu'ah" for Friday's Dhuhr, otherwise the prayer's own name.
export function displayName(name, day) {
  return name === 'Dhuhr' && isFriday(day) ? 'Jumu’ah' : name;
}
export function displayArabic(name, day) {
  return name === 'Dhuhr' && isFriday(day) ? ARABIC.Jumuah : ARABIC[name] || '';
}

// ---------------------------------------------------------------- qibla

const KAABA = { lat: 21.422487, lng: 39.826206 };
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// Initial great-circle bearing to the Kaaba (degrees clockwise from true north) and the distance in km.
export function qibla(lat, lng) {
  const φ1 = rad(lat), φ2 = rad(KAABA.lat), Δλ = rad(KAABA.lng - lng);
  const bearing = (deg(Math.atan2(Math.sin(Δλ), Math.cos(φ1) * Math.tan(φ2) - Math.sin(φ1) * Math.cos(Δλ))) + 360) % 360;
  const a = Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(a));
  return { bearing, km };
}

// The sun's azimuth (degrees from true north) and altitude right now: NOAA's simplified solar position.
export function sunPosition(lat, lng, date = new Date()) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = rad((357.528 + 0.9856003 * n) % 360);
  const λ = rad(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
  const ε = rad(23.439 - 0.0000004 * n);
  const δ = Math.asin(Math.sin(ε) * Math.sin(λ));
  const α = Math.atan2(Math.cos(ε) * Math.sin(λ), Math.cos(λ));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const H = rad(((gmst * 15 + lng) % 360)) - α;
  const φ = rad(lat);
  const alt = Math.asin(Math.sin(φ) * Math.sin(δ) + Math.cos(φ) * Math.cos(δ) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(δ) * Math.cos(φ) - Math.sin(φ) * Math.cos(H));
  return { azimuth: (deg(az) + 360) % 360, altitude: deg(alt) };
}

export function compassPoint(bearing) {
  const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return points[Math.round(bearing / 22.5) % 16];
}

// ---------------------------------------------------------------- places

// City search (Open-Meteo geocoding: free, keyless). Returns [{ label, city, country, lat, lng, timezone }].
export async function searchPlaces(query, { count = 6 } = {}) {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ name: q, count: String(count), language: navigator.language?.slice(0, 2) || 'en', format: 'json' });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
  if (!res.ok) throw new Error(`City search failed (HTTP ${res.status})`);
  const body = await res.json();
  return (body.results || []).map((r) => ({
    city: r.name,
    country: r.country || '',
    region: r.admin1 && r.admin1 !== r.name ? r.admin1 : '',
    lat: r.latitude,
    lng: r.longitude,
    timezone: r.timezone,
    label: [r.name, r.admin1 && r.admin1 !== r.name ? r.admin1 : '', r.country].filter(Boolean).join(', ')
  }));
}

// ---------------------------------------------------------------- prayer tracker

// Prayers marked as prayed live in sync storage as { 'YYYY-MM-DD': bitmask over PRAYERS }.
export const ALL_PRAYED = (1 << PRAYERS.length) - 1;
const TRACK_DAYS = 120;

export function dayKey(d = new Date()) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export async function getPrayed() {
  const { prayed } = await chrome.storage.sync.get('prayed');
  return prayed || {};
}

export async function setPrayed(key, name, on) {
  const prayed = await getPrayed();
  const bit = 1 << PRAYERS.indexOf(name);
  const mask = on ? (prayed[key] || 0) | bit : (prayed[key] || 0) & ~bit;
  if (mask) prayed[key] = mask; else delete prayed[key];
  const cutoff = dayKey(new Date(Date.now() - TRACK_DAYS * 86400000));
  for (const k of Object.keys(prayed)) if (k < cutoff) delete prayed[k];
  await chrome.storage.sync.set({ prayed });
  return prayed;
}

export const countBits = (mask) => PRAYERS.filter((_, i) => mask & (1 << i)).length;

// Consecutive days with all five prayed, ending today (or yesterday while today is still in progress).
export function streak(prayed, from = new Date()) {
  const d = new Date(from);
  if (prayed[dayKey(d)] !== ALL_PRAYED) d.setDate(d.getDate() - 1);
  let n = 0;
  while (prayed[dayKey(d)] === ALL_PRAYED) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function locationLabel(loc) {
  if (!loc) return 'Location not set';
  if (loc.label) return loc.label;
  if (loc.mode === 'city') return [loc.city, loc.country].filter(Boolean).join(', ');
  return `${(+loc.lat).toFixed(3)}, ${(+loc.lng).toFixed(3)}`;
}
