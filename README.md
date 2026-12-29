# Spotify Taste Journey

[![CI](https://github.com/fadhilmch/spotify-taste-journey/actions/workflows/app.yml/badge.svg)](https://github.com/fadhilmch/spotify-taste-journey/actions/workflows/app.yml)

Ten years of my Spotify history, drawn one play at a time.

![Every play as a dot: date from left to right, hour of the day from top to bottom](docs/exhibition-field.png)

Each dot is one play. As you scroll, the same dots move into months, artist seasons,
artists, and finally my fullest year against my quietest one. At the end you can load your
own Spotify export and explore it in the browser.

![The same dots grouped by artist, from most hours to fewest](docs/exhibition-artists.png)

## Design choices

- **One play, one mark.** Most listening recaps show totals. I keep every play visible, so
  you can point at a dot in any chart and see which artist it was and when it ended.
- **The same dots in every chapter.** They move instead of being replaced, so you can see
  that a stack of months and a field of hours are the same data.
- **Position carries the data, colour only points.** One highlight colour marks what the
  text is about. A second one appears only when a chart needs a comparison.
- **Numbers come from the data.** The text is filled in by the same code that draws the
  dots. Nothing is typed by hand.

What the charts cannot show:

- Spotify stores times in UTC and no time zone, so the hour axis is UTC. The data can show
  that my quiet hours shifted, but not why.
- A dot has the same size for a skipped song and a long one.
- 2016 and 2026 are partial years, so they are left out when years are compared.
- Some plays are left out by choice, so totals are lower than the full export.

## Quick start

You need Node.js 22 (20.19 or newer works) and npm:

```sh
cd app && npm install && npm run dev
```

The exhibition opens first. Choose "Use your own data" to open the tool with demo data or
your own `Streaming_History_Audio*.json` files. They are read in your browser and never
uploaded.

If the files in `data/streaming-history/` change, run `npm run build:exhibit-data` in
`app/` to rebuild the dataset behind the dots.

## What's here

- **`app/src/exhibit/`** - the exhibition: hand-written WebGL points, layouts and facts.
  The story text is in `captions.ts`.
- **`app/`** - the whole web app: Vite, React and TypeScript, no backend. Feature guide,
  privacy notes and conventions: [app/README.md](app/README.md).
- **`data/streaming-history/`** - the source files, with private fields removed.
- **`music_taste_analysis.ipynb` / `spotipy_spotify_api.ipynb`** - the original 2019
  analysis and data-collection pipeline, kept as written. They use
  [spotipy](https://spotipy.readthedocs.io/) with `playlist_fadel.xlsx` (a 2019 playlist
  snapshot, archived intentionally). To run them: install
  [requirements-notebooks.txt](requirements-notebooks.txt) into a virtualenv and provide
  your own `credential.json` with a Spotify app's `client_id` and `client_secret`
  (never commit it - it is gitignored).

Notebook caveat: since 27 November 2024, Spotify
[restricts several endpoints](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api),
including Audio Features, for new apps and apps still in development mode. The pipeline's
audio-features step needs an app outside those restrictions; its metadata steps (search,
artist, album and track lookups) are unaffected.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md): setup, the checks CI runs (lint, format, tests,
build), and the ground rules - privacy first, honest UI, notebooks stay as written.

## License

[MIT](LICENSE).
