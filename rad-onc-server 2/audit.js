/**
 * Audit logging.
 *
 * Logs WHO accessed WHAT and WHEN — never the patient data itself. This is
 * the record a hospital will ask to see during a security review: "prove
 * you can tell us who looked at what." It's metadata about access, not a
 * copy of anyone's chart, so it doesn't conflict with the "don't store
 * patient data" rule elsewhere in this project.
 *
 * Writes to audit.log as one JSON line per event (easy to grep, easy to
 * ship to a real logging service later).
 */

const fs = require("fs");
const path = require("path");

const LOG_PATH = path.join(__dirname, "audit.log");

function logAccess({ user, action, ip }) {
  const entry = {
    timestamp: new Date().toISOString(),
    user: user || "anonymous",
    action,
    ip,
  };
  fs.appendFile(LOG_PATH, JSON.stringify(entry) + "\n", (err) => {
    if (err) console.error("[audit] failed to write log:", err.message);
  });
  console.log(`[audit] ${entry.timestamp} user=${entry.user} action=${entry.action} ip=${entry.ip}`);
}

module.exports = { logAccess };
