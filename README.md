# Spotify Taste Journey

[![CI](https://github.com/fadhilmch/spotify-taste-journey/actions/workflows/app.yml/badge.svg)](https://github.com/fadhilmch/spotify-taste-journey/actions/workflows/app.yml)

Explore your own Spotify history, drawn one play at a time.

**[Open the tool](https://fadhilmch.github.io/spotify-taste-journey/)**

[![The first screen: the import next to a demo history, one dot per play, stacked by month](docs/first-screen.png)](https://fadhilmch.github.io/spotify-taste-journey/)

Import the export that Spotify gives you, or open the demo. Each dot is one play. First the
dots tell a short story, with chapters chosen from what is in your data. Then you arrange
them yourself: by hour, month, week, length, artist or country. Your files are read in your
browser and never uploaded.

![Every artist as a row, from the first play to the last, with one artist lit](docs/explore-lifelines.png)

A few pages look closer: who was on top each year, which songs you played over and over,
what a single day sounded like, and where your artists come from.

![The most played artists of every year, with ribbons between the ranks](docs/rankings.png)

The pictures show the demo, which is invented data. For dots made from a real
history, see [how I used it](https://fadhilmch.github.io/after-work/listening/).

## Design choices

- **One play, one mark.** Most listening recaps show totals. Here every play stays visible,
  and you can point at a dot to see the song, the artist and the time.
- **The same dots in every arrangement.** They move instead of being replaced, so you can
  follow an artist from a stack of months to a line of years.
- **Position carries the data, colour only points.** One highlight colour marks what you
  picked. Other colours appear only when you ask for them, and always with a key.
- **Numbers come from the data.** Every number in the text is computed from your plays. The
  rules are on the "How this is counted" page.

What the charts cannot show:

- An export has no time zone. You choose one zone, and it is used for all years.
- The data does not say why you played something, so the tool does not guess.
- An export has no genres or countries. They come from MusicBrainz, only if you turn it on.
- A dot has the same size for a skipped song and a long one.

## Run it locally

You need Node.js 22 (22.22.2 or newer) and npm:

```sh
cd app && npm install && npm run dev
```

## Deployment

GitHub Pages hosts the site. A push to `master` that changes `app/` runs the
[deploy workflow](.github/workflows/deploy.yml): it tests and builds the app, then publishes
`app/dist`. The workflow can also be started by hand from the Actions tab.

## What's here

- `app/`: the web app, in Vite, React and TypeScript, with no backend. Features, privacy and
  conventions are in [app/README.md](app/README.md).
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
