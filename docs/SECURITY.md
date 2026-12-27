# Server security settings

This document describes the save service's production security configuration: session cookies,
trusted origins, rate limits, security headers, and proxy trust. TLS termination and static client
serving are wired in the self-hosted deployment described in
[`docs/DEPLOYMENT.md`](DEPLOYMENT.md); production mode assumes browser traffic reaches the server
over HTTPS.

## Production mode

Production mode is explicit. Set `ROGUEISH_PRODUCTION=true` (or pass `production: true` to
`buildApp`). It changes four things:

- Mutating `/v1` requests must carry an `Origin` header that exactly matches a configured HTTPS
  origin.
- Session cookies are marked `Secure` and cannot be configured otherwise.
- HSTS is enabled.
- Missing `Origin` is rejected with `403` and `code: "invalid_origin"`.

With production mode off (the default), local HTTP development and tests keep their existing
behavior: the session cookie is not `Secure`, HSTS is not sent, and a missing `Origin` is allowed for
non-browser test clients. A browser `Origin` that is present is still validated.

Production mode requires `ROGUEISH_PUBLIC_ORIGIN` and/or `ROGUEISH_TRUSTED_ORIGINS`; startup fails
if neither is set, or if an origin is not HTTPS. Origins are exact serialized origins
(`scheme://host[:port]`): no paths, queries, fragments, credentials, wildcards, or subdomain
patterns. Add every extra hostname explicitly.

Production mode also rejects `ROGUEISH_TRUST_PROXY=true` at startup because trusting every
forwarding hop lets a client spoof its address. List the exact proxy addresses or CIDRs instead.

Example production environment:

```bash
ROGUEISH_PRODUCTION=true
ROGUEISH_PUBLIC_ORIGIN=https://rogueish.example
# Optional: additional exact origins
# ROGUEISH_TRUSTED_ORIGINS=https://www.rogueish.example,https://alt.rogueish.example
# These are already on by default in production; set them explicitly for clarity:
ROGUEISH_SECURE_COOKIES=true
ROGUEISH_HSTS=true
# Only when a trusted reverse proxy sits in front of the process:
# ROGUEISH_TRUST_PROXY=loopback
```

A non-browser client (a script, backup check, or test) making a mutating request in production must
send an `Origin` header equal to one of the configured origins. Read requests and `/health` do not
require an `Origin`.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `ROGUEISH_PRODUCTION` | `false` | Enable explicit production mode and its secure defaults. Accepts `true`/`1` or `false`/`0`. |
| `ROGUEISH_PUBLIC_ORIGIN` | unset | Canonical public origin, for example `https://rogueish.example`. Required in production unless trusted origins are set. |
| `ROGUEISH_TRUSTED_ORIGINS` | unset | Comma-separated additional exact origins accepted for browser mutations. |
| `ROGUEISH_SECURE_COOKIES` | `true` in production, otherwise `false` | Add `Secure` to the session cookie and the clearing cookie. Production rejects `false`. |
| `ROGUEISH_HSTS` | `true` in production, otherwise `false` | Send `Strict-Transport-Security: max-age=31536000; includeSubDomains`. |
| `ROGUEISH_TRUST_PROXY` | `false` | Fastify `trustProxy` value used to derive `request.ip`: `true`/`1`, `false`/`0`, or a comma-separated list of proxy addresses or CIDRs such as `loopback` or `127.0.0.1,10.0.0.0/8`. `true`/`1` is rejected in production. |
| `ROGUEISH_RATE_LIMIT_IDENTITY_MAX` | `300` | Identity requests allowed per client IP per window for `POST /v1/players` and `POST /v1/sessions`. |
| `ROGUEISH_RATE_LIMIT_SAVE_MAX` | `600` | Requests allowed per player per window for the other `/v1` endpoints; unauthenticated requests are keyed by client IP. |
| `ROGUEISH_RATE_LIMIT_WINDOW_MS` | `60000` | Fixed window length in milliseconds for both limiters. |
| `ROGUEISH_RATE_LIMIT_MAX_ENTRIES` | `10000` | Maximum keys tracked per limiter before least-recently-used eviction. |

The same settings are available to `buildApp` as `production`, `secureCookies`, `publicOrigin`,
`trustedOrigins`, `hsts`, `trustProxy`, and `rateLimit` (`{ identity: { limit, windowMs }, save:
{ limit, windowMs }, maxEntries }`). Server tests and local tools use these options directly.

## Trusted origins

Every mutating `/v1` request (`POST`, `PUT`, `PATCH`, `DELETE`) is checked centrally before body
parsing, authentication, or rate limiting. A failure returns:

```json
{ "error": "That request did not come from the game's origin.", "code": "invalid_origin" }
```

with status `403`.

In production, an absent `Origin` is rejected and the header must exactly equal a configured HTTPS
origin.

In development and tests, an absent `Origin` is allowed. When trusted origins are configured they
are matched exactly; otherwise the origin hostname must match the request `Host` hostname, with
loopback names (`localhost`, `127.0.0.1`, `[::1]`) allowed to talk to each other so the Vite
development proxy keeps working. Read requests are not origin-checked.

## Session cookies

The session cookie is named `rogueish_session`. It is always `HttpOnly`, `SameSite=Lax`, `Path=/`,
with a 30-day `Max-Age`. When secure cookies are enabled it also has `Secure`. Deleting a player
sends a clearing cookie with `Max-Age=0` and the same `Secure` attribute, so the browser removes the
same cookie it stored.

## Rate limits

Two fixed-window in-memory limiters protect the API:

- Identity endpoints (`POST /v1/players`, `POST /v1/sessions`) are keyed by client IP, so one client
  cannot flood registration or recovery attempts.
- All other `/v1` requests (game list/load/create/save/delete, lease, switch, and player deletion)
  are keyed by the authenticated player id from the session cookie, or by client IP when there is no
  valid session. Players behind the same NAT therefore get independent save buckets, while
  unauthenticated traffic is still capped per IP.

A refused request returns status `429`, `code: "rate_limited"`, and a `Retry-After` header in whole
seconds until the current window resets. Existing quota errors (`slot_quota` and `byte_quota`) keep
their own codes and do not use `Retry-After`.

Each limiter's map is capped at `ROGUEISH_RATE_LIMIT_MAX_ENTRIES`. Expired buckets are swept lazily
and before capacity eviction, and the least recently used key is evicted if the cap is reached, so a
large number of distinct keys cannot grow memory without bound. Limiter state is per process:
restarting the server resets counters, and this is not a shared limiter across instances (v1 is a
single server process).

The defaults allow local development and browser-test bursts. Production operators can lower them
for their traffic; for example:

```bash
ROGUEISH_RATE_LIMIT_IDENTITY_MAX=60
ROGUEISH_RATE_LIMIT_SAVE_MAX=300
```

## Proxy trust assumptions

By default `ROGUEISH_TRUST_PROXY` is false, so `request.ip` is the direct socket peer and
`X-Forwarded-For` is ignored. This is the right setting when the Node process serves HTTPS directly
or sits behind no proxy.

When a reverse proxy is in front of the server, configure exactly the proxy addresses or CIDRs that
may supply forwarding headers, for example:

```bash
ROGUEISH_TRUST_PROXY=loopback
# or
ROGUEISH_TRUST_PROXY=127.0.0.1,10.0.0.0/8
```

The proxy must overwrite or sanitize incoming `X-Forwarded-For`, and the Node listener must not be
reachable directly from untrusted clients. Otherwise a client can spoof the forwarded address and
evade or skew rate limiting. Production mode rejects `ROGUEISH_TRUST_PROXY=true` (and `1`), which
would trust every hop; use explicit addresses or CIDRs. Hop-count values are rejected by this
configuration because Fastify 5 fails closed for them.

`request.ip` is used for rate-limit keys only. Origin checking uses the configured trusted origins
exactly and does not depend on forwarding headers.

## Security headers

Every response, including errors and `/health`, carries:

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |

When HSTS is enabled, responses also carry:

```text
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

HSTS is ignored by browsers on plain HTTP, but production should only be served over HTTPS. Because
`includeSubDomains` is included, disable HSTS with `ROGUEISH_HSTS=false` if sibling subdomains are
not HTTPS-ready.

## Limits

- TLS termination, certificate management, and serving the built client on the same origin are
  deployment concerns outside this slice; production mode only configures application behavior.
- Rate limits are per process and fixed-window, not a distributed or persistent store.
- The limiters count all requests in their bucket, including requests that later fail validation or
  authentication. There is no separate per-key lockout because player keys are high-entropy bearer
  credentials stored only as hashes.
- This slice adds the baseline headers above and optional HSTS, but no Content-Security-Policy.
- `ROGUEISH_TRUST_PROXY=true` trusts all forwarding hops and is rejected in production mode. When
  using a proxy, list only the addresses or CIDRs that may supply forwarded headers.
