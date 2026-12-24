// Fallback window used when the active tab can't host the overlay (chrome://, New Tab, Web Store...).
let payload = {};
try {
  payload = JSON.parse(new URLSearchParams(location.search).get('data') || '{}');
} catch { /* keep defaults */ }
document.title = `${payload.prayer || 'Athan'} · Athan`;
window.__athanAnime.show({ prayer: 'Isha', ...payload });
