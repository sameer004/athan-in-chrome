# Chrome Web Store submission: Salah / Namaz: Prayer Reminder 1.4.0

Every field in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), in dashboard order. Copy each value as written.

---

## 0. One-time account setup (before the first upload)

| Field | What to enter |
|---|---|
| Registration fee | $5 USD, paid once |
| Publisher display name | Your name, or a brand such as "Salah / Namaz: Prayer Reminder" |
| Contact email | An email you check. It must be verified before you can publish. |
| Trader / non-trader (EU) | **Non-trader** if you publish as an individual and don't earn money from it. **Trader** if a business publishes it; that requires a public address and phone number. |

---

## 1. Package

Click **New item**, then upload **`dist/salah-namaz-prayer-reminder-1.4.0.zip`** (built by `scripts/build.ps1`).

The dashboard reads the name, version, summary and icons from `manifest.json`.

---

## 2. Store listing tab

### Product details

**Title** (from the manifest, 75 characters max)
```
Salah / Namaz: Prayer Reminder
```

**Summary** (from the manifest `description`, 132 characters max; it is 119)
```
Prayer times with the athan: a page-turning prayer card, reminders, Qibla finder, prayer tracker and monthly timetable.
```

**Description** (16,000 characters max). Paste everything inside the box:
```
Never miss a prayer while you work.

At each prayer time, Salah / Namaz: Prayer Reminder plays the athan with either a full-page prayer card over the tab you're using or a small corner banner that slides up like a phone notification. The words of the athan appear on the card as they're called, followed by the dua after the athan.

PRAYER TIMES YOU CAN TRUST
• 23 calculation methods, including ISNA, MWL, Umm al-Qura, Egypt, Karachi, Diyanet, JAKIM and Moonsighting, or let it pick for your location
• Standard or Hanafi Asr
• Adjust any prayer by a few minutes to match your mosque
• Detect your location, or search for any city in the world
• Works offline: a month of times is saved on your device

CALLS YOU THE WAY YOU WANT
• Choose how it appears: a full-page card, a small corner banner, or a notification only
• Per prayer: full athan, short athan, a gentle tone, a silent card, or off
• A reminder 5–30 minutes before each prayer
• A countdown on the toolbar icon in the last hour
• Pauses YouTube and other videos for the athan, then unmutes them afterwards
• Stays quiet during Google Meet, Zoom and Teams calls, with a notification you can play from
• Keyboard shortcuts: Alt+Shift+A opens it, Alt+Shift+S stops the athan

MORE THAN AN ALARM
• Qibla compass with the distance to the Kaaba, plus directions from the sun: "Face the sun, then turn 35° to your right"
• Prayer tracker: tick off each prayer and see weekly rings, streaks and a 4-week heatmap
• Tasbih counter: 33 SubhanAllah, 33 Alhamdulillah, 34 Allahu Akbar
• Monthly timetable you can print or add to Google Calendar, Outlook or Apple Calendar (.ics)
• Hijri dates throughout

RAMADAN, JUMU'AH AND THE ISLAMIC YEAR
• Suhoor and iftar reminders in Ramadan, and the iftar dua at Maghrib
• Jumu'ah on Fridays, with a reminder to read Surah al-Kahf
• Eid al-Fitr, Eid al-Adha, the Day of Arafah, Ashura and the odd nights of the last ten
• A reminder the evening before, with the time suhoor ends
• Optional: Mondays, Thursdays and the white days

MAKE IT YOURS
• Classic, Blue or Pink themes, or pick any colour
• The popup's sky follows the time of day: dawn, noon, sunset, night

LIGHT ON YOUR BROWSER
Nothing runs on the pages you visit until prayer time. The background worker uses about 1 MB of memory and wakes briefly only when needed.

PRIVATE BY DESIGN
No account, no ads, no tracking, no analytics. Your settings and prayer tracker stay in your browser. Your location is used only to look up prayer times.

Prayer times are calculated by Aladhan.com. City search by Open-Meteo.
```

**Category**
```
Lifestyle → Well-being
```
If you'd rather target work users, **Productivity → Workflow & Planning** also fits.

**Language**
```
English
```

### Graphic assets (all in `store/assets/`)

| Field | File | Required? |
|---|---|---|
| Store icon, 128×128 | `store-icon-128.png` (96 px artwork with 16 px transparent padding, as Google recommends) | Required |
| Screenshot 1 | `screenshot-1-prayer-card.png` (1280×800) | At least 1 required |
| Screenshot 2 | `screenshot-2-corner-banner.png` | |
| Screenshot 3 | `screenshot-3-popup.png` | |
| Screenshot 4 | `screenshot-4-settings.png` | |
| Screenshot 5 | `screenshot-5-themes.png` (the maximum is 5; `screenshot-extra-timetable.png` is a spare) | |
| Small promo tile, 440×280 | `promo-small-440x280.png` | Recommended: needed to be featured |
| Marquee promo tile, 1400×560 | `promo-marquee-1400x560.png` | Optional |
| Global promo video | YouTube URL, or leave blank | Optional |

### Additional fields

| Field | Value |
|---|---|
| Official URL | Leave as **None** unless you own a site verified in Google Search Console |
| Homepage URL | Where the extension lives, e.g. `https://<you>.github.io/athan-in-chrome/` (optional) |
| Support URL | e.g. `https://github.com/<you>/athan-in-chrome/issues`, or leave blank |
| Mature content | **No** |

---

## 3. Privacy practices tab

**Single purpose description**
```
Announces the five daily Islamic prayer times with the athan and an animated prayer card, and provides related prayer tools (reminders, Qibla direction, prayer tracker and a monthly prayer timetable).
```

### Permission justifications (one box per permission)

**alarms**
```
Schedules the athan at each of the five daily prayer times, the optional reminder before each prayer, the evening-before reminder for Eid and sunnah fasts, and the toolbar countdown badge.
```

**storage**
```
Saves the user's settings (location, calculation method, sounds, theme), the prayer tracker the user fills in, and a cached month of prayer times so the extension works offline.
```

**scripting**
```
At prayer time, injects the full-screen prayer card (and the small reminder toast before it) into the tab the user is viewing, and pauses playing <video>/<audio> elements in open tabs so the athan can be heard. It runs only at those moments and does not read or collect page content.
```

**offscreen**
```
Plays the athan audio file. Manifest V3 service workers cannot play audio, so an offscreen document with the AUDIO_PLAYBACK reason plays it and is closed as soon as the athan ends.
```

**notifications**
```
Announces the prayer when the prayer card cannot be shown (for example on browser pages or while the user is in a video meeting), with buttons to play or stop the athan and to mark the prayer as prayed.
```

**geolocation**
```
Used only when the user clicks "Detect my location", to calculate prayer times for where they are. The user can instead search for a city.
```

**Host permission (<all_urls>)**
```
Prayer times arrive while the user is on any website, so the extension must be able to show its prayer card on whatever tab is active, and to pause video and audio playing in other tabs before the athan. This happens only at prayer and reminder times, triggered by alarms (activeTab cannot be used because there is no user gesture). No page content is read, stored or transmitted.
```

### Remote code
```
No, I am not using remote code.
```
Leave the justification empty. All JavaScript ships in the package. The network is used only to fetch JSON data.

### Data usage: what does the extension collect?

Tick only this one:

| Data type | Tick? | Why |
|---|---|---|
| Personally identifiable information | ☐ | |
| Health information | ☐ | |
| Financial and payment information | ☐ | |
| Authentication information | ☐ | |
| Personal communications | ☐ | |
| **Location** | ☑ | The user's coordinates or chosen city are sent to api.aladhan.com to calculate prayer times. City search text goes to Open-Meteo. |
| Web history | ☐ | |
| User activity | ☐ | |
| Website content | ☐ | |

### Certifications (tick all three)
- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy policy URL
```
https://<your-host>/privacy.html
```
The policy must be on a public web address; the copy inside the extension doesn't count. The quickest option is GitHub Pages:
1. Open `store/privacy-policy.html`, which is self-contained, and replace both `CONTACT_EMAIL` with your address.
2. Create a public GitHub repo and upload that file as `index.html`. Nothing else is needed.
3. In the repo, turn on Settings → Pages (branch `main`, folder `/`).
4. The policy will be at `https://<user>.github.io/<repo>/`. Paste that URL into the Privacy tab.

---

## 4. Distribution tab

| Field | Value |
|---|---|
| Payments | **Free of charge** |
| Visibility | **Public**. Choose **Unlisted** for a soft launch where only people with the link can install it. |
| Distribution | **All regions** |

---

## 5. Test instructions tab (for the reviewer)

| Field | Value |
|---|---|
| Username / password | Leave blank (no account needed) |

**Additional instructions**
```
No login is needed.
1. After install, a welcome page opens. Choose "Search a city" and type e.g. "London", or use "Use my location". Today's prayer times appear.
2. Pick an alert style and click Continue, then "Try the prayer card" to see the athan announcement immediately (no need to wait for a prayer time).
3. The toolbar popup shows the next prayer, Qibla, prayer tracker and tasbih. Settings → "Preview animation" replays the card. Alt+Shift+S stops the athan.
```

---

## 6. Before you press "Submit for review"

- [ ] **Athan audio rights.** `assets/Adhan4.m4a` must be a recording you're allowed to distribute (your own, public-domain, or licensed). This is the most common reason a submission like this gets rejected.
- [ ] Privacy policy is live at a public URL and pasted in the Privacy tab.
- [ ] Your contact email is verified.
- [ ] The version in `manifest.json` is higher than any version already uploaded.
- [ ] Expect a longer review because of `<all_urls>`. A few days is normal for a first submission.
