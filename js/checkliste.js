// Vor dem Training: Checklisten zum Abhaken und der Kurzcheck. Beides ist freiwillig und sperrt nie den Trainingsstart.
import * as db from './db.js';
import * as L from './logik.js';
import * as R from './regeln.js';
import { h, D, knopf, melde, dialog, zu, chips, lebt, zeige, frage, gehZu } from './app.js';
import { symbol } from './aktiv.js';

let offen = null;
const listen = () => lebt(D.einstellungen).filter((x) => x.art === 'liste').sort((a, b) => (a.position || 0) - (b.position || 0));
const fuerTraining = () => listen().find((l) => l.leeren === 'training') || listen()[0];
const checkId = (tag = L.isoTag()) => `check:${tag}`;
export const checkAm = (iso) => R.einst(D, checkId(L.isoTag(new Date(iso))))?.wert || null;

/** Karte auf der Startseite. */
export function vorherKarte() {
  const l = fuerTraining(), da = l ? R.gepackt(D.gepackt, l).size : 0, c = R.einst(D, checkId())?.wert, ruhig = R.ruhigerTag(c);
  const zeile = (bild, titel, text, fertig, f) => h('button', { type: 'button', class: fertig ? 'vzeile fertig' : 'vzeile', onclick: f }, symbol(fertig ? 'haken' : bild), h('span', {}, h('strong', {}, titel), h('small', {}, text)));
  return h('section', { class: 'karte vorher' }, h('h2', {}, 'Vor dem Training'),
    zeile('liste', l ? `Checkliste ${l.name}` : 'Checkliste', !l ? 'Noch keine Liste angelegt' : da === l.punkte.length && da ? 'Alles dabei' : `${da} von ${l.punkte.length} abgehakt`, l && da > 0 && da === l.punkte.length, () => { offen = l?.id || null; gehZu('liste'); }),
    zeile('check', 'Kurzcheck', c ? ruhig ? 'Heute ruhig angehen, nicht steigern' : 'Alles im grünen Bereich' : 'Schlaf, Energie, Muskelkater', !!c, kurzcheck));
}

// ---------- Checkliste ----------
export function listenSeite() {
  const alle = listen(), l = alle.find((x) => x.id === offen) || fuerTraining(), zurueck = knopf('Zurück zu Heute', () => gehZu('heute'), 'schlicht zurueck');
  if (!l) return [zurueck, h('h1', {}, 'Checkliste'), h('p', {}, 'Lege eine Liste an, zum Beispiel für deine Sporttasche. Vor jedem Training ist sie wieder leer.'), knopf('Liste anlegen', () => bearbeiten(), 'haupt')];
  offen = l.id;
  const da = R.gepackt(D.gepackt, l), alles = l.punkte.length > 0 && da.size === l.punkte.length;
  const stand = h('p', { class: 'summe', 'aria-live': 'polite' }), balken = h('i', { class: 'ist' });
  const zaehle = () => { const fertig = l.punkte.length > 0 && da.size === l.punkte.length; stand.replaceChildren(h('strong', {}, `${da.size}/${l.punkte.length}`), fertig ? ' Alles dabei' : ' abgehakt'); balken.style.width = `${l.punkte.length ? (da.size / l.punkte.length) * 100 : 0}%`; }; zaehle();
  const merke = async (punkte) => { D.gepackt = { ...D.gepackt, [l.id]: { am: Date.now(), punkte } }; await db.setzeMeta('gepackt', D.gepackt); };
  return [zurueck, h('h1', {}, 'Checkliste'),
    alle.length > 1 && (() => { const c = chips(alle.map((x) => x.name), () => l.name, (w) => { offen = alle.find((x) => x.name === w)?.id || offen; zeige(false); }, 'Liste'); c.classList.add('reiter'); return c; })(),
    stand, h('div', { class: 'muskel' }, h('div', { class: 'spur' }, h('i', { class: 'soll', style: 'width:100%' }), balken)),
    h('ul', { class: 'packliste' }, l.punkte.map((p) => h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: da.has(p), onchange: async (ev) => {
      if (ev.target.checked) da.add(p); else da.delete(p); zaehle(); await merke([...da]); if (da.size === l.punkte.length) melde('Alles dabei. Viel Spaß!', null, 2500); } }), h('span', {}, p))))),
    l.leeren === 'training' && knopf('Weiter zum Kurzcheck', kurzcheck, alles ? 'haupt' : 'breit'),
    h('div', { class: 'zeile listenfuss' }, knopf('Haken entfernen', async () => { await merke([]); await zeige(); }, 'schlicht'), knopf('Liste bearbeiten', () => bearbeiten(l), 'schlicht'), knopf('Neue Liste', () => bearbeiten(), 'schlicht'))];
}

const LEEREN = { 'Krafttraining': 'training', 'Schwimmen': 'Schwimmen', 'Nichts Bestimmtes': '' };
function bearbeiten(l) {
  const x = { leeren: l ? l.leeren || '' : listen().some((y) => y.leeren === 'training') ? '' : 'training' };
  const name = h('input', { id: 'l-name', maxlength: 24, autocomplete: 'off', value: l?.name || '' }), text = h('textarea', { id: 'l-punkte', rows: 12 }); text.value = (l?.punkte || []).join('\n');
  dialog(h('h1', {}, l ? 'Liste bearbeiten' : 'Neue Liste'), h('label', { for: 'l-name' }, 'Name'), name, h('label', { for: 'l-punkte' }, 'Punkte, einer je Zeile'), text,
    h('label', {}, 'Wofür ist die Liste?'), chips(Object.keys(LEEREN), () => Object.keys(LEEREN).find((k) => LEEREN[k] === x.leeren), (w) => { if (w) x.leeren = LEEREN[w]; }, 'Wofür'),
    h('p', { class: 'leise klein' }, 'Die Haken verschwinden, sobald du das Training abschließt oder das Schwimmen einträgst, spätestens nach 36 Stunden.'),
    l && knopf('Liste löschen', () => frage('Liste löschen?', `${l.name} mit ${l.punkte.length} Punkten`, 'Löschen', async () => { await db.speichere('einstellungen', { ...l, geloescht: true }); offen = null; await zeige(); }), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      const n = name.value.trim().replace(/\s+/g, ' '), punkte = R.lesePunkte(text.value);
      if (!n) throw new Error('Gib der Liste einen Namen.'); if (!punkte.length) throw new Error('Trage mindestens einen Punkt ein.');
      if (listen().some((y) => y.id !== l?.id && y.name.toLowerCase() === n.toLowerCase())) throw new Error(`„${n}“ gibt es schon.`);
      const neu = await db.speichere('einstellungen', { ...(l || { art: 'liste', position: listen().length + 1 }), name: n, punkte, leeren: x.leeren }); offen = neu.id; zu(); await zeige(); melde('Gespeichert.');
    }, 'ton')));
}
/** Nach dem Training oder Schwimmen sind die passenden Listen wieder leer. */
export async function leereListen(wofuer) {
  const weg = listen().filter((l) => l.leeren === wofuer).map((l) => l.id); if (!weg.length) return;
  const g = { ...(await db.meta('gepackt')) }; for (const id of weg) delete g[id]; await db.setzeMeta('gepackt', g);
}

// ---------- Kurzcheck ----------
export function kurzcheck() {
  const alt = R.einst(D, checkId())?.wert, x = { schlaf: alt?.schlaf ?? null, energie: alt?.energie ?? null, kater: alt?.kater ?? null };
  const reihe = (titel, feld, namen) => [h('label', {}, titel), chips(namen, () => namen[x[feld]] ?? null, (w) => { x[feld] = w == null ? null : namen.indexOf(w); }, titel)];
  dialog(h('h1', {}, 'Kurzcheck'), h('p', { class: 'leise' }, 'Drei Tipps, dann weiß die App, ob heute ein Tag zum Steigern ist.'),
    reihe('Wie hast du geschlafen?', 'schlaf', ['Schlecht', 'Mittel', 'Gut']), reihe('Wie viel Energie hast du?', 'energie', ['Wenig', 'Mittel', 'Viel']), reihe('Muskelkater?', 'kater', ['Keiner', 'Etwas', 'Stark']),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Fertig', async () => {
      if (Object.values(x).some((w) => w == null)) throw new Error('Tippe in jeder Zeile eine Antwort an.');
      await db.speichere('einstellungen', { id: checkId(), art: 'check', wert: x }); zu(); await zeige();
      melde(R.ruhigerTag(x) ? 'Heute ruhig angehen. Die App schlägt keine Steigerung vor.' : 'Passt. Du kannst loslegen.');
    }, 'ton')));
}
