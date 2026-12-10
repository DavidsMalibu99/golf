// One-time export of the mvwns.com league database (wns-scramble) before the retired games come down
// (David, Dec 10, 2026). Reads only. Writes JSON files to the folder given as the first argument.
// Runs in GitHub Actions while the database rules still allow reading without a sign-in.
import { writeFileSync, mkdirSync } from 'node:fs';
const KEY = 'AIzaSyASZm6VJsOHeEi1TfXXG4S1HisZ_HuC-fI';
const BASE = 'https://firestore.googleapis.com/v1/projects/wns-scramble/databases/(default)/documents';
const out = process.argv[2] || 'export';
mkdirSync(out, { recursive: true });

// Firestore REST values -> plain JSON
const val = (v) => {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return obj(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  return v;
};
const obj = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

async function list(path) {
  const docs = []; let token = '';
  do {
    const r = await fetch(`${BASE}/${path}?key=${KEY}&pageSize=300${token ? `&pageToken=${token}` : ''}`);
    if (!r.ok) { console.log(`  ${path}: ${r.status} ${(await r.text()).slice(0, 120)}`); return docs; }
    const j = await r.json();
    for (const d of j.documents || []) docs.push({ id: d.name.split('/').pop(), path: d.name.split('/documents/')[1], updated: d.updateTime, data: obj(d.fields || {}) });
    token = j.nextPageToken || '';
  } while (token);
  return docs;
}

const SUBS = ['teamScores', 'cards', 'scores'];
const summary = {};
for (const col of ['wns2', 'weekendGames', 'weekendHistory']) {
  const docs = await list(col);
  for (const d of docs) {
    for (const sub of SUBS) {
      const kids = await list(`${d.path}/${sub}`);
      if (kids.length) d[sub] = kids;
    }
  }
  writeFileSync(`${out}/${col}.json`, JSON.stringify(docs, null, 1));
  summary[col] = docs.length;
  console.log(`${col}: ${docs.length} documents`);
}
writeFileSync(`${out}/README.txt`, `mvwns.com league database (wns-scramble), exported ${new Date().toISOString()}\n` +
  Object.entries(summary).map(([k, n]) => `${k}: ${n} documents`).join('\n') + '\n');
