/**
 * Epic Backend Services (system-to-system) authentication.
 *
 * This is NOT needed for the public sandbox — r4.smarthealthit.org and
 * hapi.fhir.org don't require it. This module is scaffolding for the day
 * you have a real Epic Client ID and want the scheduled job to log in on
 * its own, with no physician or browser involved.
 *
 * Setup, once you have real Epic credentials:
 *   1. Run `npm run generate-keys` to create private_key.pem / public_key.pem
 *   2. Paste public_key.pem's contents into your app's "Backend Systems"
 *      section on fhir.epic.com
 *   3. Fill in EPIC_CLIENT_ID and EPIC_TOKEN_ENDPOINT in your .env file
 *      (the token endpoint is shown on your app's page on fhir.epic.com)
 *   4. Keep private_key.pem out of version control — never commit it,
 *      never paste it into chat, never send it anywhere.
 */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const fs = require("fs");

async function getBackendAccessToken() {
  const clientId = process.env.EPIC_CLIENT_ID;
  const tokenEndpoint = process.env.EPIC_TOKEN_ENDPOINT;
  const privateKeyPath = process.env.PRIVATE_KEY_PATH || "./private_key.pem";

  if (!clientId || !tokenEndpoint) {
    throw new Error("EPIC_CLIENT_ID and EPIC_TOKEN_ENDPOINT must be set in .env before using Backend Services auth.");
  }
  if (!fs.existsSync(privateKeyPath)) {
    throw new Error(`Private key not found at ${privateKeyPath}. Run 'npm run generate-keys' first.`);
  }
  const privateKey = fs.readFileSync(privateKeyPath);

  const assertion = jwt.sign(
    {
      iss: clientId,
      sub: clientId,
      aud: tokenEndpoint,
      jti: crypto.randomUUID(),
    },
    privateKey,
    { algorithm: "RS384", expiresIn: "4m" }
  );

  const res = await fetch(tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: assertion,
    }),
  });

  if (!res.ok) {
    throw new Error(`Token request failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

module.exports = { getBackendAccessToken };
