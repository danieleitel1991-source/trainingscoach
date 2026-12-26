// Lokaler Speicher auf dem Handy (IndexedDB). Jede Änderung landet in derselben Transaktion auf der Backup-Liste "offen".
import { TABELLEN, FORMAT, DATENVERSION, zuUebernehmen, pruefeDatei } from './logik.js';

let dbP;
const warte = (r) => new Promise((ok, nein) => { r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
const fertig = (t) => new Promise((ok, nein) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => nein(t.error); });

function db() {
  return (dbP ??= new Promise((ok, nein) => {
    const r = indexedDB.open('trainingscoach', DATENVERSION);
    r.onupgradeneeded = () => { // legt nur Fehlendes an, vorhandene Daten bleiben
      const da = r.result.objectStoreNames;
      for (const t of TABELLEN) if (!da.contains(t)) r.result.createObjectStore(t, { keyPath: 'id' });
      for (const t of ['offen', 'meta']) if (!da.contains(t)) r.result.createObjectStore(t, { keyPath: 'k' });
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => nein(r.error);
  }));
}

export const alle = async (t) => warte((await db()).transaction(t).objectStore(t).getAll());
export const meta = async (k) => (await warte((await db()).transaction('meta').objectStore('meta').get(k)))?.v;
export async function setzeMeta(k, v) {
  const t = (await db()).transaction('meta', 'readwrite'); t.objectStore('meta').put({ k, v }); return fertig(t);
}

let beiAenderung = () => {};
export const onAenderung = (f) => { beiAenderung = f; };

export const speichere = async (tabelle, daten) => (await speichereAlle([[tabelle, daten]]))[0];

/** Speichert mehrere Datensätze gemeinsam: alle oder keinen. */
export async function speichereAlle(liste) {
  if (!liste.length) return [];
  const jetzt = new Date().toISOString();
  const t = (await db()).transaction([...new Set(liste.map((x) => x[0])), 'offen'], 'readwrite', { durability: 'strict' });
  const fertige = liste.map(([tabelle, daten]) => {
    const z = { id: crypto.randomUUID(), erstellt_am: jetzt, geloescht: false, ...daten, geaendert_am: jetzt };
    t.objectStore(tabelle).put(z); t.objectStore('offen').put({ k: `${tabelle}/${z.id}`, tabelle, id: z.id, stand: jetzt });
    return z;
  });
  await fertig(t); beiAenderung();
  return fertige;
}

/** Übernimmt neuere Datensätze aus Datei oder Backup. Alles oder nichts. */
export async function uebernehme(datei, fuerBackup) {
  pruefeDatei(datei);
  const namen = Object.keys(datei.tabellen);
  if (!namen.length) return 0;
  const vorhanden = Object.fromEntries(await Promise.all(namen.map(async (n) => [n, await alle(n)])));
  const t = (await db()).transaction([...namen, 'offen'], 'readwrite', { durability: 'strict' });
  let n = 0;
  for (const name of namen) for (const z of zuUebernehmen(vorhanden[name], datei.tabellen[name])) {
    t.objectStore(name).put(z); n++;
    if (fuerBackup) t.objectStore('offen').put({ k: `${name}/${z.id}`, tabelle: name, id: z.id, stand: z.geaendert_am });
  }
  await fertig(t);
  if (fuerBackup) beiAenderung();
  return n;
}

export async function exportiere() {
  const tabellen = {};
  for (const t of TABELLEN) tabellen[t] = await alle(t);
  return { format: FORMAT, version: DATENVERSION, exportiert_am: new Date().toISOString(), tabellen };
}

export const offene = () => alle('offen');
export async function allesOffen() {
  const d = await exportiere();
  const t = (await db()).transaction('offen', 'readwrite');
  for (const [tabelle, zeilen] of Object.entries(d.tabellen)) for (const z of zeilen)
    t.objectStore('offen').put({ k: `${tabelle}/${z.id}`, tabelle, id: z.id, stand: z.geaendert_am });
  return fertig(t);
}
/** Nur abhaken, wenn der Datensatz seit dem Senden nicht erneut geändert wurde. */
export async function abhaken(gesendet) {
  const t = (await db()).transaction('offen', 'readwrite'); const s = t.objectStore('offen');
  for (const o of gesendet) { const r = s.get(o.k); r.onsuccess = () => { if (r.result?.stand === o.stand) s.delete(o.k); }; }
  return fertig(t);
}
