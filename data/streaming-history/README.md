# Personal streaming history (sanitized)

Fadhil's own Spotify Extended Streaming History, from June 2016 to October 2026. It is
published here on purpose, because the exhibition is built from it.

Only music plays are included, with these fields:

- `ts`, `ms_played`
- `master_metadata_track_name`, `master_metadata_album_artist_name`,
  `master_metadata_album_album_name`, `spotify_track_uri`
- `reason_start`, `reason_end`, `shuffle`, `skipped`, `offline`

All other fields were removed before committing, such as IP address and device. Some plays
are left out by choice, so totals are lower than the full export. The original export is not
part of this repository.

The files hold 165,656 rows. The exhibition shows 161,376 dots, because it skips rows with no
playing time and counts exact duplicates once.

After changing these files, run `npm run build:exhibit-data` in `app/`. It writes the time,
duration and artist of each play to `app/public/exhibit/`. Tracks and albums are not
published on the site.
