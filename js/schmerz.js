// Schmerz-Spürnase: Nachfrage am Tag nach dem Training und Auswertung, nach welchen Übungen es öfter wehtut.
import * as db from './db.js';
import * as R from './regeln.js';
import { h, D, knopf, melde, dialog, zu, chips, zeige, datum, notfall, gehZu, REGIONEN, WARNZEICHEN } from './app.js';
import { symbol } from './aktiv.js';

const STUFEN = { Nein: 0, Leicht: 2, Mittel: 5, Stark: 8 };
const stellen = () => R.einst(D, 'nachfrage')?.wert || [];

/** Karte auf der Startseite, am Tag nach dem Training. */
export function nachfrageKarte() {
  const t = R.offeneNachfrage(D); if (!t) return null;
  const x = {}, speichere = async (werte) => {
    const am = new Date().toISOString();
    await db.speichereAlle([['trainings', { ...t, nachher: { am, werte } }], ...Object.entries(werte).filter(([, w]) => w > 0).map(([region, staerke]) => ['beschwerden', { zeitpunkt: am, region, staerke, art: 'Schmerz', ausloeser: `Nachfrage zu ${t.plan_name}`, notiz: '', warnzeichen: false }])]);
    await zeige();
  };
  return h('section', { class: 'karte nachfrage' }, h('h2', {}, 'Tut heute etwas weh?'), h('p', { class: 'leise klein' }, `Nach ${t.plan_name}, ${datum(t.beginn)}. Daraus lernt die Schmerz-Spürnase.`),
    stellen().map((r) => [h('label', {}, r), chips(Object.keys(STUFEN), () => Object.keys(STUFEN).find((k) => STUFEN[k] === x[r]), (w) => { if (w == null) delete x[r]; else x[r] = STUFEN[w]; }, r)]),
    h('div', { class: 'zeile' }, knopf('Diesmal nicht', () => speichere({}), 'schlicht'), knopf('Speichern', async () => {
      if (stellen().some((r) => x[r] == null)) throw new Error('Tippe bei jeder Stelle eine Antwort an.');
      await speichere({ ...x }); const max = Math.max(...Object.values(x));
      if (max >= 8) return dialog(h('h1', {}, 'Eine Frage noch'), h('p', {}, `Hast du eines dieser Zeichen: ${WARNZEICHEN}?`), h('div', { class: 'zeile' }, knopf('Ja', notfall), knopf('Nein', () => { zu(); melde('Eingetragen. Lass es ärztlich ansehen, wenn es so stark bleibt oder zunimmt.', null, 8000); })));
      melde(max > 0 ? 'Eingetragen. Die App schlägt vorerst keine Steigerung vor.' : 'Eingetragen.');
    }, 'ton')));
}

/** Auswertung im Bereich Beschwerden. */
export function spuernaseKarte() {
  const l = stellen(), beim = R.schmerzBeimTraining(D).slice(0, 5);
  return h('section', { class: 'karte spuernase' }, h('h2', {}, symbol('lupe'), 'Schmerz-Spürnase'),
    !l.length && h('p', {}, 'Wähle Körperstellen aus. Die App fragt dann am Tag nach jedem Training kurz nach und sucht nach Zusammenhängen mit deinen Übungen.'),
    l.map((r) => { const s = R.spuernase(D, r);
      return h('div', { class: 'stelle' }, h('h3', {}, r), h('p', { class: 'klein' }, s.antworten ? `Schmerz nach ${s.weh} von ${s.antworten} Trainings.` : 'Noch keine Antworten.', !s.genug && ` Ein Vergleich geht ab ${2 * R.MIN_JE_SEITE} Antworten.`, s.genug && !s.treffer.length && ' Bisher kein klares Muster.'),
        s.treffer.map((t) => h('div', { class: 'spurtreffer' }, h('strong', {}, t.namen.join(', ')), vergleich('Mit', t.mit), vergleich('Ohne', t.ohne), t.namen.length > 1 && h('p', { class: 'leise klein' }, 'Kommen immer zusammen vor und lassen sich deshalb nicht trennen. Tausche eine davon testweise aus.')))); }),
    beim.length > 0 && h('div', { class: 'stelle' }, h('h3', {}, 'Schmerz schon beim Training'), h('ul', { class: 'liste' }, beim.map((b) => h('li', {}, h('div', { class: 'reihe' }, h('span', {}, b.uebung.name), h('strong', { class: 'wert' }, `${b.weh} von ${b.von}`)), h('div', { class: 'leise klein' }, [b.stellen.join(', '), `höchstens ${b.max}/10`].filter(Boolean).join(', ')))))),
    l.length > 0 && h('p', { class: 'leise klein' }, 'Das sind Hinweise, keine Beweise. Bei wenigen Trainings kann es Zufall sein.'),
    knopf(l.length ? 'Stellen ändern' : 'Stellen auswählen', waehle, l.length ? 'schlicht' : 'ton'));
}
const vergleich = (name, z) => h('div', { class: 'vgl' }, h('span', {}, name), h('div', { class: 'spur' }, h('i', { class: 'soll', style: 'width:100%' }), z.weh > 0 && h('i', { class: 'ist', style: `width:${(z.weh / z.von) * 100}%` })), h('span', { class: 'wert' }, `${z.weh} von ${z.von}`));

function waehle() {
  const x = new Set(stellen());
  dialog(h('h1', {}, 'Wonach fragen?'), h('p', { class: 'leise' }, 'Höchstens vier Stellen, damit die Nachfrage kurz bleibt.'),
    REGIONEN.filter((r) => r !== 'Andere Stelle').map((r) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: x.has(r), onchange: (ev) => { if (ev.target.checked) x.add(r); else x.delete(r); } }), h('span', {}, r))),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      if (x.size > 4) throw new Error('Wähle höchstens vier Stellen.');
      await db.speichere('einstellungen', { ...(R.einst(D, 'nachfrage') || {}), id: 'nachfrage', art: 'nachfrage', wert: REGIONEN.filter((r) => x.has(r)) }); zu(); await gehZu('beschwerden'); melde('Gespeichert.');
    }, 'ton')));
}
