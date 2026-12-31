// Aktivitäten, spontane Übungen, freies Training und Symbole.
import * as db from './db.js';
import * as L from './logik.js';
import { h, D, knopf, melde, dialog, zu, chips, lebt, lade, zeige, oeffne } from './app.js';
import { leereListen } from './checkliste.js';
import { ohneGeraete, MESSARTEN } from './zeit.js';

export const svg = (code) => { const t = document.createElement('template'); t.innerHTML = code; return t.content.firstElementChild; };
const STRICHE = {
  liste: '<path d="M10 6h10M10 12h10M10 18h10M3.500 6l1.500 1.500L7.500 5M3.500 12l1.500 1.500 2.500-2.500M3.500 18l1.500 1.500 2.500-2.500"/>', check: '<path d="M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z"/>', haken: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l2.700 2.700L16 9.500"/>',
  start: '<path d="M7 4.500l12 7.500-12 7.500z"/>', lupe: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>', paar: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', ziel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.500"/><path d="M12 12h.01"/>',
  heute: '<path d="M2 12h20M6 6v12M9 8v8M15 8v8M18 6v12"/>', plan: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  coach: '<path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  fortschritt: '<path d="M4 4v16h16M8 15l4-5 3 3 5-7"/>', waage: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a5 5 0 0 1 8 0zM12 10l1.500-2"/>',
  beschwerden: '<path d="M3 12h4l3-7 4 14 3-7h4"/>', mehr: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  Schwimmen: '<path d="M2 16q2.5-2.5 5 0t5 0 5 0 5 0M2 20q2.5-2.5 5 0t5 0 5 0 5 0M6 12l5-5 6 5"/><circle cx="17.5" cy="6.500" r="2"/>',
  Radfahren: '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-8h5l3 8M10 8l4 8H6M14 5h2"/>',
  Laufen: '<circle cx="15" cy="4.500" r="2"/><path d="M5 11l4-3 5 2-3 5 4 2v5M11 15l-2 3H5M14 10l2 2h3"/>',
  Padel: '<path d="M14.500 3a6 6 0 0 1 4 10.500c-2 2-4.500 2-6.500 1.500L6 21l-3-3 6-6c-.5-2-.5-4.500 1.500-6.500a6 6 0 0 1 4-2.500z"/><path d="M13 8h.01M16 8h.01M13 11h.01M16 11h.01"/>',
  Andere: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>', frei: '<path d="M12 5v14M5 12h14"/>',
  stift: '<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>', hoch: '<path d="M12 19V5M6 11l6-6 6 6"/>', runter: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  tausch: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', weg: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
};
export const symbol = (n) => svg(`<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true">${STRICHE[n] || STRICHE.Andere}</svg>`);
export const scheibe = () => svg('<svg class="scheibe" viewBox="0 0 200 200" aria-hidden="true"><circle class="s1" cx="100" cy="100" r="99"/><circle class="s2" cx="100" cy="100" r="86"/><circle class="s3" cx="100" cy="100" r="58"/><circle class="s4" cx="100" cy="100" r="34"/><circle class="s5" cx="100" cy="100" r="13"/></svg>');

// ---------- Aktivitäten ----------
export const aktivReihe = () => h('section', {}, h('h2', {}, 'Etwas anderes gemacht?'), h('div', { class: 'kacheln' },
  ['Schwimmen', 'Padel', 'Radfahren', 'Laufen', 'Andere'].map((a) => h('button', { type: 'button', onclick: () => aktivitaetNeu(a) }, symbol(a), a)),
  h('button', { type: 'button', onclick: () => freiesTraining() }, symbol('frei'), 'Freies Training')));

export function aktivText(a) {
  const strecke = a.distanz_km ? (a.art === 'Schwimmen' ? `${Math.round(a.distanz_km * 1000)} m` : `${L.kg(a.distanz_km)} km`) : '';
  return [`${a.dauer_min} Minuten`, strecke, a.anstrengung && a.anstrengung.toLowerCase(), a.notiz].filter(Boolean).join(', ');
}

function aktivitaetNeu(art) {
  const iso = L.isoTag();
  const x = { anstrengung: 'Mittel' }, meter = art === 'Schwimmen';
  const name = h('input', { id: 'a-name', placeholder: 'z. B. Wandern, Yoga, Fußball' });
  const tag = h('input', { id: 'a-tag', type: 'date', value: iso, max: iso });
  const dauer = h('input', { id: 'a-dauer', inputmode: 'numeric', value: '60', onfocus: (e) => e.target.select() });
  const weg = h('input', { id: 'a-weg', inputmode: 'decimal' }), notiz = h('input', { id: 'a-notiz' });
  const um = (d) => () => { dauer.value = String(Math.max(5, (L.zahl(dauer.value) || 0) + d)); };
  dialog(h('h1', {}, art === 'Andere' ? 'Aktivität eintragen' : `${art} eintragen`),
    art === 'Andere' && [h('label', { for: 'a-name' }, 'Was hast du gemacht?'), name],
    h('label', { for: 'a-dauer' }, 'Dauer in Minuten'), h('div', { class: 'stell' }, h('button', { type: 'button', 'aria-label': 'Dauer verringern', onclick: um(-5) }, '−'), dauer, h('button', { type: 'button', 'aria-label': 'Dauer erhöhen', onclick: um(5) }, '+')),
    h('label', {}, 'Wie anstrengend?'), chips(['Leicht', 'Mittel', 'Hart'], () => x.anstrengung, (w) => { if (w) x.anstrengung = w; }, 'Anstrengung'),
    h('label', { for: 'a-tag' }, 'Wann?'), tag,
    art !== 'Padel' && [h('label', { for: 'a-weg' }, `Strecke in ${meter ? 'Metern' : 'Kilometern'} (freiwillig)`), weg],
    h('label', { for: 'a-notiz' }, 'Notiz (freiwillig)'), notiz,
    h('div', { class: 'zeile' }, knopf('Zurück', zu), knopf('Eintragen', async () => {
      const was = art === 'Andere' ? name.value.trim() : art, min = L.zahl(dauer.value), strecke = weg.value.trim() ? L.zahl(weg.value) : null;
      if (!was) throw new Error('Trage ein, was du gemacht hast.');
      if (!min || min > 1440) throw new Error('Trage eine Dauer zwischen 1 und 1440 Minuten ein.');
      if (!tag.value || tag.value > iso) throw new Error('Wähle heute oder einen früheren Tag.');
      if (weg.value.trim() && !strecke) throw new Error('Trage die Strecke als Zahl ein.');
      await db.speichere('aktivitaeten', { datum: tag.value, art: was, dauer_min: min, anstrengung: x.anstrengung, distanz_km: strecke && meter ? strecke / 1000 : strecke, notiz: notiz.value.trim() });
      await leereListen(was); zu(); await zeige(); melde(`${was} eingetragen.`);
    }, 'ton')));
}

// ---------- Spontane Übungen ----------
export const neuerEintrag = (u) => ({ uebung: u.id, saetze: 3, ...L.bereich(u), pause_sek: 90, startgewicht: null, uebersprungen: false });

/** Übungsauswahl mit Suche. Ruft f(uebung) auf. */
export function uebungWaehlen(titel, f, drin = new Set()) {
  const alle = lebt(D.uebungen).filter((u) => u.status !== 'gesperrt' && !drin.has(u.id)).sort((a, b) => (a.muskelgruppe || '').localeCompare(b.muskelgruppe || '', 'de') || a.name.localeCompare(b.name, 'de'));
  const liste = h('div'), nimmVorrat = (v) => knopf([h('strong', {}, v.name), h('small', {}, `${v.muskelgruppe}${v.messart === 'zeit' ? ', auf Zeit' : ''}`)], async () => { const u = await db.speichere('uebungen', { ...v, geraet: 'Körpergewicht', gewichtsart: 'koerpergewicht', schritt: 2.5, alternativen: [], status: 'aktiv' }); await lade(); zu(); await f(u); }, 'eintrag vorrat');
  let art = 'Alle';
  const suche = h('input', { type: 'search', 'aria-label': 'Übung suchen', placeholder: 'Übung oder Muskel suchen', oninput: () => male() });
  const male = () => {
    const q = suche.value.trim().toLowerCase(); let gruppe = null;
    const passt = (u) => `${u.name} ${u.muskelgruppe}`.toLowerCase().includes(q);
    const treffer = alle.filter((u) => passt(u) && (art === 'Alle' || u.gewichtsart === 'koerpergewicht')), neu = ohneGeraete().filter(passt);
    liste.replaceChildren(...treffer.flatMap((u) => { const kopf = u.muskelgruppe !== gruppe && h('h2', {}, u.muskelgruppe || 'Andere'); gruppe = u.muskelgruppe; return [kopf, knopf(u.name, async () => { zu(); await f(u); }, 'eintrag')].filter(Boolean); }),
      ...(neu.length ? [h('h2', {}, 'Neu, ohne Geräte'), ...neu.map(nimmVorrat)] : []),
      treffer.length || neu.length ? '' : h('p', { class: 'leise' }, 'Nichts gefunden. Lege die Übung einfach selbst an.'));
  };
  male();
  dialog(h('h1', {}, titel), suche, chips(['Alle', 'Körpergewicht'], () => art, (w) => { art = w || art; male(); }, 'Welche Übungen?'), knopf('Eigene Übung anlegen', () => eigeneUebung(suche.value.trim(), titel, f, drin), 'breit'), liste, h('div', { class: 'zeile unten' }, knopf('Zurück', zu)));
}

const ARTEN = { 'Maschine oder Kabel': 'geraet', Kurzhanteln: 'je_hantel', Langhantel: 'gesamt', Körpergewicht: 'koerpergewicht' };
function eigeneUebung(vorschlag, titel, f, drin) {
  const x = { art: 'Maschine oder Kabel', mess: 'Wiederholungen' };
  const name = h('input', { id: 'u-name', value: vorschlag });
  const muskel = h('select', { id: 'u-muskel' }, [...new Set(lebt(D.uebungen).map((u) => u.muskelgruppe).filter(Boolean)), 'Bauch', 'Unterer Rücken'].filter((m, i, l) => l.indexOf(m) === i).sort((a, b) => a.localeCompare(b, 'de')).map((m) => h('option', { value: m }, m)), h('option', { value: 'Andere' }, 'Andere'));
  const seite = h('input', { type: 'checkbox' });
  dialog(h('h1', {}, 'Eigene Übung'), h('label', { for: 'u-name' }, 'Name'), name, h('label', { for: 'u-muskel' }, 'Muskelgruppe'), muskel,
    h('label', {}, 'Womit?'), chips(Object.keys(ARTEN), () => x.art, (w) => { if (w) x.art = w; }, 'Womit?'),
    h('label', {}, 'Was zählst du?'), chips(MESSARTEN, () => x.mess, (w) => { if (w) x.mess = w; }, 'Was zählst du?'),
    h('label', { class: 'haken' }, seite, h('span', {}, 'Jede Seite einzeln')),
    h('div', { class: 'zeile' }, knopf('Zurück', () => uebungWaehlen(titel, f, drin)), knopf('Anlegen', async () => {
      const n = name.value.trim(); if (!n) throw new Error('Gib der Übung einen Namen.');
      const da = lebt(D.uebungen).find((u) => u.name.toLowerCase() === n.toLowerCase());
      if (da) throw new Error(da.status === 'gesperrt' ? `${da.name} ist gesperrt, weil sie Beschwerden ausgelöst hat.` : `${da.name} gibt es schon. Wähle sie in der Liste.`);
      const g = ARTEN[x.art];
      const u = await db.speichere('uebungen', { name: n, muskelgruppe: muskel.value, geraet: x.art, gewichtsart: g, schritt: g === 'je_hantel' ? 1 : 2.5, hinweis: '', alternativen: [], status: 'aktiv', einseitig: seite.checked, ...(x.mess === 'Zeit' && { messart: 'zeit' }) });
      await lade(); zu(); await f(u);
    }, 'ton')));
}

export function freiesTraining() {
  uebungWaehlen('Womit fängst du an?', async (u) => {
    if (lebt(D.trainings).some((t) => t.status === 'laeuft')) throw new Error('Es läuft schon ein Training. Schließe es zuerst ab.');
    navigator.storage?.persist?.();
    const t = await db.speichere('trainings', { plan: null, plan_name: 'Freies Training', beginn: new Date().toISOString(), ende: null, status: 'laeuft', notiz: '', uebungen: [neuerEintrag(u)] });
    await lade(); await oeffne(t);
  });
}
