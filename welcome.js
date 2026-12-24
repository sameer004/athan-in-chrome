import { PRAYERS, SOUND_FILES, getSettings, saveSettings, formatTime, locationLabel, nextPrayer, displayName } from './lib/prayer.js';
import { attachPlaceSearch } from './lib/place-search.js';
import { applyTheme, watchTheme } from './lib/theme.js';

const $ = (id) => document.getElementById(id);
const steps = [...document.querySelectorAll('.step')];
const dots = [...document.querySelectorAll('.dots li')];
let audio = null;

function go(n) {
  stopAudio();
  steps.forEach((s, i) => { s.hidden = i !== n; });
  dots.forEach((d, i) => {
    d.classList.toggle('on', i === n);
    d.classList.toggle('past', i < n);
  });
  steps[n].querySelector('button.primary:not(:disabled), input, button')?.focus({ preventScroll: true });
  if (n === 3) finishSetup();
}
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(Number(b.dataset.go)); });

// ---------------------------------------------------------------- location

function status(text, kind = '') {
  $('locStatus').textContent = text;
  $('locStatus').className = `status ${kind}`;
}

async function useLocation(location) {
  status('Fetching today’s prayer times…');
  $('locNext').disabled = true;
  await saveSettings({ location });
  const res = await chrome.runtime.sendMessage({ type: 'athan:refresh' });
  if (res?.error) {
    status(res.error, 'err');
    $('times').hidden = true;
    return;
  }
  const day = res.schedule.days[0];
  if (location.mode === 'auto' && day.timezone) {
    await saveSettings({ location: { ...location, label: `${(+location.lat).toFixed(3)}, ${(+location.lng).toFixed(3)} · ${day.timezone}` } });
  }
  const settings = await getSettings();
  status(`${locationLabel(settings.location)} · ${day.methodName || 'Aladhan'}`, 'ok');
  const list = $('times');
  list.textContent = '';
  for (const name of ['Fajr', 'Sunrise', ...PRAYERS.slice(1)]) {
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = displayName(name, day);
    const s = document.createElement('span');
    s.textContent = formatTime(day.timings[name], day.timezone);
    li.append(b, s);
    list.append(li);
  }
  list.hidden = false;
  $('locNext').disabled = false;
}

$('detect').onclick = () => {
  status('Waiting for your location…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => useLocation({ mode: 'auto', lat: coords.latitude, lng: coords.longitude }),
    (err) => status(`Couldn’t detect your location (${err.message}). Search for your city instead.`, 'err'),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
  );
};

attachPlaceSearch($('city'), $('citySuggest'), (loc) => useLocation(loc));

// ---------------------------------------------------------------- sound

const STYLES = {
  full: { alert: 'athan', athanSeconds: 0 },
  short: { alert: 'athan', athanSeconds: 30 },
  tone: { alert: 'tone', athanSeconds: 0 },
  silent: { alert: 'silent', athanSeconds: 0 }
};
const style = () => document.querySelector('input[name="style"]:checked')?.value || 'full';

// Only a style picked here overwrites the per-prayer alerts (someone revisiting the guide may have
// set each prayer differently in Settings).
async function saveStyle() {
  const s = STYLES[style()];
  await saveSettings({ alerts: Object.fromEntries(PRAYERS.map((n) => [n, s.alert])), athanSeconds: s.athanSeconds });
}

function stopAudio() {
  audio?.pause();
  audio = null;
  $('hear').textContent = '▶ Hear it';
}

$('hear').onclick = () => {
  if (audio) return stopAudio();
  const s = STYLES[style()];
  if (s.alert === 'silent') return;
  const a = (audio = new Audio(SOUND_FILES[s.alert]));
  a.volume = 0.85;
  a.play();
  a.onended = stopAudio;
  // Preview a short athan as 12 seconds so nobody waits half a minute.
  a.ontimeupdate = () => {
    const limit = style() === 'full' || style() === 'short' ? 12 : 0;
    if (audio !== a || !limit) return;
    const left = limit - a.currentTime;
    if (left <= 0) stopAudio();
    else if (left < 2) a.volume = 0.85 * (left / 2);
  };
  $('hear').textContent = '■ Stop';
};
document.querySelectorAll('input[name="style"]').forEach((r) => {
  r.onchange = () => {
    stopAudio();
    $('hear').disabled = r.value === 'silent';
    saveStyle();
  };
});
document.querySelectorAll('input[name="appear"]').forEach((r) => {
  r.onchange = () => saveSettings(r.value === 'none' ? { animation: false }
    : { animation: true, athanStyle: r.value, ...(r.value === 'full' ? { pauseMedia: true } : {}) });
});
$('reminder').onchange = () => saveSettings({ reminder: Number($('reminder').value) });

// ---------------------------------------------------------------- done

async function finishSetup() {
  const [settings, { schedule }] = await Promise.all([getSettings(), chrome.storage.local.get('schedule')]);
  const next = nextPrayer(schedule, settings);
  if (next) {
    $('nextLine').textContent = `Next up: ${displayName(next.name, next.day)} at ${formatTime(next.iso, next.timezone)} — we’ll take it from here, in sha Allah.`;
  }
}

$('tryIt').onclick = () => chrome.runtime.sendMessage({ type: 'athan:preview' });
$('openSettings').onclick = () => chrome.runtime.openOptionsPage();
$('finish').onclick = async () => {
  const tab = await chrome.tabs.getCurrent();
  if (tab?.id) chrome.tabs.remove(tab.id); else window.close();
};

// Coming back to the guide: start from what is already saved.
(async () => {
  const settings = await getSettings();
  applyTheme(settings);
  watchTheme();
  const alerts = PRAYERS.map((n) => settings.alerts[n]);
  const current = alerts.every((a) => a === 'tone') ? 'tone'
    : alerts.every((a) => a === 'silent') ? 'silent'
    : settings.athanSeconds ? 'short' : 'full';
  document.querySelector(`input[name="style"][value="${current}"]`).checked = true;
  document.querySelector(`input[name="appear"][value="${settings.animation === false ? 'none' : (settings.athanStyle || 'full')}"]`).checked = true;
  $('reminder').value = String(settings.reminder);
  if ($('reminder').value !== String(settings.reminder)) $('reminder').add(new Option(`${settings.reminder} min before`, settings.reminder, true, true));
  $('hear').disabled = current === 'silent';
  if (settings.location) {
    $('city').value = settings.location.mode === 'city' ? locationLabel(settings.location) : '';
    status(`Current: ${locationLabel(settings.location)}`, 'ok');
    $('locNext').disabled = false;
  }
})();
