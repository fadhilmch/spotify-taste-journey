# Spotify Taste Journey

[![CI](https://github.com/fadhilmch/spotify-taste-journey/actions/workflows/app.yml/badge.svg)](https://github.com/fadhilmch/spotify-taste-journey/actions/workflows/app.yml)

Ten years of my Spotify history, drawn one play at a time.

**[See it live](https://fadhilmch.github.io/spotify-taste-journey/)**

[![Every play as a dot: date from left to right, hour of the day from top to bottom](docs/exhibition-field.png)](https://fadhilmch.github.io/spotify-taste-journey/)

Each dot is one play. As you scroll, the same dots move into months, artist seasons,
artists, and finally my fullest year against my quietest one.

You can also
[load your own Spotify export](https://fadhilmch.github.io/spotify-taste-journey/#tool),
or try the tool with demo data. It tells a story from your plays with the same dots, and
then you can arrange them yourself. Your files are read in your browser and never uploaded.

![The same dots grouped by artist, from most hours to fewest](docs/exhibition-artists.png)

## Design choices

- **One play, one mark.** Most listening recaps show totals. I keep every play visible, so
  you can point at a dot in any chart and see which artist it was and when it ended.
- **The same dots in every chapter.** They move instead of being replaced, so you can see
  that a stack of months and a field of hours are the same data.
- **Position carries the data, colour only points.** One highlight colour marks what the
  text is about. A second one appears only when a chart needs a comparison.
- **Numbers come from the data.** The numbers in the text are computed from the same file
  as the dots.

What the charts cannot show:

- Spotify stores times in UTC and no time zone, so the hour axis is UTC.
- The data does not say why I played something, so I do not guess.
- A dot has the same size for a skipped song and a long one.
- 2016 and 2026 are partial years, so they are left out when years are compared.
- Some plays are left out by choice, so totals are lower than the full export.

## Run it locally

You need Node.js 22 (22.22.2 or newer) and npm:

```sh
cd app && npm install && npm run dev
```

The exhibition opens first. The tool is at `#tool`.

If the files in `data/streaming-history/` change, run `npm run build:exhibit-data` in
`app/` to rebuild the dataset behind the dots.

## Deployment

GitHub Pages hosts the site. A push to `master` that changes `app/` runs the
[deploy workflow](.github/workflows/deploy.yml): it tests and builds the app, then publishes
`app/dist`. The workflow can also be started by hand from the Actions tab.

## What's here

- `app/`: the web app, in Vite, React and TypeScript, with no backend. Features, privacy and
  conventions are in [app/README.md](app/README.md).
- `app/src/dots/`: the dots, as hand-written WebGL points. The exhibition and the tool share
  them.
- `app/src/exhibit/`: the exhibition. The story text is in `captions.ts`.
- `data/streaming-history/`: [my source files](data/streaming-history/README.md), with
  private fields removed.
- `docs/musicbrainz-collection.md`: [how to collect artist countries](docs/musicbrainz-collection.md)
  for a large library.
- `music_taste_analysis.ipynb` and `spotipy_spotify_api.ipynb`: the original 2019
  analysis and data-collection pipeline, kept as written. They use
  [spotipy](https://spotipy.readthedocs.io/) with `playlist_fadel.xlsx` (a 2019 playlist
  snapshot, archived intentionally). To run them: install
  [requirements-notebooks.txt](requirements-notebooks.txt) into a virtualenv and provide
  your own `credential.json` with a Spotify app's `client_id` and `client_secret`
  (it is gitignored, never commit it).

Notebook caveat: since 27 November 2024, Spotify
[restricts several endpoints](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api),
including Audio Features, for new apps and apps still in development mode. The pipeline's
audio-features step needs an app outside those restrictions.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup, the checks and the ground rules.

## License

[MIT](LICENSE).
