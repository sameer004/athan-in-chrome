// Plays the athan. Lives in an offscreen document because service workers have no <audio>.
const FADE_S = 2.5; // a shortened athan fades out over its last seconds instead of cutting off
let audio = null;

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.target !== 'offscreen') return;

  if (msg.type === 'play') {
    audio?.pause();
    const a = (audio = new Audio(chrome.runtime.getURL(msg.src || 'assets/Adhan4.m4a')));
    const volume = Math.min(1, Math.max(0, msg.volume ?? 0.85));
    a.volume = volume;
    a.addEventListener('playing', () => chrome.runtime.sendMessage({ type: 'athan:started' }), { once: true });
    a.addEventListener('ended', () => chrome.runtime.sendMessage({ type: 'athan:ended' }));
    a.play().catch(() => chrome.runtime.sendMessage({ type: 'athan:ended' }));

    if (msg.limit > 0) {
      const timer = setInterval(() => {
        if (audio !== a || a.ended) return clearInterval(timer);
        const left = msg.limit - a.currentTime;
        if (left <= 0) {
          clearInterval(timer);
          a.pause();
          chrome.runtime.sendMessage({ type: 'athan:ended' });
        } else if (left < FADE_S) {
          a.volume = volume * (left / FADE_S);
        }
      }, 50);
    }
  } else if (msg.type === 'stop') {
    audio?.pause();
    audio = null;
  }
});
