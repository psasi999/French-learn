# La vie en français 🥐

A free, self-contained 60-day course to conversational French. One 45–60 minute lesson a day, built on the science of how languages actually stick.

**Live structure**

| Page | Purpose |
|------|---------|
| `index.html` | Landing page — the method, the journey, CTAs |
| `app.html` | The learning app — lessons, reviews, phrases, settings |

## The method

1. **Spaced repetition** — every word returns after 1, 3, 7, 14 and 30 days (Leitner boxes, self-graded). Quiz results feed the schedule.
2. **Active recall** — flashcards flip only after you answer in your head; quizzes force production.
3. **Real input** — a six-line authentic dialogue every day with native-speed TTS audio.
4. **Speaking from day 1** — every lesson ends with a speaking mission; days 15/30/45/60 are recorded checkpoints.
5. **Chunks over words** — functional phrases (je voudrais…, ça te dit ?) plus one "comme un local" colloquialism per day.
6. **Habit design** — streaks, XP, six levels (Débutant → Ambassadeur), sequential day unlocking.

## The journey

- **Quartier 1 · Les fondations (1–15)** — sounds, greetings, être/avoir, numbers, time, family, questions, negation.
- **Quartier 2 · La vie quotidienne (16–30)** — routine, the three verb families, food, café culture, both past tenses, opinions, modals.
- **Quartier 3 · En ville et en voyage (31–45)** — airport, hotel, train, directions, restaurant, market, pharmacy, phone, both futures, comparisons.
- **Quartier 4 · Vraies conversations (46–60)** — storytelling, emotions, debate, idioms, street French, hypotheticals, full conversation simulations.

## Run locally

No build step, no dependencies:

```bash
python3 -m http.server 8643
# open http://localhost:8643
```

## Deploy

Pure static files — any static host works as-is.

**Vercel**
```bash
npx vercel --prod
```

**Netlify**
```bash
npx netlify-cli deploy --prod --dir .
```

**GitHub Pages** — push to GitHub, then Settings → Pages → deploy from the `main` branch root.

## Architecture

- `css/styles.css` — design system (light + dark themes via `prefers-color-scheme` + `data-theme` override, responsive, reduced-motion safe).
- `data/phase1-4.js` — the 60 authored lessons (~480 vocab pairs, 360 dialogue lines, 60 grammar points). `data/moods.js` — the mood phrasebook.
- `js/store.js` — progress in `localStorage` (`lvf_state_v1`) with JSON export/import.
- `js/srs.js` — spaced repetition engine.
- `js/audio.js` — French TTS via the Web Speech API (voice + rate configurable in Réglages).
- `js/app.js` — views: dashboard, journey, 7-step lesson, review, phrases, settings.

## Known v1 limitations

- Progress lives in the visitor's browser (export/import provided). Accounts/sync are a v2 concern once the course is validated.
- TTS quality depends on the OS/browser voices — best on macOS/iOS Safari and Windows Edge.
- Audio is synthesized, not recorded native speakers.
