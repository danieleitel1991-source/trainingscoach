// Kopie ins eigene Google Sheet. Adresse und Schlüssel liegen nur auf dem Handy.
import * as db from './db.js';

const PAKET = 200;
let laeuft = null;
let nochmal = false;

async function rufe(ziel, daten, ms = 45000) {
  const stopp = new AbortController();
  const uhr = setTimeout(() => stopp.abort(), ms);
  try {
    // text/plain vermeidet eine Voranfrage des Browsers, die Apps Script nicht beantworten kann.
    const r = await fetch(ziel.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ schluessel: ziel.schluessel, ...daten }), signal: stopp.signal });
    let a;
    try { a = JSON.parse(await r.text()); } catch { throw new Error('Google antwortet nicht wie erwartet. Prüfe, ob der Zugriff auf „Jeder“ steht.'); }
    if (!a.ok) throw new Error(a.fehler || 'Backup abgelehnt.');
    return a;
  } catch (e) {
    if (e.name === 'AbortError' || e instanceof TypeError) throw new Error('Keine Verbindung zu deinem Google-Skript.');
    throw e;
  } finally { clearTimeout(uhr); }
}

export async function verbinde(url, schluessel) {
  url = url.trim(); schluessel = schluessel.trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error('Die Adresse muss mit https://script.google.com/macros/s/ beginnen und mit /exec enden.');
  if (!schluessel) throw new Error('Der Schlüssel fehlt.');
  await rufe({ url, schluessel }, { aktion: 'test' });
  const alt = await db.meta('backup');
  await db.setzeMeta('backup', { url, schluessel });
  if (alt?.url !== url) await db.allesOffen();
}

export function sichere() {
  if (laeuft) { nochmal = true; return laeuft; }
  laeuft = lauf().finally(() => { laeuft = null; if (nochmal) { nochmal = false; sichere().catch(() => {}); } });
  return laeuft;
}

async function lauf() {
  const ziel = await db.meta('backup');
  if (!ziel) return false;
  const offen = await db.offene();
  try {
    for (let i = 0; i < offen.length; i += PAKET) {
      const teil = offen.slice(i, i + PAKET);
      const tabellen = {}; const gesendet = [];
      for (const name of new Set(teil.map((o) => o.tabelle))) {
        const zeilen = new Map((await db.alle(name)).map((z) => [z.id, z]));
        tabellen[name] = [];
        for (const o of teil) if (o.tabelle === name && zeilen.has(o.id)) {
          const z = zeilen.get(o.id); tabellen[name].push(z); gesendet.push({ k: o.k, stand: z.geaendert_am });
        }
      }
      await rufe(ziel, { aktion: 'sichern', tabellen });
      await db.abhaken(gesendet);
    }
    await db.setzeMeta('backup_ok', new Date().toISOString());
    await db.setzeMeta('backup_fehler', null);
    return true;
  } catch (e) { await db.setzeMeta('backup_fehler', e.message); throw e; }
}

export async function stelleWiederHer() {
  const ziel = await db.meta('backup');
  if (!ziel) throw new Error('Verbinde zuerst das Backup.');
  const a = await rufe(ziel, { aktion: 'laden' });
  return db.uebernehme({ format: a.format, version: a.version, tabellen: a.tabellen }, false);
}

/** Leitet eine Anfrage über das eigene Google-Skript an Gemini. Der Gemini-Schlüssel bleibt dort. */
export async function frageKi(anfrage) {
  const ziel = await db.meta('backup');
  if (!ziel) throw new Error('Verbinde zuerst das Backup.');
  return (await rufe(ziel, { aktion: 'ki', anfrage }, 120000)).text;
}
