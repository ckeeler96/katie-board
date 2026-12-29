# Katie Board

A private, self-hosted life dashboard. It runs on a Mac in Docker and is used from a web browser.

**Status:** the backend for Calendar, Bible and Travel works. There is no designed front end yet;
the address below opens an interactive API page for trying things out.

## Start it (Mac, Apple Silicon or Intel)

1. Install and open [Docker Desktop](https://www.docker.com/products/docker-desktop/).
2. In Terminal, in this folder, run `cp .env.example .env`, then `open -e .env` and fill in the
   password and time zone.
3. Run `docker compose up -d --build`.
4. Open <http://localhost:8080>. Run `POST /api/login` first; the other calls then work.

**Phone or iPad:** on the same Wi-Fi, open `http://<mac-name>.local:8080`. The name is in
System Settings → General → Sharing. The Mac must be awake with Docker Desktop running; allow
incoming connections if macOS asks.

The connection is plain HTTP, so use it only on a trusted home network. Do not forward the port to
the internet.

- **Stop:** `docker compose down`. Data is kept. Adding `-v` **deletes all data**.
- **Update:** `git pull && docker compose up -d --build`
- **Change the password:** edit `.env`, then `docker compose up -d`. Every device is signed out.
- **Time zone:** `.env` sets it on first start only. After that use `PATCH /api/settings`.

## Back up and restore

While logged in, open <http://localhost:8080/api/backup> to download everything as one file.
To restore, replacing all current data:

```sh
docker compose down
docker compose run --rm -T app python -m app.backup < ~/Downloads/katie-board-2027-01-01.db
docker compose up -d
```

## What the backend does

- **Calendar** – one-time, all-day and repeating events; change or cancel a single date of a series.
  `GET /api/calendar` also includes trips, flights and Bible readings.
- **Bible** – one-year plans (Genesis to Revelation, or Old and New Testament mixed) and studies of
  individual books, paced or not. Progress, streaks, catch-up rescheduling and notes.
  Uses the 66-book Protestant canon. Bible text is not included.
- **Travel** – trips, flights, places, and `GET /api/travel/map` for the globe.
  `GET /api/travel/flights/{id}/live` gives the plane's position.

**Live tracking** uses [adsb.lol](https://adsb.lol), a free volunteer-run service. When it has no
signal (common over oceans) the position is estimated from the schedule and labelled `estimated`.
Only the flight's callsign is sent, and only around the time of the flight. Set
`LIVE_FLIGHTS=false` to turn it off.

## Development

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest
```
