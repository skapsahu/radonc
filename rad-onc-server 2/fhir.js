/**
 * FHIR data-fetching helpers.
 *
 * fetchRosterFromFhir() pulls Patient resources from any standard FHIR R4
 * server — the public sandbox today, a real Epic endpoint later — and maps
 * them into the shape the dashboard expects. FHIR only carries demographics
 * (name, birth date); it has no concept of "which LINAC" or "session type",
 * since that's specific to this app's scheduling domain. Those fields are
 * defaulted here and stay editable in the dashboard's review table.
 */

async function fetchRosterFromFhir(baseUrl, accessToken) {
  const base = baseUrl.replace(/\/+$/, "");
  const headers = { Accept: "application/fhir+json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch(`${base}/Patient?_count=20`, { headers });
  if (!res.ok) {
    throw new Error(`FHIR server responded ${res.status} ${res.statusText}`);
  }
  const bundle = await res.json();
  const entries = Array.isArray(bundle.entry) ? bundle.entry : [];
  return entries.map((e, i) => patientFromFhirResource(e.resource || {}, i));
}

function ageFromBirthDate(bd) {
  if (!bd) return 60;
  const d = new Date(bd);
  if (isNaN(d.getTime())) return 60;
  const years = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
  return Math.max(0, Math.floor(years));
}

function nameFromFhirName(fhirName) {
  const n = Array.isArray(fhirName) ? fhirName[0] : fhirName;
  if (!n) return null;
  if (n.text) return n.text;
  const given = (n.given || []).join(" ");
  const full = [given, n.family].filter(Boolean).join(" ");
  return full || null;
}

function patientFromFhirResource(resource, idx) {
  const name = nameFromFhirName(resource.name) || `EHR Patient ${idx + 1}`;
  return {
    id: resource.id ? `FHIR-${resource.id}` : `PT-${Math.floor(Math.random() * 900 + 100)}`,
    name,
    age: ageFromBirthDate(resource.birthDate),
    machine: "LINACC",
    type: "IMRT",
    procedureNumber: 1,
    riskFactors: [],
    customIssues: [],
  };
}

module.exports = { fetchRosterFromFhir };
