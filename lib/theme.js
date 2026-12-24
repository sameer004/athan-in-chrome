// Colour themes. A theme is a set of --t-* custom properties; every page maps them onto its own
// tokens (e.g. `--gold: var(--t-accent, #e9c46a)`), so Classic is simply "set nothing".
// No DOM access at import time: the service worker uses themeAccent() for the badge.

export const THEMES = [
  { id: 'classic', name: 'Classic', hint: 'Night sky & gold' },
  { id: 'blue', name: 'Blue', hint: 'Deep ocean & sky blue' },
  { id: 'pink', name: 'Pink', hint: 'Plum & rose' },
  { id: 'custom', name: 'Custom', hint: 'Your own colour' }
];

const PALETTES = {
  classic: {},
  blue: {
    accent: '#6cb8ff', 'accent-hi': '#9ccfff', ink: '#08203a', soft: '#cfe6ff', teal: '#7fe6d6',
    bg: '#07182e', glow: '#0f3d6e', card: '#0d2442', line: '#1d4170', field: '#081a33', th: '#0f2a4d',
    sky1: '#04111f', sky2: '#0b2a52', sky3: '#1d4f86'
  },
  pink: {
    accent: '#ff8fb8', 'accent-hi': '#ffb3cf', ink: '#3a0d22', soft: '#ffd6e6', teal: '#ffc8de',
    bg: '#1e0b1c', glow: '#5a1846', card: '#2b1029', line: '#57204f', field: '#1a0818', th: '#351331',
    sky1: '#14060f', sky2: '#3a1235', sky3: '#6e2556'
  }
};

function hexToHsl(hex) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '');
  if (!m) return null;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

const hsl = (h, s, l) => `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;

// A whole palette from one colour: the hue tints the backgrounds, and the accent's lightness is
// kept in a readable band against them.
function customPalette(accent) {
  const c = hexToHsl(accent) || hexToHsl('#e9c46a');
  const { h } = c;
  const s = Math.max(35, c.s);
  const l = Math.min(80, Math.max(58, c.l));
  const tint = Math.min(55, s);
  return {
    accent: hsl(h, s, l), 'accent-hi': hsl(h, s, Math.min(88, l + 10)), ink: hsl(h, 50, 12), soft: hsl(h, s, 88),
    teal: hsl(h, s, 80),
    bg: hsl(h, tint * 0.8, 9), glow: hsl(h, tint, 26), card: hsl(h, tint * 0.75, 15), line: hsl(h, tint * 0.7, 28),
    field: hsl(h, tint * 0.8, 8), th: hsl(h, tint * 0.75, 19),
    sky1: hsl(h, tint * 0.9, 6), sky2: hsl(h, tint * 0.9, 18), sky3: hsl(h, tint * 0.8, 32)
  };
}

export function palette(settings) {
  if (settings?.theme === 'custom') return customPalette(settings.accent);
  return PALETTES[settings?.theme] || PALETTES.classic;
}

// The accent as a colour the badge API accepts.
export function themeAccent(settings) {
  if (settings?.theme === 'custom') {
    const c = hexToHsl(settings.accent) || hexToHsl('#e9c46a');
    return hslToHex(c.h, Math.max(35, c.s), Math.min(80, Math.max(58, c.l)));
  }
  return PALETTES[settings?.theme]?.accent || '#e9c46a';
}

export function themeInk(settings) {
  if (settings?.theme === 'custom') {
    const c = hexToHsl(settings.accent) || hexToHsl('#e9c46a');
    return hslToHex(c.h, 50, 12);
  }
  return PALETTES[settings?.theme]?.ink || '#1d1a3a';
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

// ---------------------------------------------------------------- pages

const CACHE = 'athanTheme';

// Sets the --t-* properties on <html> and remembers them so theme-boot.js can paint the next page
// before any storage read (no flash of the default colours).
export function applyTheme(settings) {
  const root = document.documentElement;
  const vars = Object.fromEntries(Object.entries(palette(settings)).map(([k, v]) => [`--t-${k}`, v]));
  for (const prop of [...root.style]) if (prop.startsWith('--t-')) root.style.removeProperty(prop);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.dataset.colorTheme = settings?.theme || 'classic';
  root.dataset.timeSky = String(settings?.timeSky !== false); // the popup's time-of-day sky
  try { localStorage.setItem(CACHE, JSON.stringify({ vars, theme: root.dataset.colorTheme, timeSky: settings?.timeSky !== false })); } catch { /* storage unavailable */ }
}

// Re-applies whenever settings change (e.g. a theme picked in another tab).
export function watchTheme(onChange) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes.settings) return;
    const s = changes.settings.newValue || {};
    applyTheme(s);
    onChange?.(s);
  });
}
