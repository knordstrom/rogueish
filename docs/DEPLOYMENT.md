# Self-hosted deployment

rogueish runs as one Node process that serves the built browser client and the save API from one
origin. Docker is not required. Version 1 is a single server instance with one local SQLite file.

## Build and start

Requires Node 22.13+ and pnpm 10.

```bash
pnpm install --frozen-lockfile
pnpm build:all
```

`pnpm build:all` writes the client to `dist/` and the compiled server to `server/dist/`.
`pnpm server:start` runs `node server/dist/index.js`.

A local, non-production server is loopback-only over plain HTTP:

```bash
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite pnpm server:start
```

A public deployment must enable production security mode and use HTTPS, either directly or behind a
TLS-terminating reverse proxy:

```bash
ROGUEISH_PRODUCTION=true \
ROGUEISH_PUBLIC_ORIGIN=https://game.example \
ROGUEISH_TLS_CERT=/etc/rogueish/tls/fullchain.pem \
ROGUEISH_TLS_KEY=/etc/rogueish/tls/privkey.pem \
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite \
HOST=0.0.0.0 PORT=3000 \
pnpm server:start
```

Production mode makes session cookies `Secure`, enables HSTS, requires mutating `/v1` requests to
carry a matching `Origin`, and applies the rate limits described in
[`docs/SECURITY.md`](SECURITY.md). Startup fails closed if the deployment combination is ambiguous:

- A TLS certificate/key requires `ROGUEISH_PRODUCTION=true`.
- Without production mode, `HOST` must be a loopback address.
- Production mode requires an HTTPS public/trusted origin.
- Production without its own TLS listener must bind a loopback `HOST` and set
  `ROGUEISH_TRUST_PROXY` to the TLS-terminating proxy's address or CIDR.
- `ROGUEISH_TRUST_PROXY=true` (or `1`) is rejected in production; list explicit proxy addresses or CIDRs.

Startup logs show the bound URL, static client directory or API-only warning, database path, TLS
state, and whether production security mode is on.

With one origin, the same process answers:

- `GET /` and any other unmatched non-API `GET` from `dist/`, falling back to `index.html` for client
  routes. `/v1/*` and `/health` routes keep their existing API behavior; unknown API paths,
  including percent-encoded API prefixes, stay JSON 404s.
- `index.html` with `Cache-Control: no-cache`, and hashed files under `/assets/` with
  `Cache-Control: public, max-age=31536000, immutable`.
- Static files with their content type, including JavaScript, CSS, JSON, SVG, fonts, and
  `application/octet-stream` for unknown extensions.
- Traversal attempts are rejected before they can read outside the client directory, including
  encoded separators, backslashes, malformed escapes, and symlinks that point outside the root.
  `index.html` itself must resolve inside the client directory.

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
| `HOST` | `127.0.0.1` | Bind address. Non-production binds must be loopback. |
| `PORT` | `3000` | Bind port. `0` chooses a free port and logs the actual one. |
| `ROGUEISH_DB_PATH` | `data/rogueish.sqlite` | SQLite database file, relative to the process working directory unless absolute. Use an absolute deployment path. `:memory:` is supported for local tests. |
| `ROGUEISH_STATIC_DIR` | Repository `dist/` when it contains `index.html` | Client build directory. When set explicitly, startup fails if it has no `index.html`; when unset and no build exists, the server logs that it is API-only. |
| `ROGUEISH_TLS_CERT` | unset | PEM certificate (or chain) file. Requires production mode. |
| `ROGUEISH_TLS_KEY` | unset | PEM private key file. Requires production mode. |
| `ROGUEISH_PRODUCTION` | `false` | Explicit production security mode (`true`/`1` or `false`/`0`). |
| `ROGUEISH_PUBLIC_ORIGIN` | unset | Canonical public origin, for example `https://game.example`. Required in production unless trusted origins are set. |
| `ROGUEISH_TRUSTED_ORIGINS` | unset | Comma-separated additional exact origins accepted for browser mutations. |
| `ROGUEISH_TRUST_PROXY` | `false` | Trusted reverse-proxy addresses or CIDRs. `true`/`1` is rejected in production. |
| `ROGUEISH_SECURE_COOKIES` | `true` in production, otherwise `false` | Adds `Secure` to session cookies. Production rejects `false`. |
| `ROGUEISH_HSTS` | `true` in production, otherwise `false` | Sends HSTS. Disable only if sibling subdomains are not HTTPS-ready. |
| `ROGUEISH_RATE_LIMIT_IDENTITY_MAX` | `300` | Identity requests per client IP per window. |
| `ROGUEISH_RATE_LIMIT_SAVE_MAX` | `600` | Save requests per player per window. |
| `ROGUEISH_RATE_LIMIT_WINDOW_MS` | `60000` | Fixed rate-limit window. |
| `ROGUEISH_RATE_LIMIT_MAX_ENTRIES` | `10000` | Maximum tracked keys per limiter. |
| `ROGUEISH_MAX_SLOTS` | shared default | Maximum slots per player. |
| `ROGUEISH_MAX_SNAPSHOT_BYTES` | shared default | Maximum snapshot size. |
| `ROGUEISH_MAX_TOTAL_BYTES` | shared default | Maximum stored bytes per player. |
| `ROGUEISH_LEASE_TTL_MS` | shared default | Play-lease lifetime. |

Set both `ROGUEISH_TLS_CERT` and `ROGUEISH_TLS_KEY` to serve HTTPS directly. Setting only one is a
startup error. Both files must exist, and the pair is loaded and validated with Node's TLS stack at
startup. Relative paths resolve from the process working directory.

Origins are exact serialized origins: no paths, queries, fragments, credentials, wildcards, or
subdomain matching. Production accepts only HTTPS origins. Non-browser clients that mutate state in
production must send an `Origin` header equal to one of the configured origins.

`ROGUEISH_API_URL` is only used by the Vite development proxy; the server does not read it. See
[`docs/SECURITY.md`](SECURITY.md) for the complete origin, cookie, header, and rate-limit rules.

## HTTPS

For a reproducible local self-signed pair:

```bash
pnpm cert:dev
```

This writes `.certs/localhost.crt` and `.certs/localhost.key` with `localhost` and `127.0.0.1`
subject alternative names. Both the directory and PEM/key files are ignored by git. TLS is a
production listener, so local HTTPS also needs production mode and a matching public origin:

```bash
ROGUEISH_PRODUCTION=true \
ROGUEISH_PUBLIC_ORIGIN=https://localhost:3443 \
ROGUEISH_TLS_CERT="$PWD/.certs/localhost.crt" \
ROGUEISH_TLS_KEY="$PWD/.certs/localhost.key" \
HOST=127.0.0.1 PORT=3443 \
pnpm server:start
```

Then verify with:

```bash
curl --cacert .certs/localhost.crt https://localhost:3443/health
```

Open `https://localhost:3443` and accept the local certificate to use the browser client. Use an
origin that exactly matches the browser URL; `https://localhost:3443` and `https://127.0.0.1:3443`
are different origins. The local certificate exists for drills only. Production should point the two
environment variables at its real certificate and key files; certificate issuance, renewal,
revocation, and file permissions are the operator's responsibility. Never commit key material. On a
server, keep deployment settings in a root-readable environment file or unit configuration rather
than a repository file.

## Process management

The server handles `SIGTERM` and `SIGINT` by closing the HTTP listener, closing the database, and
exiting with code 0. `pnpm server:start` should therefore be supervised rather than run in a shell
that can disappear.

Example `/etc/systemd/system/rogueish.service` for direct TLS:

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

Example `/etc/rogueish.env` for direct TLS:

```ini
ROGUEISH_PRODUCTION=true
ROGUEISH_PUBLIC_ORIGIN=https://game.example
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite
HOST=0.0.0.0
PORT=3000
ROGUEISH_TLS_CERT=/etc/rogueish/tls/fullchain.pem
ROGUEISH_TLS_KEY=/etc/rogueish/tls/privkey.pem
# ROGUEISH_TRUSTED_ORIGINS=https://www.game.example
```

For a TLS-terminating reverse proxy, keep the Node listener on loopback and name exactly the proxy
addresses or CIDRs that may supply forwarding headers:

```ini
ROGUEISH_PRODUCTION=true
ROGUEISH_PUBLIC_ORIGIN=https://game.example
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite
HOST=127.0.0.1
PORT=3000
ROGUEISH_TRUST_PROXY=loopback
```

The proxy must terminate TLS, overwrite or sanitize incoming `X-Forwarded-For`, and keep the Node
listener unreachable from untrusted clients. Do not set `ROGUEISH_TRUST_PROXY=true` (or `1`) in
production; production mode rejects it. A non-loopback `HOST` without a TLS certificate/key is also
rejected.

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
a file. A failed backup leaves the destination alone. The finished file is published with an atomic
no-replace hard link, so a destination that appears after the initial check still cannot be
overwritten. The published backup and safety copy are tightened to owner-only permissions (`0600`).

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
   `<database>.pre-restore-<timestamp>.bak` unless `--no-safety-copy` is passed. The safety copy is
   also owner-only.
3. Copies the backup to a temporary file, validates it again, preserves the existing target file's
   mode (or uses `0600` for a new file), syncs it, and atomically replaces the database.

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

The plain-HTTP drill runs in explicit development mode (`ROGUEISH_PRODUCTION=false`). Run the same
drill over the local self-signed HTTPS certificate; the drill then enables production mode with its
chosen HTTPS origin, and its API calls send the required `Origin` header:

```bash
pnpm cert:dev
ROGUEISH_TLS_CERT="$PWD/.certs/localhost.crt" \
ROGUEISH_TLS_KEY="$PWD/.certs/localhost.key" \
pnpm drill:restore
```

Pass `--keep` to retain the temporary workspace, and therefore its database and backup files, for
investigation.

The browser suite also has a production HTTPS drill at 1024×768 and 1440×900 in
`tests/e2e/deploymentDrill.spec.ts`. It generates a self-signed certificate, starts the built server
in production mode with a matching HTTPS origin, uses the recovery code in a fresh browser, restarts
the server, takes a backup, deletes the player, verifies recovery is refused, rejects an unconfirmed
restore, restores, and verifies the player and slot through a fresh browser again.

## Verification gates

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test:coverage
pnpm build:all
pnpm test:e2e
pnpm drill:restore
```

The server tests cover static/SPA routing, MIME and cache headers, traversal, encoded API-prefix and
symlink containment, host/port/static/TLS configuration, fail-closed deployment combinations, HTTPS
serving with generated certificate material, backup and restore semantics, atomic no-replace
publishing, permissions, sidecar and confirmation guards, and safety copies. The browser suite
continues to run against its existing servers plus the HTTPS production deployment drill.

## Limits

- Single instance: no horizontal scaling, no shared network database, no cross-process lease
  coordinator.
- No container image or reverse-proxy configuration is supplied. Operators must supply and maintain
  their TLS proxy, firewall, and forwarding-header sanitation.
- No certificate issuance, renewal, or rotation management. HSTS can be disabled explicitly, but
  secure cookies cannot be disabled in production.
- No scheduled backups, retention policy, encryption, or off-host replication. Backup file modes are
  owner-only, but the backup directory and key files still need operator-controlled permissions.
- Restore requires stopping the server and refuses when WAL/SHM/journal files are present.
- Static serving reads whole files into memory and does not implement range or conditional requests,
  or content compression; hashed assets are immutable and `index.html` is revalidated.
- Rate limiting is per process and resets on restart; `ROGUEISH_TRUST_PROXY` must match the real
  proxy path or rate-limit keys can be spoofed.
