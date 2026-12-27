# Self-hosted deployment

rogueish runs as one Node process that serves the built browser client and the save API from one
origin. Docker is not required. Version 1 is a single server instance with one local SQLite file.

## Build and start

Requires Node 22.13+ and pnpm 10.

```bash
pnpm install --frozen-lockfile
pnpm build:all
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite pnpm server:start
```

`pnpm build:all` writes the client to `dist/` and the compiled server to `server/dist/`.
`pnpm server:start` runs `node server/dist/index.js`. Startup logs show the bound URL, whether TLS
is enabled, the client directory (or an API-only warning), and the database path.

With one origin, the same process answers:

- `GET /` and any other unmatched non-API `GET` from `dist/`, falling back to `index.html` for client
  routes. `/v1/*` and `/health` routes keep their existing API behavior; unknown API paths stay JSON
  404s.
- `index.html` with `Cache-Control: no-cache`, and hashed files under `/assets/` with
  `Cache-Control: public, max-age=31536000, immutable`.
- Static files with their content type, including JavaScript, CSS, JSON, SVG, fonts, and
  `application/octet-stream` for unknown extensions.
- Traversal attempts are rejected before they can read outside the client directory, including
  encoded separators, backslashes, malformed escapes, and symlinks that point outside the root.

Check the deployment:

```bash
curl http://127.0.0.1:3000/health
curl -I http://127.0.0.1:3000/
```

Rebuilds are picked up by restarting the process. `index.html` is loaded when the static site is
initialized.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Bind address. Use `0.0.0.0` only behind an appropriate firewall. |
| `PORT` | `3000` | Bind port. `0` chooses a free port and logs the actual one. |
| `ROGUEISH_DB_PATH` | `data/rogueish.sqlite` | SQLite database file, relative to the process working directory unless absolute. Use an absolute deployment path. |
| `ROGUEISH_STATIC_DIR` | Repository `dist/` when it contains `index.html` | Client build directory. When set explicitly, startup fails if it has no `index.html`; when unset and no build exists, the server logs that it is API-only. |
| `ROGUEISH_TLS_CERT` | unset | PEM certificate (or chain) file. |
| `ROGUEISH_TLS_KEY` | unset | PEM private key file. |
| `ROGUEISH_MAX_SLOTS` | shared default | Maximum slots per player. |
| `ROGUEISH_MAX_SNAPSHOT_BYTES` | shared default | Maximum snapshot size. |
| `ROGUEISH_MAX_TOTAL_BYTES` | shared default | Maximum stored bytes per player. |
| `ROGUEISH_LEASE_TTL_MS` | shared default | Play-lease lifetime. |

Set both `ROGUEISH_TLS_CERT` and `ROGUEISH_TLS_KEY` to serve HTTPS. With neither set, the server
serves plain HTTP for local tests. Setting only one is a startup error. Both files must exist, and
the pair is loaded and validated with Node's TLS stack at startup. Relative paths resolve from the
process working directory.

`ROGUEISH_API_URL` is only used by the Vite development proxy; the server does not read it.

## HTTPS

For a reproducible local self-signed pair:

```bash
pnpm cert:dev
```

This writes `.certs/localhost.crt` and `.certs/localhost.key` with `localhost` and `127.0.0.1`
subject alternative names. Both the directory and PEM/key files are ignored by git. Start with that
pair:

```bash
ROGUEISH_TLS_CERT="$PWD/.certs/localhost.crt" \
ROGUEISH_TLS_KEY="$PWD/.certs/localhost.key" \
HOST=127.0.0.1 PORT=3443 \
pnpm server:start
```

Then verify with:

```bash
curl --cacert .certs/localhost.crt https://localhost:3443/health
```

Open `https://localhost:3443` and accept the local certificate to use the browser client. The local
certificate exists for drills only. Production should point the two environment variables at its
real certificate and key files; certificate issuance, renewal, revocation, and file permissions are
the operator's responsibility. Never commit key material. On a server, keep deployment settings in a
root-readable environment file or unit configuration rather than a repository file.

## Process management

The server handles `SIGTERM` and `SIGINT` by closing the HTTP listener, closing the database, and
exiting with code 0. `pnpm server:start` should therefore be supervised rather than run in a shell
that can disappear.

Example `/etc/systemd/system/rogueish.service`:

```ini
[Unit]
Description=rogueish
After=network.target

[Service]
Type=simple
User=rogueish
Group=rogueish
WorkingDirectory=/opt/rogueish
EnvironmentFile=/etc/rogueish.env
ExecStart=/usr/bin/node /opt/rogueish/server/dist/index.js
Restart=on-failure
KillSignal=SIGTERM
TimeoutStopSec=15

[Install]
WantedBy=multi-user.target
```

Example `/etc/rogueish.env`:

```ini
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite
HOST=127.0.0.1
PORT=3000
ROGUEISH_TLS_CERT=/etc/rogueish/tls/fullchain.pem
ROGUEISH_TLS_KEY=/etc/rogueish/tls/privkey.pem
```

Keep the environment file out of the repository and restrict its permissions. Run exactly one
server process against a database file. SQLite is not a shared network filesystem store, and v1 has
no multi-instance lease coordination for horizontal scaling.

## Backup

Backups use Node's built-in `node:sqlite` and SQLite's `VACUUM INTO`, so the database can stay
online. The backup destination must not already exist; the command refuses to overwrite one. Use a
new timestamped name per run.

```bash
BACKUP_DIR=/var/backups/rogueish
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
pnpm db:backup \
  --db /var/lib/rogueish/rogueish.sqlite \
  --out "$BACKUP_DIR/rogueish-$STAMP.sqlite"
```

The command prints JSON with the source, destination, byte count, and creation time. `--db` falls
back to `ROGUEISH_DB_PATH`, then `data/rogueish.sqlite`. An in-memory database cannot be backed up to
a file. A failed backup leaves the destination alone, and an existing backup file is never
overwritten, including when a second run races the first.

The backup is a self-contained SQLite file. Keep it outside the repository (the `backups/` directory
is ignored), restrict its permissions, and copy it off the host if that is part of the deployment's
recovery objective. Backups are not encrypted by this tool. Scheduling, retention, and off-host
replication are not built in; use cron, a systemd timer, or your existing backup system.

## Restore

Restore is explicit and requires downtime. Stop the server and wait for it to exit before starting:

```bash
systemctl stop rogueish
```

Check that no `-wal`, `-shm`, or `-journal` file sits beside the database. The restore tool refuses
while any of those files exists, because replaying a stale WAL over restored data can corrupt it.
After a crash, start the server once so SQLite can recover and checkpoint, stop it cleanly, and then
restore.

```bash
pnpm db:restore \
  --db /var/lib/rogueish/rogueish.sqlite \
  --backup "$BACKUP_DIR/rogueish-20261227T120000Z.sqlite" \
  --yes
```

Without `--yes` the restore makes no changes. With it, the tool:

1. Verifies the backup's SQLite integrity, the game tables (`players`, `sessions`, `slots`,
   `leases`, `idempotency`, and `schema_migrations`), and that at least one migration is recorded.
2. Copies the current database to
   `<database>.pre-restore-<timestamp>.bak` unless `--no-safety-copy` is passed.
3. Copies the backup to a temporary file, validates it again, and atomically replaces the database.

If the target database does not exist, it is created and no safety copy is needed. Start the server
again and check `/health`, then use a recovery code to confirm the player and slots are present. Keep
the safety copy until that check passes.

## Restart and restore drill

The repeatable command-line drill starts the built production entry, serves the client and API from
one origin, creates a player and a saved slot, takes a backup while the server is running, verifies
that a second backup cannot overwrite the first, restarts, confirms player/slot/progress survival,
deletes the player, checks that an unconfirmed restore is refused, restores, restarts, and confirms
the player/slot/progress are back. It uses an ephemeral port and a temporary database, and cleans up
on success.

```bash
pnpm build:all
pnpm drill:restore
```

Run the same drill over the local self-signed HTTPS certificate:

```bash
pnpm cert:dev
ROGUEISH_TLS_CERT="$PWD/.certs/localhost.crt" \
ROGUEISH_TLS_KEY="$PWD/.certs/localhost.key" \
pnpm drill:restore
```

Pass `--keep` to retain the temporary workspace, and therefore its database and backup files, for
investigation.

The browser suite also has a production drill at 1024×768 and 1440×900 in
`tests/e2e/deploymentDrill.spec.ts`. It starts the built server on one origin, uses the recovery code
in a fresh browser, restarts the server, takes a backup, deletes the player through the API, rejects
an unconfirmed restore, restores, and verifies the player and slot through a fresh browser again.

## Verification gates

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test:coverage
pnpm build:all
pnpm test:e2e
```

The server tests cover static/SPA routing, MIME and cache headers, traversal and symlink rejection,
host/port/static/TLS configuration, HTTPS serving with generated certificate material, backup and
restore semantics, sidecar and confirmation guards, and safety copies. The existing API and browser
suites continue to run against their existing servers.

## Limits

- Single instance: no horizontal scaling, no shared network database, no cross-process lease
  coordinator.
- No container image, reverse-proxy configuration, HSTS, or session-cookie `Secure` change in this
  deployment slice. The session cookie remains `HttpOnly` and `SameSite=Lax`; serve the process
  directly over HTTPS and do not expose the plain-HTTP listener.
- No certificate issuance, renewal, rotation, or HSTS management.
- No scheduled backups, retention policy, encryption, or off-host replication.
- Restore requires stopping the server and refuses when WAL/SHM/journal files are present.
- Static serving reads whole files into memory and does not implement range or conditional requests,
  or content compression; hashed assets are immutable and `index.html` is revalidated.
