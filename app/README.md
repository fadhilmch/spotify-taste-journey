# Taste Journey (app/)

A static site with two screens:

- The exhibition (`/`, the default): a story drawn from one listening history. The code is in
  `src/exhibit/`.
- The tool (`/#tool`): explore your own Spotify export, or a demo. The code is in `src/Tool.tsx`,
  `src/ui/` and `src/data/`.

`src/App.tsx` picks the screen from the URL hash and loads only that one. Both can be linked, and the
browser's back button works.

## The exhibition

One dot is one play. The dots are WebGL2 points, and the axes and labels are SVG.

| File in `src/exhibit/` | What it does                                                        |
| ---------------------- | ------------------------------------------------------------------- |
| `Exhibit.tsx`          | The page: header, scrolling story and method notes                  |
| `Stage.tsx`            | The chart area, with pointing at dots                               |
| `ArtistSearch.tsx`     | The "Find an artist" field                                          |
| `captions.ts`          | All the text. Edit the sentences here; numbers come from `facts.ts` |
| `facts.ts`             | The numbers, computed from the plays                                |
| `layouts.ts`           | Where each dot goes in each chapter                                 |
| `renderer.ts`          | Draws the dots                                                      |
| `plays.ts`             | Loads the dataset                                                   |

The dataset is `public/exhibit/plays.bin` and `meta.json`: the time, duration and artist of each play.
`npm run build:exhibit-data` rebuilds both from `../data/streaming-history/`.

## The tool

It opens with two choices, a demo or your export:

- Demo: invented artists and plays in the shape of a real export, always labeled as demo data.
- Your export: the ZIP from Spotify, or its streaming history JSON files. The files are read in your
  browser and never uploaded. There is no server and no tracking.

The sections are:

- Story: one scroll through the history in three acts (who you were, how you listen, where it comes
  from). Titles are built from the data and never give a reason. "Play story" scrolls for you.
- Explore: three pages.
  - Month by month: hours per month, the top artists of a month, and who led each stretch.
  - Habits: hours of the day per year, weekdays, discoveries, skips and sessions. It always covers the
    full history.
  - Origins and genres: a world map of artist countries and the genre mix over time.
- Library: ranked artists and tracks, with details per artist.
- Share: a PNG card drawn on your device. You pick what it shows.
- About: how to get your export, and every counting rule in one place.

### Leaving plays out

On a shared account, children's songs or sleep sounds can take over every chart. After an import, "Leave
some plays out" (above the charts) lists artists and tracks whose names contain words such as "nursery
rhymes" or "rain sounds", and a search adds any other artist. A Spotify export has no genre or kids label,
so these are guesses from names: they miss some and can catch wrong ones. Nothing is ticked for you and
nothing changes until you apply. Every page is then counted from the plays that stay, "How this was read"
says how many you left out, and you can bring them back without importing again. It all stays in the tab.
The word lists and the matching rules are in `src/data/cleanup.ts`.

### Time zones

An export stores UTC and no time zone. The tool reads hours, weekdays and active days in one zone for
all years: the browser's, unless you pick another. Each year is its own row, so hours are never
averaged into one clock. Months and years are UTC calendar months. The conversion is in
`src/data/zone.ts`. The exhibition always uses UTC.

## Privacy

The tool reads only these fields: time, track, artist, album, milliseconds played, how a play started
and ended, skipped, shuffle, offline and platform. Other fields, such as IP address, are ignored. The
history stays in memory and is gone when you close the tab. If you turn on the lookup below, its results,
with the artist names, stay in the browser's storage.

The only request to another service is the MusicBrainz lookup below, and only after you turn it on.

## Genres and origins: MusicBrainz (opt-in)

For an export, genres and artist countries come from the [MusicBrainz](https://musicbrainz.org) API.
Nothing is sent until you select "Enable MusicBrainz lookup" on the Origins and genres page. Then the
browser sends each artist's name, and nothing else from your history:

```
GET /ws/2/artist/?query=artist:"<name>"&fmt=json&limit=5
```

- Matching: a result is accepted only if it scores 100, its name or an alias equals the artist name, and
  no other result also scores 100. Case, spacing and curly apostrophes are ignored. This is a name match,
  so an artist with the same name can still be wrong.
- No match: the artist stays Uncategorized and off the map. An artist with a country but no usable
  genre tags keeps the country.
- Pace: about one request per second, the MusicBrainz limit. Results appear while the lookup runs. They
  are cached in IndexedDB, misses included, so a second visit does not ask again.
- Large library: collect the data outside the browser with a script, then load the file on the same
  page. See [docs/musicbrainz-collection.md](../docs/musicbrainz-collection.md). Only countries are used
  from that file.
- Licence: countries are [core data under CC0](https://musicbrainz.org/doc/MusicBrainz_Database). Genre
  tags are CC BY-NC-SA 3.0, so they need credit and cannot be used commercially. The app credits
  MusicBrainz next to the genre figures.

## Deliberately not included

- Spotify login: the Web API has no endpoint for the full listening history. The account data export is
  the only complete source.
- iTunes Search API for missing genres: its terms do not clearly cover this use.
- Uploading the export to a server.

## Stack

- Vite, React 18 and TypeScript. The build is static files, with no backend and no secrets.
- zustand for the tool's state.
- A Web Worker (`src/workers/parseWorker.ts`) parses exports, so the page stays responsive.
- Tailwind CSS v4 for the shared controls, plain CSS for the charts.
- Charts are hand-written: WebGL for the exhibition, SVG and HTML for the tool. There is no chart
  library.
- The world map shapes are in `src/data/worldData.ts`, generated from Natural Earth 110m by
  `scripts/gen-world.mjs`. The map needs no map service.
- Plus Jakarta Sans is embedded in `src/fonts.css` (OFL license), so there is no font request.
- Vitest and Testing Library for tests.

## Styling conventions

Shared controls live in `src/ui/primitives.tsx`: `Button`, `Chip`, `Tab`, `Kicker`, `Card`, `CardAside`,
`Section`, `Checkbox` and `FileInput`. Use them instead of building class strings in a view. When you
change one, extend `src/test/primitives.test.tsx`.

The CSS is in `src/styles/`:

- `tokens.css`: every color, for light and dark. An `@theme inline` block makes the base ones available as
  Tailwind utilities.
- `base.css`: document base.
- `components.css`: the tool's own CSS (shell, charts, animations).
- `exhibit.css`: the exhibition.

When you edit styles:

- Use token utilities (`bg-ink`, `text-ink-2`, `accent-signal`) instead of raw hex. If a value is new, add
  it to `tokens.css` for both schemes first.
- Take artist and genre colors from `src/ui/theme.ts`. Names past the last color are gray. Color is
  never the only sign, so name every band, bar and line.
- Override a primitive through `className`. Add a trailing `!` when the override must beat a base
  utility of the same group.
- `Card` plays an entrance animation. Pass `animated={false}` to turn it off.
- Never attach a class to a template interpolation (`py-[18px]${...}`). The Tailwind scanner drops it
  without a warning. `src/test/generatedCss.test.ts` checks for this, so add new important utilities to its
  list.
- The tool's breakpoints are 860px (the story chart moves above the text) and 640px (the side navigation
  becomes a top bar). The exhibition has its own in `exhibit.css`.

## Development

You need Node.js 22 (22.22.2 or newer). The test tools do not support older versions.

```sh
npm install
npm run dev                 # local dev server
npm test                    # unit and component tests
npm run lint                # eslint
npm run format              # prettier, write
npm run format:check        # prettier, check only (CI)
npm run build               # type-check and production build to dist/
npm run preview             # serve the production build
npm run build:exhibit-data  # rebuild the exhibition's dataset
```

## Deployment

`.github/workflows/deploy.yml` publishes `dist/` to
[GitHub Pages](https://fadhilmch.github.io/spotify-taste-journey/) after a push to `master` that changes
`app/`, or by a manual run. The base path in `vite.config.ts` is relative (`./`), so the same build works
under any path. To deploy a fork, set the Pages source to "GitHub Actions" in the repository settings.
