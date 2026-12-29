# Taste Journey (app/)

A static site with two screens:

- **The exhibition** (`/`, the default) - an authored story drawn from one listening history.
  Code: `src/exhibit/`.
- **The tool** (`/#tool`) - the same kind of reading for your own Spotify export, or for a demo.
  Code: `src/Tool.tsx`, `src/ui/`, `src/data/`.

`src/App.tsx` picks the screen from the URL hash and loads only that one, so both can be linked and
the browser's back button works.

The tool has two data sources, always clearly labeled:

- **Demo data** - invented artists and plays in the shape of a real export. Every demo page says so.
- **Your export** - the ZIP, or the `Streaming_History_Audio*.json` files, from Spotify's account data
  export (Privacy page, then Download your data). Files are read **locally in your browser** and are
  never uploaded. There is no server and no tracking.

## What the tool shows

- **Story** - one scroll through the history in three acts: who you were, how you listen, where it
  comes from. A sticky chart changes from chapter to chapter. Titles are built from the data (who took
  over, who climbed from how much to how much, who was first heard that year) and never give a reason.
  Partial first and last years are compared per month and marked `*`. "Play story" scrolls for you;
  motion stops when the system asks for reduced motion.
- **Explore** - three pages:
  - **Month by month** - hours per month, a month picker with the top artists of that month, and
    artist eras (who led each stretch).
  - **Habits** - hours of the day as a year by hour heatmap, weekdays, discoveries, skips and sessions.
    Always covers the full history.
  - **Origins and genres** - a world map with one pin per origin country (where artists are from,
    never where you listened), and the genre mix over time. Rendered offline from the bundled
    Natural Earth 110m dataset. Origins and genres come from MusicBrainz after an explicit opt-in;
    origins can also come from a collection file you made yourself
    (see `docs/musicbrainz-collection.md`). Artists without a confident match stay **Uncategorized**
    or are listed as having no origin on record.
- **Library** - ranked artists and tracks, with one panel per artist.
- **Share** - a PNG card drawn on your device. You pick what it shows; nothing is posted for you.
- **About** - how to get your export, and every counting rule in one place.

Durations are shown in hours everywhere, so a list never mixes units.

### Leaving plays out

On a shared account, children's songs or sleep sounds can take over every chart. After an import, "Leave
some plays out" (above the charts) lists artists and tracks whose names contain words such as "nursery
rhymes" or "rain sounds", and a search adds any other artist. A Spotify export has no genre or kids label,
so these are guesses from names: they miss some and can catch wrong ones. Nothing is ticked for you and
nothing changes until you apply. Every page is then counted from the plays that stay, "How this was read"
says how many you left out, and you can bring them back without importing again. It all stays in the tab.
The word lists and the matching rules are in `src/data/cleanup.ts`.

### Time zones

An export stores UTC and no time zone. Hours, weekdays and active days are read in one zone for all
years: the browser's, unless the reader picks another. `src/data/zone.ts` does the conversion and the
charts name the zone. Because the daily pattern can shift between years, hours are never averaged into
one clock: each year is its own row, and a busiest hour is named only when the quiet hours hold still.
Months and years are UTC calendar months, as the export stores them.

## Stack and why

- **Vite + React 18 + TypeScript** - fast dev loop, typed data model end to end, self-contained
  production build, split by screen. The app is a static site: no backend, no build-time
  secrets.
- **zustand** - one small store for source/filter state; no boilerplate.
- **Web Worker** (`src/workers/parseWorker.ts`) - parsing multi-year exports can be tens of
  MB of JSON; it runs off the main thread so the UI stays responsive, with visible
  loading/error/empty states.
- **Tailwind CSS v4** (`@tailwindcss/vite`) - utility styling for the shared UI
  primitives; design tokens live in one `@theme` block (see Styling conventions below).
- **Plus Jakarta Sans Variable** - embedded as a base64 data URL in `src/fonts.css` (OFL
  license); `@fontsource` is not a dependency. No Google Fonts request, so fonts work offline
  and leak nothing.
- **Vitest + Testing Library** - unit tests for parsing, stats, genre grouping and the genre
  service, plus component smoke tests for the app shell.
- Charts are a mix of flex-div bars and hand-built SVG: `d3-shape` for the stream areas,
  `d3-geo` + `topojson-client` (with `world-atlas`) for the map, and a custom SVG river. These
  are devDependencies, bundled at build time.

## Genre metadata: MusicBrainz (opt-in)

Nothing is sent anywhere until you explicitly enable the lookup (a button on the Origins and genres
page, shown for exports only). When enabled, the only data that leaves the device is each
artist's _name_ as a search query (`GET /ws/2/artist/?query=artist:"<name>"&fmt=json&limit=1`)

- never plays, timestamps, track titles, or the file itself. Demo mode is fully offline and
  never calls MusicBrainz.

Artist genre tags come from the [MusicBrainz](https://musicbrainz.org) API (`ws/2/artist`),
queried directly from the browser (CORS is open). Constraints we honor:

- **Rate limiting** - about 1 request/second per IP; the app fetches tags lazily, per
  artist, and caches results.
- **License** - the two datasets we touch are licensed differently
  ([MusicBrainz Database](https://musicbrainz.org/doc/MusicBrainz_Database)). Artist
  _origin_ (area / country) is **core data under CC0** (public domain). Artist _genre
  tags_ are **supplementary data under CC BY-NC-SA 3.0** - non-commercial, share-alike:
  fine for a personal/portfolio tool with attribution, but it constrains commercial
  reuse and relicensing of derived data. MusicBrainz is credited in the UI next to
  genre figures.
- Tags are community metadata; coverage gaps are shown, not filled with guesses.

## Deliberately not included (and why)

- **Spotify login / Web API** - Spotify deprecated Audio Features, Audio Analysis,
  Recommendations and the artist `genres` field for newly created and development-mode
  apps (Nov 27, 2024), removed bulk catalog endpoints (Feb 2026), and there is **no
  listening-history endpoint at all** - the account data export is the only complete
  timeline. Development mode is capped at 5 authorized users total with a Premium owner,
  so login cannot serve a public tool. An optional display-only login may come later; it
  is intentionally out of scope now.
- **iTunes Search API fallback** - possible coverage filler, but Apple ties it to affiliate
  / promo-content terms and ~20 calls/min; excluded until that use is explicitly cleared.
- **Audio analysis / ML on Spotify content** - prohibited by Spotify policy.
- **Server upload of the export** - privacy is the feature: everything stays on-device.

## Styling conventions

Reusable controls are **shared primitives** in `src/ui/primitives.tsx`, styled with
Tailwind utility classes. Views compose these instead of assembling class strings:

- `Button` (`primary` default, `ghost` variant), `Chip` (filter toggle, `aria-pressed`),
  `Tab` (side-nav tab, `aria-pressed`), `Kicker` (small label), `Card` + `CardAside`
  (titled block; `aside` renders raw so it can hold text via `CardAside` or a control),
  `Section` (titled group under a rule), `Checkbox`, `FileInput` (visually hidden file picker + trigger).
- Behavior is covered by `src/test/primitives.test.tsx`; extend those tests when a
  primitive changes.

CSS is organized under `src/styles/`:

- `tokens.css` - every color, for light and dark (`prefers-color-scheme`): `--paper`, `--ink`,
  `--rule`, `--signal` (the one accent), `--cobalt`, and the categorical slots `--c1` to `--c8` with
  `--other`. An `@theme inline` block exposes the base ones as Tailwind utilities.
- `base.css` - document base.
- `components.css` - the tool's bespoke CSS (shell, charts, animations). New shared patterns belong
  in `primitives.tsx` as utilities, not here.
- `exhibit.css` - the exhibition.

Color for artists and genres comes from `src/ui/theme.ts`, which hands out the categorical slots in a
fixed order; anything past them is gray. Color is never the only sign: bands, bars and lines are named.

Conventions when editing styles:

- Use theme-token utilities (`bg-ink`, `text-ink-2`, `accent-signal`, ...) rather than
  raw hex. Add a token to `tokens.css` first, for both schemes, when a value is genuinely new.
- Caller overrides on primitives go through the `className` prop; add a trailing `!`
  (Tailwind v4 important) when an override must beat a base utility in the same group.
- `Card` plays the `tj-rise` entrance animation by default;
  pass `animated={false}` to opt out.
- Never glue a class token to a template interpolation (`py-[18px]${...}`): the
  Tailwind scanner splits on whitespace and silently drops such tokens.
  `src/test/generatedCss.test.ts` compiles the real entry CSS and scans the real
  sources to catch omissions, so extend its sentinel list when a primitive adds
  a load-bearing utility.
- Breakpoints: 860px (the story stacks its chart above the text) and 640px (`max-sm:`, the side
  navigation becomes a top bar).

## Development

Requires Node.js 22 (20.19 or newer works; the minimum is declared as `engines` in `package.json`, which npm checks with a warning).

```sh
npm install
npm run dev        # local dev server
npm test           # vitest run
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build
npm run lint       # eslint (flat config, zero warnings allowed in CI)
npm run format     # prettier write
npm run format:check  # prettier check (CI)
```

`vite.preview.config.ts` is an extra config that bundles the app into a single
self-contained `dist/index.html` (used for review/demo links); the shipped build remains
the standard multi-asset output of `npm run build`.

## Repo notes

- The legacy static demo lives in `demo/` (branch `demo/interactive-music-taste`, PR #1).
- `playlist_fadel.xlsx` (2019 playlist snapshot) has no timestamps; it is archived in the
  repo and intentionally not part of the interactive app, which needs dated history.
- The original analysis notebooks are untouched.
