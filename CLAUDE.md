# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Steps from `task.txt`: (1) mockup is done (Design canvas https://claude.ai/artifact/LwnJTncsHpz7ZCMmsQdkGt), (2) app is built, (3) host chosen: Fly.io (`Dockerfile`, `fly.toml`, single machine + volume `coords_data` at `/data`), (4) deploy steps are in README.

### Where we stopped (2026-12-27)
- The app works locally. The user reviewed it and translated the interface to Ukrainian; keep all user-facing text (including API errors shown in the form) in Ukrainian.
- Not deployed yet. flyctl is installed (`~/.fly/bin`) and the user is logged in, but Fly reports that the trial has ended. Next:
  1. The user adds a credit card at https://fly.io/trial.
  2. Claude runs `fly apps create coords-map`. App names are globally unique: if it is taken, the user picks another one; update `app` in `fly.toml`.
  3. Then Claude runs `fly volumes create coords_data --region fra --size 1`, `fly deploy --ha=false`, and checks the live site.
- The user chose Fly.io over Heroku because Heroku's disk is wiped on restart (SQLite would lose maps) and it costs about twice as much.

## Commands

- `npm install`: also runs `scripts/copy-vendor.js` (postinstall), which copies Leaflet and `mgrs.esm.js` into `public/vendor/` and `public/js/vendor/` (gitignored). Rerun `node scripts/copy-vendor.js` if those are missing.
- `npm start` / `npm run dev` (node --watch). Env: `PORT` (3000), `DB_PATH` (`data/maps.db`).
- `npm test`: runs `node --test test/*.test.js`. Run a single test with `node --test --test-name-pattern="MGRS" test/parser.test.js`.

## Architecture

Node ≥20, ESM (`"type": "module"`), Express 5, better-sqlite3, and a vanilla-JS frontend with no build step.

- `src/app.js`: `createApp({ db, now })` takes the DB and the clock as arguments so tests can use `:memory:` and a fake clock. It serves the API plus `public/`, and `/maps` returns `maps.html`.
- `src/db.js`: one `maps` table. Reads filter on `expires_at > now`, so expired rows are hidden even before `purgeExpired` (runs every 10 min in `server.js`) deletes them.
- `public/js/parser.js`: shared by the browser and the tests. It imports mgrs by a relative path, which is why the vendor copy exists. The server stores only raw text and never parses it.
- Base layers (`addBaseLayers` in `public/js/maps.js`): Satellite (Esri World Imagery plus Esri place labels, the default) and Map (OSM), with the choice saved in localStorage. The user chose Esri over Google Maps because Google needs an API key with billing attached.
- `public/js/utils.js`: Ukrainian plural forms for the coordinate and place counts.
- `public/maps.html`: holds two views, map and removed. The id comes from `location.hash`, so the server never sees it on page load.

## What is being built

A "paste coordinates → get a shareable map" web app; full spec in `task.txt`.

### Input parsing (the tricky part)
- Blocks are separated by a blank line. A description may come before or after the coordinates, and one block can hold several coordinates.
- Formats: decimal `lat, lon` / `lat lon` with optional trailing `;`, `,` or text (`- АВ` becomes the marker's note), and MGRS with any spacing (`37 UCR 05036 39200`, `37UCR0172740294`, `37U CR 91857 55007`).
- The text is often Cyrillic, so keep UTF-8 throughout.

## Working with this user
The user is a mid-level software engineer: add short comments explaining the logic in the code (not exhaustive docs).
