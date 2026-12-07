# Tabula

**Self-hosted, Milanote-style visual boards for game design documents and creative planning.**
Notes, images, links, columns, to-dos, mind maps, sketches and nested boards on an infinite canvas, with live
collaboration, sharing links, comments and a browser clipper. Tabula is a fork of [Notak](https://github.com/Anonym0os/notak)
(AGPL-3.0).

![A game design document board in Tabula](docs/captures/gdd.en.png)

## What this fork adds to Notak

| | |
|---|---|
| **Game-design templates** | 13 templates: a game design document hub, brainstorming, character profile, character relationships, story outline, moodboard, storyboard, level design, worldbuilding, mechanics, game flow, marketing plan and art bible. "Keep example content" fills them with sample cards. |
| **Web clipper** | A Chrome and Firefox extension (`apps/clipper`): save the page, a selection, an image or a link to any board, from the toolbar, the right-click menu or <kbd>Alt+Shift+S</kbd>. Signs in with a personal access token. |
| **Version history** | Named versions plus automatic snapshots of each board, restored live for everyone on it. |
| **Tasks view** | `/taches`: every to-do across all your boards in one list, tick them off from there. |
| **Comments panel** | One panel per board with every thread (cards, attachments, margins, PDFs, mind-map topics) and unread state. |
| **Large uploads** | Chunked, resumable uploads up to 256 MB per file by default (`NOTAK_FICHIER_MAX_MO`), friendly to tunnels and proxies with request size limits. |
| **Embeds** | Sketchfab models play inside cards, alongside Notak's YouTube, Vimeo, Figma and others. |
| **Turkish** | Full Turkish interface next to English and French, picked from the browser or in Settings. |
| **Account settings** | Change your password from Settings (it signs out your other sessions); mobile settings layout fixes. |
| **Look** | Card corner radii and resize handling ported from [Inkadra](https://github.com/inkadra/inkadra) (MPL-2.0). |

Everything else comes from Notak: accounts and team spaces, live cursors and presence, sharing by address or link
(view-only, password or expiring links), activity and notifications, search, mind maps, PDF annotation, export,
encryption at rest and offline caching. The full feature list is in [`docs/FONCTIONNALITES.md`](docs/FONCTIONNALITES.md)
(in French).

## Self-host

Two containers: Tabula serves the app, the API and live collaboration on port 3005, and
[OpenFGA](https://openfga.dev) evaluates permissions. Data (a SQLite database and uploaded files) lives in a Compose
volume. There is no published image for this fork, so you build it from source (Docker Compose 2.24 or later):

```bash
git clone https://github.com/verusferro/tabula.git && cd tabula
printf 'NOTAK_ORIGINE=https://boards.example.com\nNOTAK_ADMINS=you@example.com\n' > .env
docker compose -f compose.yaml -f compose.source.yaml up -d --build
```

Put an HTTPS reverse proxy (Caddy, nginx, a Cloudflare tunnel) in front of `localhost:3005`: the session cookie is
`Secure`. To try it over plain HTTP on your own machine, put `NOTAK_COOKIE_SECURISE=0` and `NOTAK_RELAIS=0` in the
`.env` and leave out `NOTAK_ORIGINE`.

The environment variables keep their `NOTAK_` prefix. The ones you are most likely to want:

| Variable | Effect |
|---|---|
| `NOTAK_ORIGINE` | The public address, `https://` plus host name, no trailing `/`. |
| `NOTAK_ADMINS` | Comma-separated admin addresses. |
| `NOTAK_INSCRIPTIONS=fermees` | Closes sign-ups: only people you invite get an account. |
| `NOTAK_CLE` or `NOTAK_CLE_FICHIER` | Encrypts board content and files on disk (AES-256-GCM). Make the key with `openssl rand -base64 32` and keep a copy off the server: **lose the key, lose the data**. |
| `NOTAK_FICHIER_MAX_MO` | Upload size cap in MB (default 256). |
| `NOTAK_SMTP_URL`, `NOTAK_EXPEDITEUR` | Sends password-reset and verification emails. Without them, the links go to the server log. |
| `NOTAK_GOOGLE_ID`, `NOTAK_GOOGLE_SECRET` | Adds "Continue with Google" (same for `MICROSOFT` and `GITHUB`). |
| `PEXELS_API_KEY` | Enables the photo library in the Image panel. |

To update: `git pull`, then the same `docker compose … up -d --build`. Before each database migration the server keeps a
copy as `notak.db.avant-<n>` in the data volume. Backups, rollback, closed sign-ups and the rest:
[`docs/AUTO-HEBERGER.md`](docs/AUTO-HEBERGER.md) (in French).

Passwords are stored as Argon2id hashes with a per-password random salt.

## Web clipper

```bash
bun install
bun run --cwd apps/clipper build
```

This writes the unpacked extensions to `apps/clipper/dist/chrome` and `apps/clipper/dist/firefox`, plus zips in
`apps/clipper/release/`. In Chrome, load `dist/chrome` from `chrome://extensions` with developer mode on. Firefox
(140 or later) needs a signed build for permanent installs: sign `dist/firefox` with `web-ext sign --channel unlisted`.
In the extension's options, enter your server's address and a personal token, made from the account menu under
**Send to Tabula** (`/envoyer`).

## Develop

You need [Bun](https://bun.sh) 1.3 and Node 22.18 or later.

```bash
bun install
bun run serveur             # terminal 1: API, accounts and live sync on :3005
bun run dev                 # terminal 2: the app, proxied to the server
```

Checks: `bun run typecheck` and `bun run test`. The architecture is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
The code, comments and design notes are in French (`creerTableau`, `toile`, `modeles`…), as in Notak;
[`CONTRIBUTING.md`](CONTRIBUTING.md) has a short glossary.

| Path | What |
|---|---|
| `packages/tableau` | The core: canvas, elements, history, the Yjs store, templates (`src/modeles`) |
| `apps/web` | The web app |
| `apps/serveur` | The server (Hono, Hocuspocus, SQLite, Better Auth, OpenFGA) |
| `apps/clipper` | The browser extension |

The code still carries Notak's local edition, desktop app and iOS build (`apps/site`, `apps/bureau`); this fork does
not build or ship them.

## Credits and license

Tabula is a fork of [Notak](https://github.com/Anonym0os/notak) by Anonym0os, licensed AGPL-3.0, and stays under
AGPL-3.0: if you run a modified version for others, publish its source. Card styling and resize code ported from
[Inkadra](https://github.com/inkadra/inkadra) keep their MPL-2.0 terms.
