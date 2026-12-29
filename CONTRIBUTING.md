# Contributing

Thanks for taking a look. This repo holds the Taste Journey web app (`app/`) and the
original 2019 analysis notebooks. Contributions are welcome as pull requests.

## Setup

You need Node.js 22 (22.22.2 or newer) and npm. Then:

```sh
cd app
npm install
npm run dev
```

The exhibition opens first. Choose "Use your own data" (or open `#tool`), then "Open the
demo". You can see every page of the tool this way, without a Spotify account.

To test with a real export, request "Extended streaming history" on Spotify's Account
Privacy page. Then import the ZIP or its `Streaming_History_Audio*.json` files. They are
read in your browser and never uploaded.

## Before opening a PR

CI runs these checks when `app/` changes. You can run them locally from `app/`:

```sh
npm run lint           # eslint, zero warnings allowed
npm run format:check   # prettier, fix with npm run format
npm test               # vitest unit + component tests
npm run build          # type-check + production build
```

Please keep these green. If you change a shared UI primitive in
`src/ui/primitives.tsx`, extend `src/test/primitives.test.tsx` and check the styling
conventions in [app/README.md](app/README.md#styling-conventions).

## Ground rules

- **Keep private data out.** Never commit credentials, `credential.json`, `.env` files or
  your own listening export. The one exception is
  [`data/streaming-history/`](data/streaming-history/README.md): it is the owner's history,
  published on purpose with private fields removed. The exhibition is built from it. Please
  do not add to it or edit it.
- **Keep visitors' data on their device.** Sending anything to another service needs an
  explicit opt-in. The MusicBrainz section of
  [app/README.md](app/README.md#genres-and-origins-musicbrainz-opt-in) shows how the
  existing one works.
- **Do not guess.** Demo data stays labeled as demo. Artists without a match stay
  without a country or genre.
- **Notebooks stay as written.** The 2019 notebooks are an archive, so please do not
  reformat them. If you get them running again, you can help by pinning versions in
  `requirements-notebooks.txt`.
- Small, focused PRs with a clear description of the change and why.

By contributing, you agree that your contributions are licensed under the
repo's [MIT license](LICENSE).
