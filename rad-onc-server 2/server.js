/**
 * Rad-Onc dashboard backend.
 *
 * What this server does:
 *  1. Requires login before showing the dashboard or roster data (#2)
 *  2. Logs every access — who, what, when — to audit.log (#3)
 *  3. Serves the dashboard (public/index.html)
 *  4. Refreshes a short-term, in-memory roster cache from a FHIR server
 *     (the public sandbox by default) on startup and every 30 minutes
 *  5. Exposes that cache at GET /api/roster for the dashboard to read
 *  6. Provides /launch and /callback routes — scaffolding for a real
 *     Epic EHR-launch flow, once you have a Client ID (see README.md)
 *
 * This server intentionally does NOT keep a permanent patient database.
 * Epic (or the sandbox) stays the system of record; this cache just
 * holds "today's roster" temporarily so the dashboard loads instantly.
 *
 * NOTE on the login below: it's a basic username/password gate meant to
 * close the "anyone with the URL can see it" hole today. It is NOT a
 * substitute for real hospital-grade auth — the real answer, once you're
 * live with Epic, is that the dashboard should only be reachable through
 * Epic's own launch flow (/launch), which ties access to a physician
 * already authenticated by the hospital. Keep this login as a fallback /
 * demo gate, not the permanent security model.
 */

require("dotenv").config();
const express = require("express");
const session = require("express-session");
const path = require("path");
const crypto = require("crypto");
const cron = require("node-cron");
const { fetchRosterFromFhir } = require("./fhir");
const { logAccess } = require("./audit");

const app = express();
const PORT = process.env.PORT || 3000;
const FHIR_BASE_URL = process.env.FHIR_BASE_URL || "https://r4.smarthealthit.org";
const DASHBOARD_USERNAME = process.env.DASHBOARD_USERNAME || "admin";
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD || "changeme";

let rosterCache = { patients: [], fetchedAt: null, error: null };

async function refreshRoster() {
  try {
    const patients = await fetchRosterFromFhir(FHIR_BASE_URL);
    rosterCache = { patients, fetchedAt: new Date().toISOString(), error: null };
    console.log(`[roster] refreshed ${patients.length} patients at ${rosterCache.fetchedAt}`);
  } catch (err) {
    rosterCache = { ...rosterCache, error: err.message };
    console.error("[roster] refresh failed:", err.message);
  }
}

refreshRoster();
cron.schedule("*/30 * * * *", refreshRoster);

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "change-this-in-your-.env-file",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", maxAge: 8 * 60 * 60 * 1000 }, // 8-hour session
  })
);

/* ---------------------------------------------------------------- */
/* Login (#2 access control)                                         */
/* ---------------------------------------------------------------- */

function requireLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  logAccess({ user: null, action: `denied ${req.method} ${req.path}`, ip: req.ip });
  if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Not logged in." });
  return res.redirect("/login.html");
}

app.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  if (username === DASHBOARD_USERNAME && password === DASHBOARD_PASSWORD) {
    req.session.user = username;
    logAccess({ user: username, action: "login success", ip: req.ip });
    return res.json({ ok: true });
  }
  logAccess({ user: username || "unknown", action: "login failed", ip: req.ip });
  res.status(401).json({ error: "Invalid credentials." });
});

app.post("/logout", (req, res) => {
  const user = req.session && req.session.user;
  req.session.destroy(() => {
    logAccess({ user, action: "logout", ip: req.ip });
    res.json({ ok: true });
  });
});

// login.html itself must stay reachable without being logged in yet.
app.use("/login.html", express.static(path.join(__dirname, "public", "login.html")));

// Everything else in /public (the dashboard) requires login.
app.use(requireLogin, express.static(path.join(__dirname, "public")));

/* ---------------------------------------------------------------- */
/* Roster API                                                         */
/* ---------------------------------------------------------------- */

app.get("/api/roster", requireLogin, (req, res) => {
  logAccess({ user: req.session.user, action: "viewed roster", ip: req.ip });
  res.json(rosterCache);
});

app.get("/api/roster/refresh", requireLogin, async (req, res) => {
  logAccess({ user: req.session.user, action: "manually refreshed roster", ip: req.ip });
  await refreshRoster();
  res.json(rosterCache);
});

/* ---------------------------------------------------------------- */
/* EHR launch scaffolding — only relevant once you have a real Epic  */
/* Client ID. Safe to leave in place; it does nothing until then.    */
/* ---------------------------------------------------------------- */

app.get("/launch", async (req, res) => {
  const { iss, launch } = req.query;
  if (!iss || !launch) {
    return res
      .status(400)
      .send("Missing iss or launch parameter — this endpoint is meant to be called by Epic's EHR launch, not visited directly.");
  }
  if (!process.env.EPIC_CLIENT_ID) {
    return res
      .status(501)
      .send("EPIC_CLIENT_ID isn't configured yet. This route will work once you have a real Epic app registered — see README.md.");
  }
  try {
    const discoveryRes = await fetch(`${iss.replace(/\/+$/, "")}/.well-known/smart-configuration`);
    const smartConfig = await discoveryRes.json();
    const authorizeUrl = new URL(smartConfig.authorization_endpoint);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", process.env.EPIC_CLIENT_ID);
    authorizeUrl.searchParams.set("redirect_uri", process.env.REDIRECT_URI || `${req.protocol}://${req.get("host")}/callback`);
    authorizeUrl.searchParams.set("launch", launch);
    authorizeUrl.searchParams.set("scope", "launch openid fhirUser patient/*.read");
    authorizeUrl.searchParams.set("aud", iss);
    authorizeUrl.searchParams.set("state", crypto.randomUUID());
    logAccess({ user: null, action: "epic launch initiated", ip: req.ip });
    res.redirect(authorizeUrl.toString());
  } catch (err) {
    res.status(500).send("Could not discover this FHIR server's login endpoint: " + err.message);
  }
});

app.get("/callback", async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).send("No authorization code received.");
  // Real token exchange (POST to the token endpoint with this code) goes
  // here once EPIC_CLIENT_ID is configured — see README.md "Going live".
  logAccess({ user: null, action: "epic callback received code", ip: req.ip });
  res.send("Authorization code received. Token exchange isn't wired up yet — see README.md 'Going live with Epic'.");
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Dashboard: http://localhost:${PORT} (login required)`);
  console.log(`Default login — username: ${DASHBOARD_USERNAME}, password: ${DASHBOARD_PASSWORD} (change these in .env!)`);
});
