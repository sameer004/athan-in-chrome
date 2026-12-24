# Salah / Namaz: Prayer Reminder

A Chrome extension that announces each prayer time with the athan and an animated prayer card. The card turns its page over the tab you're using.

## Features

- **Prayer card and athan.** A full-screen card turns its page in WebGL and shows the words of the athan as it plays, then the dua after it.
- **Per-prayer alerts.** Each prayer can use the athan, a gentle tone, a silent card, or be turned off. Each can also be adjusted by ±30 minutes.
- **Short Athan.** Play only the first N seconds, faded out at the end.
- **Considerate.**
  - Pauses videos and audio in other tabs.
  - Stays quiet during Meet, Zoom and Teams calls.
  - Sends a reminder N minutes before each prayer.
  - Shows a countdown badge on the toolbar icon.
- **Popup.**
  - A sky that changes with the time of day, and a sun-path arc.
  - **Today:** the day's times. In Ramadan it adds Imsak, and it also shows the last third of the night.
  - **Tracker:** weekly rings, streaks and a 4-week heatmap.
  - **Qibla:** a compass, plus how to find the Qibla using the sun.
  - **Dhikr:** a 33/33/34 tasbih counter.
- **Ramadan and Jumu'ah.** Friday's Dhuhr is shown as Jumu'ah. In Ramadan the reminders say "Suhoor ends" and "Iftar", and the Maghrib card shows the iftar dua.
- **Islamic occasions.** Eid al-Fitr, Eid al-Adha, Arafah, Ashura, the start of Ramadan, the odd nights of the last ten, and optionally the weekly sunnah fasts. They appear in the popup and the timetable, with a reminder the evening before that includes the suhoor time.
- **Monthly timetable.** Print it, or export it to any calendar as an `.ics` file. Open a specific month with `timetable.html?m=YYYY-MM`.
- **Themes.** Classic (night and gold), Blue, Pink, or Custom, where a colour picker tints every page from one colour. The toolbar badge follows the theme.
- **Works offline.** Times are cached for the current and next month.
- **Welcome guide** on first install, **keyboard shortcuts**, and **data export and import**.

## Development

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this folder.
3. After changing any file, click the reload icon on the extension's card. Pages such as the popup pick up changes when reopened, but the service worker keeps running its old code until the extension is reloaded.

### Project layout

| Path | What it is |
| --- | --- |
| `background.js` | Service worker: monthly calendar cache, alarms, reminders, notifications, badge, audio control |
| `lib/prayer.js` | Shared helpers: settings, Aladhan client, Qibla and sun math, tracker storage |
| `lib/place-search.js` | City search box (Open-Meteo geocoding) |
| `lib/occasions.js` | Islamic occasions and sunnah fasts from the Hijri date |
| `overlay/overlay.js` | The prayer card injected into the page (shadow DOM, WebGL page curl) |
| `offscreen.*` | Plays the athan; service workers can't play audio |
| `popup.*`, `options.*`, `timetable.*`, `welcome.*` | Extension pages |
| `athan.*` | Fallback window for tabs that can't show the card (chrome://, Web Store) |

## Release

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build.ps1
```

This creates `dist/athan-in-chrome-<version>.zip` for upload to the Chrome Web Store. Store listing text and permission justifications are in [store/listing.md](store/listing.md).

## Credits

- Prayer times: [Aladhan API](https://aladhan.com/prayer-times-api)
- City search: [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api)
