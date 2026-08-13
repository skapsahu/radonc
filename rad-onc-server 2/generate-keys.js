/**
 * Generates an RSA key pair for Epic Backend Services authentication.
 * Run this once: npm run generate-keys
 *
 * private_key.pem  -> stays on this server, forever. Never share it,
 *                      never commit it to git, never paste it anywhere.
 * public_key.pem   -> paste its contents into your app's "Backend
 *                      Systems" section on fhir.epic.com.
 */

const crypto = require("crypto");
const fs = require("fs");

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

fs.writeFileSync("private_key.pem", privateKey, { mode: 0o600 });
fs.writeFileSync("public_key.pem", publicKey);

console.log("Generated private_key.pem and public_key.pem in this folder.\n");
console.log("Next steps:");
console.log("1. Open public_key.pem, copy its full contents.");
console.log("2. Paste it into your app's Backend Systems config on fhir.epic.com.");
console.log("3. Never commit private_key.pem to git or share it with anyone, including me.");
