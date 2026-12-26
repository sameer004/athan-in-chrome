import {
  PRAYERS, SOUND_FILES, getSettings, settingsKey, dateParam, getMonth,
  formatTime, nextPrayer, saveSettings, locationLabel, displayName, displayArabic, isFriday, isRamadan, dayKey, setPrayed
} from './lib/prayer.js';
import { eveReminder } from './lib/occasions.js';
import { themeAccent, themeInk } from './lib/theme.js';

const ALARM_PREFIX = 'prayer|';
const REMIND_PREFIX = 'remind|';
const EVE_PREFIX = 'eve|';
const EVE_AFTER_ISHA_MS = 30 * 60 * 1000; // the evening-before reminder comes half an hour after Isha
const LATE_LIMIT_MS = 10 * 60 * 1000; // skip an athan if the computer woke up >10 min after it
const REMIND_LATE_MS = 2 * 60 * 1000;
const PLAY_FALLBACK_MS = 9000; // start audio even if the overlay never reports the stand-up
const SILENT_CARD_MS = 12000; // how long a silent card stays up before it closes itself
const BADGE_WINDOW_MIN = 60;
const RETRY_MIN = 5;

// Same accents as the overlay themes, for the reminder toast.
const ACCENT = { Fajr: '#d7b06a', Dhuhr: '#7fb8ec', Asr: '#e9a35a', Maghrib: '#c9566c', Isha: '#7b84d6' };

// What the card says on special days.
const QUOTE_JUMUAH = ['O you who have believed, when the call is made for prayer on the day of Jumu’ah, hasten to the remembrance of Allah and leave trade.', 'Qur’an 62:9'];
const QUOTE_IFTAR = ['The thirst has gone, the veins are moistened, and the reward is certain, if Allah wills.', 'Dua at iftar · Sunan Abi Dawud 2357'];

// A tab that is a meeting room, or a meeting app that is currently making sound (in a call).
const MEETING_ROOMS = [
  /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/,
  /^https:\/\/([\w-]+\.)?zoom\.us\/(wc|j|s)\//
];
const MEETING_APPS = /^https:\/\/(teams\.microsoft\.com|teams\.live\.com|([\w-]+\.)?zoom\.us)\//;

function ensureAlarms() {
  chrome.alarms.create('refresh', { periodInMinutes: 60 });
}

// ---------------------------------------------------------------- schedule

// Prayer times are fetched a month at a time and kept on the device (getMonth), so the extension
// keeps working offline for weeks and the timetable can show a whole month.
async function findDay(settings, d) {
  const days = await getMonth(settings, d.getFullYear(), d.getMonth() + 1);
  return days.find((x) => x.date === dateParam(d)) || null;
}

async function refresh() {
  const settings = await getSettings();

  if (!settings.location) {
    await clearPrayerAlarms();
    await chrome.storage.local.set({ schedule: null, scheduleError: 'Set your location in Settings.' });
    await updateBadge();
    return { error: 'Set your location in Settings.' };
  }

  const key = settingsKey(settings);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  try {
    const days = await Promise.all([today, tomorrow].map((d) => findDay(settings, d)));
    if (!days[0]) throw new Error('Today is missing from the prayer-times response.');
    const schedule = { key, days: days.filter(Boolean), updatedAt: Date.now() };
    await chrome.storage.local.set({ schedule, scheduleError: null });
    await chrome.alarms.clear('retry');
    await scheduleAlarms(schedule, settings);
    // Fetch next month in the background so a month change never needs the network.
    const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    getMonth(settings, next.getFullYear(), next.getMonth() + 1).catch(() => {});
    return { schedule };
  } catch (e) {
    const error = e?.message || String(e);
    await chrome.storage.local.set({ scheduleError: error });
    chrome.alarms.create('retry', { delayInMinutes: RETRY_MIN });
    // Keep the last schedule usable for whatever is still in the future.
    const { schedule: cached } = await chrome.storage.local.get('schedule');
    if (cached?.key === key) await scheduleAlarms(cached, settings);
    else await clearPrayerAlarms();
    await updateBadge();
    return { error };
  }
}

async function clearPrayerAlarms() {
  const alarms = await chrome.alarms.getAll();
  await Promise.all(alarms
    .filter((a) => [ALARM_PREFIX, REMIND_PREFIX, EVE_PREFIX].some((p) => a.name.startsWith(p)))
    .map((a) => chrome.alarms.clear(a.name)));
}

async function scheduleAlarms(schedule, settings) {
  await clearPrayerAlarms();
  const now = Date.now();
  for (const day of schedule.days) {
    for (const name of PRAYERS) {
      if (!settings.prayers[name]) continue;
      const iso = day.timings[name];
      const when = Date.parse(iso);
      if (when > now + 1000) {
        await chrome.alarms.create(`${ALARM_PREFIX}${name}|${iso}`, { when });
      }
      const remindAt = when - settings.reminder * 60000;
      if (settings.reminder > 0 && remindAt > now + 1000) {
        await chrome.alarms.create(`${REMIND_PREFIX}${name}|${iso}`, { when: remindAt });
      }
    }
  }
  // Tomorrow is Eid, a sunnah fast or the start of Ramadan: say so tonight.
  const [today, tomorrow] = schedule.days;
  if (settings.eveReminders && today && tomorrow && eveReminder(tomorrow, { weekly: settings.sunnahFasts })) {
    const when = Date.parse(today.timings.Isha) + EVE_AFTER_ISHA_MS;
    if (when > now + 1000) await chrome.alarms.create(`${EVE_PREFIX}${tomorrow.date}`, { when });
  }

  const next = nextPrayer(schedule, settings);
  await chrome.action.setTitle({
    title: next
      ? `Salah / Namaz: Prayer Reminder — next: ${displayName(next.name, next.day)} at ${formatTime(next.iso, next.timezone)}`
      : 'Salah / Namaz: Prayer Reminder'
  });
  await updateBadge();
}

// "!" when prayer times are unavailable, otherwise a countdown in the last hour before the next prayer.
// The badge alarm is a one-shot chain rather than a per-minute timer: it sleeps until the countdown
// window opens, then wakes only when the shown minute changes (~60 wakes per prayer instead of 1,440 a day).
async function updateBadge() {
  const [{ schedule, scheduleError }, settings] = await Promise.all([
    chrome.storage.local.get(['schedule', 'scheduleError']), getSettings()
  ]);
  const next = nextPrayer(schedule, settings);
  // A failed refresh only matters once the cached times have run out.
  if (!settings.location || (scheduleError && !next)) {
    await chrome.alarms.clear('badge');
    await chrome.action.setBadgeBackgroundColor({ color: '#c0392b' });
    await chrome.action.setBadgeText({ text: '!' });
    return;
  }
  if (!next || !settings.badgeCountdown) {
    await chrome.alarms.clear('badge');
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const now = Date.now();
  const mins = Math.ceil((next.time - now) / 60000);
  if (mins > BADGE_WINDOW_MIN) {
    await chrome.alarms.create('badge', { when: next.time - BADGE_WINDOW_MIN * 60000 + 500 });
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  // The shown minute drops when (next.time - now) crosses the next whole minute.
  await chrome.alarms.create('badge', { when: Math.max(now + 1000, next.time - (mins - 1) * 60000 + 500) });
  await chrome.action.setBadgeBackgroundColor({ color: themeAccent(settings) });
  await chrome.action.setBadgeTextColor?.({ color: themeInk(settings) });
  await chrome.action.setBadgeText({ text: `${mins}m` });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  ensureAlarms();
  if (reason === 'install') {
    // New installs start with the small corner banner; it can be changed in setup or Settings.
    const { settings: saved } = await chrome.storage.sync.get('settings');
    if (!saved?.athanStyle) await saveSettings({ athanStyle: 'banner' });
    chrome.tabs.create({ url: 'welcome.html' });
  }
  await refresh();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarms();
  refresh();
});

// Reminder minutes, badge and per-prayer alerts take effect without a refetch.
// (Pages that change the location, method or offsets ask for a refresh themselves.)
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'sync' || !changes.settings) return;
  const [{ schedule }, settings] = await Promise.all([chrome.storage.local.get('schedule'), getSettings()]);
  if (schedule && schedule.key === settingsKey(settings)) await scheduleAlarms(schedule, settings);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'refresh' || alarm.name === 'retry') {
    await refresh();
    return;
  }
  if (alarm.name === 'badge') {
    await updateBadge();
    return;
  }
  if (alarm.name.startsWith(EVE_PREFIX)) {
    if (Date.now() - alarm.scheduledTime > 60 * 60 * 1000) return;
    await remindEve(alarm.name.slice(EVE_PREFIX.length));
    return;
  }
  if (alarm.name.startsWith(REMIND_PREFIX)) {
    const [, prayer, iso] = alarm.name.split('|');
    if (Date.now() - alarm.scheduledTime > REMIND_LATE_MS || Date.parse(iso) <= Date.now()) return;
    await remind(prayer, iso);
    return;
  }
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const [, prayer, iso] = alarm.name.split('|');
  if (Date.now() - alarm.scheduledTime > LATE_LIMIT_MS) return;
  await triggerAthan(prayer, iso);
  updateTitleSoon();
});

function updateTitleSoon() {
  setTimeout(async () => {
    const [{ schedule }, settings] = await Promise.all([chrome.storage.local.get('schedule'), getSettings()]);
    if (schedule) await scheduleAlarms(schedule, settings);
  }, 2000);
}

chrome.commands.onCommand.addListener((command) => {
  if (command === 'stop-athan') stopEverything();
  else if (command === 'preview-athan') handlers['athan:preview']({});
});

// ---------------------------------------------------------------- athan

function dayOf(schedule, iso) {
  return schedule?.days?.find((d) => PRAYERS.some((n) => d.timings[n] === iso)) || schedule?.days?.[0];
}

async function inMeeting() {
  const tabs = await chrome.tabs.query({});
  return tabs.some((t) => MEETING_ROOMS.some((r) => r.test(t.url || '')) || (t.audible && MEETING_APPS.test(t.url || '')));
}

function specialQuote(prayer, day) {
  if (prayer === 'Dhuhr' && isFriday(day)) return QUOTE_JUMUAH;
  if (prayer === 'Maghrib' && isRamadan(day)) return QUOTE_IFTAR;
  return null;
}

async function triggerAthan(prayer, iso, { preview = false } = {}) {
  const settings = await getSettings();
  const { schedule } = await chrome.storage.local.get('schedule');
  const id = `${Date.now()}`;
  const day = dayOf(schedule, iso);
  const tz = day?.timezone;
  // A preview of a prayer that is switched off still plays the athan.
  const alert = settings.alerts[prayer] && settings.alerts[prayer] !== 'off' ? settings.alerts[prayer] : 'athan';
  const at = iso || new Date().toISOString();
  const payload = {
    id,
    prayer,
    title: displayName(prayer, day),
    arabic: displayArabic(prayer, day),
    quote: specialQuote(prayer, day),
    iso: at,
    timezone: tz,
    time: formatTime(at, tz),
    hijri: day?.hijri || '',
    times: day ? PRAYERS.map((name) => ({ name, time: formatTime(day.timings[name], tz) })) : [],
    location: locationLabel(settings.location),
    preview,
    stopOnClose: settings.stopOnClose,
    // The word cues were timed to the old recording, so no recording shows them for now.
    words: settings.athanWords && alert === 'athan' && false,
    sound: alert,
    dayKey: dayKey(new Date(at))
  };

  // In a call: no overlay, no sound, no pausing the call's video. The notification can start the athan.
  const silent = alert === 'silent';
  const quiet = !preview && settings.quietInMeetings && (await inMeeting());

  await stopAudio();
  await restoreMutedTabs();
  await setRun({ id, playing: false, dismissed: false, quiet, tabId: null, windowId: null, payload });
  if (quiet) {
    notify(payload, { quiet: !silent });
    return;
  }
  if (settings.pauseMedia && !silent) await pauseAllMedia();

  if (!settings.animation) {
    await startAudio(id);
    notify(payload);
    return;
  }

  const banner = settings.athanStyle === 'banner';
  const shown = (await showInActiveTab(payload, banner)) || (!banner && (await showInWindow(payload)));
  if (!shown) {
    await startAudio(id);
    notify(payload);
    return;
  }

  setTimeout(async () => {
    const run = await getRun();
    if (run?.id === id && !run.playing && !run.dismissed) await startAudio(id);
  }, PLAY_FALLBACK_MS);
}

async function showInActiveTab(payload, banner = false) {
  const file = banner ? 'overlay/banner.js' : 'overlay/overlay.js';
  const api = banner ? '__athanBanner' : '__athanAnime';
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !/^(https?|file):/.test(tab.url || '')) return false;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [file] });
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (name, p) => (window[name] ? window[name].show(p) : false),
      args: [api, payload]
    });
    if (!res?.result) return false;
    await patchRun({ tabId: tab.id });
    return true;
  } catch {
    return false;
  }
}

async function showInWindow(payload) {
  try {
    const url = chrome.runtime.getURL(`athan.html?data=${encodeURIComponent(JSON.stringify(payload))}`);
    const win = await chrome.windows.create({ url, type: 'popup', width: 980, height: 660, focused: true });
    await patchRun({ tabId: win.tabs?.[0]?.id ?? null, windowId: win.id });
    return true;
  } catch {
    return false;
  }
}

// Buttons: play (when kept quiet) or stop (while sound plays), and "Mark as prayed".
async function notify(p, { quiet = false } = {}) {
  const buttons = [];
  if (quiet) buttons.push({ act: 'play', title: p.sound === 'tone' ? 'Play tone' : 'Play athan' });
  else if (p.sound !== 'silent') buttons.push({ act: 'stop', title: p.sound === 'tone' ? 'Stop' : 'Stop athan' });
  if (!p.preview) buttons.push({ act: 'prayed', title: 'Mark as prayed' });
  await patchRun({ buttons: buttons.map((b) => b.act) });
  chrome.notifications.create('athan', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: `It's time for ${p.title || p.prayer} ${p.arabic}`,
    message: quiet ? `${p.time} · Kept quiet because a meeting is open` : `${p.time} · ${p.location}`,
    buttons: buttons.map(({ title }) => ({ title })),
    priority: 2
  });
}

chrome.notifications.onButtonClicked.addListener(async (id, index) => {
  if (id !== 'athan') return;
  const run = await getRun();
  const act = run?.buttons?.[index];
  if (act === 'play' && !run.playing && !run.dismissed) {
    await startAudio(run.id);
    notify(run.payload);
  } else if (act === 'prayed') {
    await setPrayed(run.payload.dayKey, run.payload.prayer, true);
    chrome.notifications.clear('athan');
  } else {
    stopEverything();
  }
});

// ---------------------------------------------------------------- reminders

async function remind(prayer, iso) {
  const { schedule } = await chrome.storage.local.get('schedule');
  const day = dayOf(schedule, iso);
  const mins = Math.max(1, Math.round((Date.parse(iso) - Date.now()) / 60000));
  const inMins = `in ${mins} minute${mins === 1 ? '' : 's'}`;
  // Ramadan turns the Fajr and Maghrib reminders into suhoor and iftar ones.
  let title = `${displayName(prayer, day)} ${inMins}`;
  if (isRamadan(day) && prayer === 'Fajr') title = `Suhoor ends ${inMins}`;
  if (isRamadan(day) && prayer === 'Maghrib') title = `Iftar ${inMins}`;
  const time = formatTime(iso, day?.timezone);
  const info = {
    title,
    sub: `at ${time}`,
    arabic: displayArabic(prayer, day),
    accent: ACCENT[prayer] || ACCENT.Isha
  };
  if (!(await inMeeting()) && (await toastInActiveTab(info))) return;
  chrome.notifications.create(`remind|${prayer}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message: `${time} · ${info.arabic}`,
    priority: 1
  });
}

// The evening before Eid, a sunnah fast or Ramadan.
async function remindEve(date) {
  const [{ schedule }, settings] = await Promise.all([chrome.storage.local.get('schedule'), getSettings()]);
  const tomorrow = schedule?.days?.find((d) => d.date === date);
  const eve = tomorrow && eveReminder(tomorrow, { weekly: settings.sunnahFasts });
  if (!eve) return;
  const suhoor = `Suhoor ends at Fajr, ${formatTime(tomorrow.timings.Fajr, tomorrow.timezone)}`;
  const info = {
    title: eve.title,
    sub: eve.fast ? `${eve.note} · ${suhoor}` : eve.note,
    arabic: '☾',
    accent: ACCENT.Fajr,
    long: true
  };
  if (!(await inMeeting()) && (await toastInActiveTab(info))) return;
  chrome.notifications.create(`eve|${date}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: eve.title,
    message: info.sub,
    priority: 1
  });
}

async function toastInActiveTab(info) {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !/^(https?|file):/.test(tab.url || '')) return false;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showReminderToast, args: [info] });
    return true;
  } catch {
    return false;
  }
}

// Runs inside the page: a small glass toast in the top-right corner that slides away on its own.
function showReminderToast(info) {
  document.querySelector('athan-anime-toast')?.remove();
  const host = document.createElement('athan-anime-toast');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .t { position: fixed; top: 20px; right: 20px; z-index: 2147483647; display: flex; align-items: center; gap: 14px;
        padding: 14px 16px 14px 18px; border-radius: 18px; color: #eef0ff; background: rgba(14, 19, 48, .82);
        border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(16px) saturate(1.2);
        box-shadow: 0 18px 40px -12px rgba(0,0,0,.5); font: 14px/1.35 "Segoe UI", system-ui, -apple-system, sans-serif;
        opacity: 0; transform: translateY(-14px); transition: opacity .45s ease, transform .55s cubic-bezier(.16,1,.3,1); }
      .t.in { opacity: 1; transform: none; }
      .dot { position: relative; width: 10px; height: 10px; border-radius: 50%; background: var(--a); flex: none; }
      .dot::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; border: 1.5px solid var(--a);
        animation: ping 2s cubic-bezier(.2,.6,.3,1) infinite; }
      @keyframes ping { from { transform: scale(.5); opacity: .9 } to { transform: scale(2); opacity: 0 } }
      b { display: block; font-weight: 600; font-size: 15px; }
      span { color: rgba(238,240,255,.7); display: block; max-width: 340px; }
      .ar { font: 22px "Amiri", "Noto Naskh Arabic", "Traditional Arabic", serif; color: var(--a); }
      button { all: unset; cursor: pointer; padding: 2px 6px; border-radius: 8px; color: rgba(238,240,255,.6); font-size: 18px; }
      button:hover { color: #fff; background: rgba(255,255,255,.1); }
      @media (prefers-reduced-motion: reduce) { .t { transition: opacity .2s } .dot::after { animation: none } }
    </style>
    <div class="t" role="status"><i class="dot"></i><div><b></b><span></span></div><div class="ar" lang="ar"></div>
      <button aria-label="Dismiss">×</button></div>`;
  const t = root.querySelector('.t');
  t.style.setProperty('--a', info.accent);
  root.querySelector('b').textContent = info.title;
  root.querySelector('span').textContent = info.sub;
  root.querySelector('.ar').textContent = info.arabic;
  document.documentElement.append(host);
  const close = () => {
    t.classList.remove('in');
    setTimeout(() => host.remove(), 500);
  };
  root.querySelector('button').onclick = close;
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('in')));
  setTimeout(close, info.long ? 20000 : 10000);
}

async function getRun() {
  return (await chrome.storage.session.get('athan')).athan || null;
}
async function setRun(run) {
  await chrome.storage.session.set({ athan: run });
}
async function patchRun(patch) {
  const run = await getRun();
  if (run) await setRun({ ...run, ...patch });
}

async function sendToOverlay(msg) {
  const run = await getRun();
  if (run?.tabId != null) chrome.tabs.sendMessage(run.tabId, msg).catch(() => {});
}

// ---------------------------------------------------------------- other tabs' media

// Runs inside each page frame: pauses every playing <video>/<audio>, including ones in open shadow roots.
function pauseMediaInPage() {
  const visit = (root) => {
    for (const m of root.querySelectorAll('video, audio')) if (!m.paused) m.pause();
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) visit(el.shadowRoot);
  };
  visit(document);
}

async function pauseAllMedia() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs
    .filter((t) => !t.discarded && /^(https?|file):/.test(t.url || ''))
    .map((t) => chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, func: pauseMediaInPage }).catch(() => {})));
}

// Sound that can't be paused (Web Audio, detached audio elements) is muted until the athan ends.
async function muteAudibleTabs() {
  const tabs = await chrome.tabs.query({ audible: true });
  const muted = [];
  for (const t of tabs) {
    if (t.mutedInfo?.muted) continue;
    try {
      await chrome.tabs.update(t.id, { muted: true });
      muted.push(t.id);
    } catch { /* tab closed meanwhile */ }
  }
  await patchRun({ mutedTabs: muted });
}

async function restoreMutedTabs() {
  const run = await getRun();
  if (!run?.mutedTabs?.length) return;
  await Promise.all(run.mutedTabs.map((id) => chrome.tabs.update(id, { muted: false }).catch(() => {})));
  await patchRun({ mutedTabs: [] });
}

async function stopEverything() {
  await patchRun({ dismissed: true, playing: false });
  await stopAudio();
  await restoreMutedTabs();
  await sendToOverlay({ type: 'athan:close' });
  chrome.notifications.clear('athan');
}

// ---------------------------------------------------------------- audio (offscreen document)

let creatingOffscreen = null;

async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return contexts.length > 0;
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  creatingOffscreen ||= chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'Play the athan when a prayer time is reached.'
  }).finally(() => { creatingOffscreen = null; });
  await creatingOffscreen;
}

async function startAudio(id) {
  const run = await getRun();
  if (!run || run.id !== id || run.playing || run.dismissed) return;
  const sound = run.payload?.sound || 'athan';

  // A silent card has nothing to play: it stays up for a moment, then closes like a finished athan.
  if (sound === 'silent') {
    setTimeout(async () => {
      const r = await getRun();
      if (r?.id === id && !r.dismissed) await sendToOverlay({ type: 'athan:finished' });
    }, SILENT_CARD_MS);
    return;
  }

  await patchRun({ playing: true });
  const { volume, pauseMedia, athanSeconds } = await getSettings();
  if (pauseMedia && !run.quiet) {
    await pauseAllMedia(); // catches anything started while the card was turning
    await muteAudibleTabs();
  }
  await ensureOffscreen();
  await chrome.runtime.sendMessage({
    target: 'offscreen', type: 'play', volume,
    src: SOUND_FILES[sound === 'athan' && run.payload?.prayer === 'Fajr' ? 'athanFajr' : sound] || SOUND_FILES.athan,
    limit: sound === 'tone' ? 0 : athanSeconds
  });
}

async function stopAudio() {
  if (await hasOffscreen()) await chrome.offscreen.closeDocument().catch(() => {});
}

// ---------------------------------------------------------------- messages

const handlers = {
  'athan:play': async ({ id }) => { await startAudio(id); return { ok: true }; },
  // Sent by the offscreen document once sound is actually coming out, so the card's words stay in time.
  'athan:started': async () => { await sendToOverlay({ type: 'athan:playing' }); return { ok: true }; },
  'athan:prayed': async () => {
    const run = await getRun();
    if (run?.payload) await setPrayed(run.payload.dayKey, run.payload.prayer, true);
    return { ok: true };
  },
  'athan:stop': async () => { await stopEverything(); return { ok: true }; },
  'athan:dismiss': async () => {
    // Overlay hidden but athan keeps playing.
    await patchRun({ tabId: null, windowId: null });
    return { ok: true };
  },
  'athan:ended': async () => {
    await patchRun({ playing: false });
    await sendToOverlay({ type: 'athan:finished' });
    await stopAudio();
    await restoreMutedTabs();
    return { ok: true };
  },
  'athan:status': async () => ({ run: await getRun() }),
  'athan:refresh': () => refresh(),
  // A whole month for the timetable, served from the cache when possible.
  'athan:month': async ({ year, month }) => {
    const settings = await getSettings();
    if (!settings.location) return { error: 'Set your location in Settings.' };
    return { days: await getMonth(settings, year, month) };
  },
  'athan:preview': async ({ prayer }) => {
    const [{ schedule }, settings] = await Promise.all([chrome.storage.local.get('schedule'), getSettings()]);
    const name = prayer || nextPrayer(schedule, settings)?.name || 'Isha';
    const iso = schedule?.days?.[0]?.timings?.[name];
    triggerAthan(name, iso, { preview: true });
    return { ok: true };
  }
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === 'offscreen') return false;
  const handler = handlers[msg?.type];
  if (!handler) return false;
  Promise.resolve(handler(msg, sender)).then(sendResponse, (e) => sendResponse({ error: e?.message || String(e) }));
  return true;
});
