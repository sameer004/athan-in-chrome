// Runs before first paint (a classic script in <head>): applies the last theme from localStorage so
// pages don't flash the default colours while lib/theme.js reads the real setting.
try {
  const cached = JSON.parse(localStorage.getItem('athanTheme') || 'null');
  if (cached) {
    for (const [k, v] of Object.entries(cached.vars || {})) document.documentElement.style.setProperty(k, v);
    document.documentElement.dataset.colorTheme = cached.theme || 'classic';
    document.documentElement.dataset.timeSky = String(cached.timeSky !== false);
  }
} catch { /* first run or storage unavailable */ }
