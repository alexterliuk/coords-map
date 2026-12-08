# Coords Map

Paste coordinates (decimal or MGRS) with descriptions, then get a shareable map link (`/maps#<id>`). The link expires after 72 hours.

## Run

```bash
npm install   # also copies Leaflet + mgrs into public/ (postinstall)
npm start     # http://localhost:3000
npm run dev   # same, restarts on file changes
npm test      # parser + API tests
```

Environment variables:

| Var       | Default        | Meaning                    |
|-----------|----------------|----------------------------|
| `PORT`    | `3000`         | HTTP port                  |
| `DB_PATH` | `data/maps.db` | SQLite file (dir is created) |

## How it works

- **`public/js/parser.js`**: splits text into blocks on blank lines and finds decimal and MGRS coordinates. It also accepts MGRS typed with Cyrillic look-alike letters. It runs in the browser and in the Node tests.
- **`src/app.js`**: `POST /api/maps {text}` stores the text and returns `{id, expiresAt}`. `GET /api/maps/:id` returns the record, or 404 if it is unknown or expired.
- **`src/server.js`**: starts the server and deletes expired rows every 10 minutes.
- **`public/maps.html` + `js/maps.js`**: reads the id from the hash, then shows either the map (Leaflet + OpenStreetMap tiles) or the "has been removed" screen.

The server stores only the raw text. Parsing happens in the browser, so parser changes also apply to existing links.

## Deploy (Fly.io)

The app runs on one Fly machine, with the SQLite file on a 1 GB volume mounted at `/data`. It stays on one machine because a volume can attach to only one machine at a time.

```bash
fly auth login
fly apps create <unique-name>          # then set the same name as `app` in fly.toml
fly volumes create coords_data --region fra --size 1
fly deploy --ha=false                  # builds the Dockerfile on Fly's servers
fly open
```

To update, run `fly deploy` again; the volume keeps existing maps. Use `fly logs` to see the logs.
