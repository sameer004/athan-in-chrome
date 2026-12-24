// City search box with a suggestion list, shared by the settings and welcome pages.
// Picking a suggestion calls onPick(place) with coordinates; pressing Enter on text that matched
// nothing calls onPick with { city, country } only, so Aladhan can still try its own lookup.
import { searchPlaces } from './prayer.js';

export function attachPlaceSearch(input, list, onPick) {
  let results = [];
  let active = -1;
  let timer = null;
  let seq = 0;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  list.setAttribute('role', 'listbox');

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    active = -1;
  };

  const draw = (message) => {
    list.textContent = '';
    if (message) {
      const li = document.createElement('li');
      li.className = 'msg';
      li.textContent = message;
      list.append(li);
    }
    results.forEach((p, i) => {
      const li = document.createElement('li');
      li.id = `${list.id}-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      const b = document.createElement('b');
      b.textContent = p.city;
      const s = document.createElement('span');
      s.textContent = [p.region, p.country].filter(Boolean).join(', ');
      li.append(b, s);
      li.onmousedown = (e) => { e.preventDefault(); pick(i); };
      list.append(li);
    });
    list.hidden = !message && !results.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    if (active >= 0) input.setAttribute('aria-activedescendant', `${list.id}-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };

  const pick = (i) => {
    const p = results[i];
    if (!p) return;
    input.value = p.label;
    close();
    onPick({ mode: 'city', city: p.city, country: p.country, lat: p.lat, lng: p.lng, label: p.label });
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value;
    if (q.trim().length < 2) { results = []; close(); return; }
    timer = setTimeout(async () => {
      const mine = ++seq;
      try {
        const found = await searchPlaces(q);
        if (mine !== seq) return;
        results = found;
        active = found.length ? 0 : -1;
        draw(found.length ? '' : 'No matching city — press Enter to try it anyway');
      } catch {
        if (mine !== seq) return;
        results = [];
        draw('City search is unavailable — press Enter to use the name as typed');
      }
    }, 220);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      draw();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results.length && !list.hidden) return pick(Math.max(0, active));
      // Fallback: "City, Country" as typed.
      const [city, ...rest] = input.value.split(',').map((s) => s.trim()).filter(Boolean);
      if (!city) return;
      close();
      onPick({ mode: 'city', city, country: rest.join(', ') });
    } else if (e.key === 'Escape') {
      close();
    }
  });

  input.addEventListener('blur', () => setTimeout(close, 120));
}
