# Collecting artist metadata from MusicBrainz

`app/scripts/enrich-musicbrainz.mjs` looks up each artist in your own Spotify export on MusicBrainz and saves the raw results to a local file. It needs Node.js 18 or newer and no installs. Run it from the root of this repository. For a small library you do not need it: the lookup button in the app does the same.

```sh
node app/scripts/enrich-musicbrainz.mjs <folder-with-Streaming_History_Audio_*.json> artists.jsonl
```

## Privacy

- Only artist names are sent to musicbrainz.org. Like any web request, it also sees your IP address and the script's user-agent line, which names this project.
- Run it locally. The output file contains your artist names and your minutes for each one, so keep it private and never commit it. `artists.jsonl` and `history/` are in `.gitignore` for that reason.

## Behaviour

- Pace: about one request per second, MusicBrainz's published limit. Each request times out after 30 seconds and is tried up to 6 times with growing waits. A full library takes hours; the time depends on your connection.
- Resumable: stop with Ctrl+C and run the same command again. Artists already in the file are skipped. A half-written last line is removed first.
- The last line says `COMPLETE: N/N` or `INCOMPLETE: ... artists missing` (exit code 2). Counts only include artists in the history you pointed at. If it finds no artist names it exits with code 1.

## What the file holds

One line per artist name. It holds your minutes for that artist and up to five raw search candidates with their score and fields (such as name, aliases, country, area, type, life-span and tags). The script does not pick the right candidate. The app does that when you load the file.

## Using the file in the app

Open the tool (`#tool`), load your export, then go to Close-ups, Origins and genres. Select **Choose collection file**. Pick `artists.jsonl` (a gzipped copy works too). The app reads it in your browser, nothing is uploaded, and the file is not stored. It keeps only the country of artists that are in your loaded history, and only when the match is clear:

- the candidate scores 100,
- its name or an alias equals the artist name (ignoring case, spacing and curly apostrophes),
- no other candidate also scores 100,
- MusicBrainz has a country for it.

The live lookup uses the same name rule. The page counts what was left out: not found, no exact name or alias match, tied for the top score, or no country on record. This is still a name match, so an artist with the same name can be placed in the wrong country.

Tags in the file are ignored because of the licence below. Genres come only from the live lookup. No collection file is committed to this repository, and loading a new history clears any loaded origins.

## Licence

Country, area, type and life-span are CC0. Tags and genres are CC BY-NC-SA 3.0 (https://musicbrainz.org/doc/About/Data_License). The search returns community tags, not MusicBrainz's curated genre list. Do not add tags to this repository without checking the licence.
