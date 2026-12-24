// Islamic occasions and sunnah fasts for a day, worked out from its (calculated) Hijri date.
// Each occasion: { id, name, note, kind: 'eid' | 'fast' | 'night' | 'season' | 'friday', weekly? }
// "weekly" marks the routine sunnah fasts (Mondays, Thursdays, the white days), shown only when wanted.

const RAMADAN = 9, SHAWWAL = 10, DHUL_HIJJAH = 12, MUHARRAM = 1;

export function occasionsFor(day) {
  const m = day?.hijriMonth, d = day?.hijriDay;
  if (!m || !d) return [];
  const out = [];
  const add = (id, name, kind, note, extra = {}) => out.push({ id, name, kind, note, ...extra });

  if (m === MUHARRAM && d === 1) add('newyear', 'Islamic New Year', 'season', `The year ${day.hijriYear} AH begins`);
  if (m === MUHARRAM && d === 9) add('tasua', 'Tasu’a', 'fast', 'A sunnah fast, alongside Ashura');
  if (m === MUHARRAM && d === 10) add('ashura', 'Day of Ashura', 'fast', 'A sunnah fast that expiates the past year');
  if (m === RAMADAN && d === 1) add('ramadan', 'Ramadan begins', 'season', 'Ramadan Mubarak');
  if (m === RAMADAN && d === 20) add('lastten', 'The last ten nights begin', 'night', 'Seek Laylat al-Qadr in the odd nights');
  // The 21st night starts at Maghrib of the 20th day, and so on.
  if (m === RAMADAN && [20, 22, 24, 26, 28].includes(d)) add('oddnight', `Tonight is the ${d + 1}${d + 1 === 21 ? 'st' : d + 1 === 23 ? 'rd' : 'th'} night`, 'night', 'An odd night of the last ten — seek Laylat al-Qadr');
  if (m === SHAWWAL && d === 1) add('fitr', 'Eid al-Fitr', 'eid', 'Eid Mubarak! No fasting today');
  if (m === SHAWWAL && d === 2) add('shawwal', 'Six days of Shawwal', 'season', 'Fasting six days of Shawwal is sunnah', { weekly: true });
  if (m === DHUL_HIJJAH && d === 1) add('dhulhijjah', 'The first ten days of Dhul Hijjah', 'season', 'The best days of the year for good deeds');
  if (m === DHUL_HIJJAH && d === 9) add('arafah', 'Day of Arafah', 'fast', 'A sunnah fast that expiates two years');
  if (m === DHUL_HIJJAH && d === 10) add('adha', 'Eid al-Adha', 'eid', 'Eid Mubarak! No fasting today');
  if (m === DHUL_HIJJAH && (d === 11 || d === 12 || d === 13)) add('tashreeq', 'Days of Tashreeq', 'season', 'Days of eating, drinking and remembrance — no fasting');

  const noFast = m === RAMADAN || (m === SHAWWAL && d === 1) || (m === DHUL_HIJJAH && d >= 10 && d <= 13);
  if (!noFast && d >= 13 && d <= 15) add('white', 'White day', 'fast', `Day ${d - 12} of 3 — the sunnah fast of the full moon`, { weekly: true });
  if (!noFast && (day.weekday === 'Monday' || day.weekday === 'Thursday')) {
    add('weekday', `${day.weekday} fast`, 'fast', 'A weekly sunnah fast', { weekly: true });
  }
  if (day.weekday === 'Friday' && !(m === SHAWWAL && d === 1) && !(m === DHUL_HIJJAH && d === 10)) {
    add('friday', 'Jumu’ah', 'friday', 'Read Surah al-Kahf and send salawat on the Prophet ﷺ');
  }
  return out;
}

const RANK = { eid: 0, season: 1, night: 2, fast: 3, friday: 4 };

// The occasions worth showing, most important first. Routine ones only when asked for.
export function notable(day, { weekly = false } = {}) {
  return occasionsFor(day)
    .filter((o) => weekly || !o.weekly)
    .sort((a, b) => (a.weekly ? 1 : 0) - (b.weekly ? 1 : 0) || RANK[a.kind] - RANK[b.kind]);
}

// What the evening-before reminder should say for tomorrow, or null.
export function eveReminder(tomorrow, { weekly = false } = {}) {
  const o = notable(tomorrow, { weekly }).find((x) => x.kind === 'eid' || x.kind === 'fast' || x.id === 'ramadan');
  if (!o) return null;
  if (o.kind === 'eid') return { title: `Tomorrow is ${o.name}`, note: 'Eid Mubarak, in sha Allah', fast: false };
  if (o.id === 'ramadan') return { title: 'Ramadan begins tomorrow', note: 'Ramadan Mubarak, in sha Allah', fast: true };
  return { title: `Tomorrow: ${o.name}`, note: o.note, fast: true };
}
