# Rad-Onc dashboard backend

This is the small server that sits between the dashboard and Epic (or, for
now, the public FHIR sandbox). It does six things:

1. Requires login before showing anything (username/password gate)
2. Logs every access — who, what, when — to `audit.log`
3. Serves the dashboard (`public/index.html`)
4. Logs into a FHIR server and caches today's roster — refreshed on
   startup and every 30 minutes — so the dashboard loads instantly
5. Exposes that cache at `GET /api/roster`
6. Has `/launch` and `/callback` routes ready for a real Epic EHR launch
   once you have a Client ID (they do nothing harmful until then)

It deliberately does **not** keep a permanent patient database. The FHIR
server (Epic, or the sandbox) stays the system of record — this is a
short-term cache, not a second copy of anyone's chart.

## Run it locally, right now, no setup

```
npm install
cp .env.example .env
npm start
```

Open `http://localhost:3000` — you'll land on a login screen. Default
login is `admin` / `changeme` (set in `.env.example`) — **change these in
your own `.env` file** before this ever runs anywhere but your laptop.

It's already pointed at the public SMART Health IT sandbox — no Epic
account, no Client ID, no company needed for this part.

## About the login

This is a basic username/password gate — enough to stop "anyone with the
URL can see it," which is the most obvious gap for a demo. It is **not**
hospital-grade authentication. The real long-term answer, once you're
live with Epic, is that the dashboard should only be reachable through
Epic's own `/launch` flow, which ties access to a physician already
authenticated by the hospital — not a separate password at all. Keep this
login as a fallback/demo gate, not the permanent security model.

## About the audit log

`audit.log` records who logged in, who viewed the roster, and any denied
access attempts — one JSON line per event, with a timestamp, username,
action, and IP address. It never contains patient data itself, only
metadata about access. This is the file you'd show a hospital's security
team if they ask "can you prove who looked at what."

## Do I need a domain?

Yes, for anything beyond your own laptop. Two reasons:

- Epic requires your Redirect URI to be a real `https://` address it can
  reach from the internet.
- A hospital's IT team needs a stable address to point their launch
  button at.

You don't need anything fancy. Either works:

- **Free subdomain from your host** — e.g. `rad-onc-demo.onrender.com`.
  Fine for testing and even for an early sandbox-based demo.
- **A real domain** — around $12/year from Namecheap, Porkbun, or
  similar, pointed at your host (usually just adding a DNS record). Worth
  it once you're presenting to a hospital.

HTTPS is required by Epic and is provided automatically by every host
listed below — you don't configure it yourself.

## Where to actually host this

Any of these work; pick based on comfort level. All have a free or
near-free tier enough for this stage:

- **Render** (render.com) — connect your GitHub repo, it builds and
  deploys automatically, free tier available, easiest for a first deploy.
- **Railway** (railway.app) — similarly simple, usage-based free credits.
- A basic VPS (e.g. DigitalOcean, ~$5/month) — more control, more setup.

Deploying to any of them is roughly:

1. Push this folder to a GitHub repository.
2. Connect that repo in Render/Railway's dashboard.
3. Set the environment variables from `.env.example` in their dashboard
   (not committed to git) — including new, real `DASHBOARD_USERNAME`,
   `DASHBOARD_PASSWORD`, and `SESSION_SECRET` values, not the defaults.
4. It gives you a live URL — that's your domain (or point a custom domain
   at it in their settings).

## Going live with Epic (once you have a Client ID)

1. Run `npm run generate-keys` — creates `private_key.pem` (keep secret,
   never commit it) and `public_key.pem`.
2. Paste `public_key.pem`'s contents into your app's **Backend Systems**
   section on fhir.epic.com.
3. Set these in your host's environment variables:
   - `FHIR_BASE_URL` → your hospital's real Epic FHIR base URL
   - `EPIC_CLIENT_ID` → from fhir.epic.com
   - `EPIC_TOKEN_ENDPOINT` → shown on your app's page on fhir.epic.com
   - `REDIRECT_URI` → `https://your-actual-domain.com/callback`
4. Give the hospital your Launch URL: `https://your-actual-domain.com/launch`
   — this is what their Epic analyst pastes into their button config.
5. The `/callback` route currently just confirms it received a code — the
   actual token exchange (trading that code for an access token) still
   needs to be written in. Ask for that whenever you're ready for it —
   it's a small addition to `server.js`.

## Files in this folder

- `server.js` — the Express app: login, audit logging, roster cache,
  scheduled job, launch routes
- `audit.js` — writes access events to `audit.log`
- `fhir.js` — fetches and maps Patient resources from any FHIR R4 server
- `backendAuth.js` — Backend Services JWT login (for the scheduled job,
  once you have real Epic credentials)
- `generate-keys.js` — one-time RSA key pair generator
- `public/index.html` — the dashboard itself
- `public/login.html` — the login screen
- `.env.example` — copy to `.env` and fill in as you go
