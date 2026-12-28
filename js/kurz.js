// Kurzprogramme für zuhause: geführter Ablauf mit Timer, ohne Gewichte. Sie stehen neben der Reihenfolge der Krafteinheiten
// und werden nach dem Ende als Aktivität eingetragen. Die Übungen liegen direkt im Programm.
import * as db from './db.js';
import * as L from './logik.js';
import * as R from './regeln.js';
import * as P from './pause.js';
import { h, D, knopf, melde, dialog, zu, chips, lebt, zeige, frage, steller, gehZu } from './app.js';
import { symbol, scheibe } from './aktiv.js';

// [Name, je Seite, Hinweis]
const VORRAT = {
  Wirbelsäule: [['Katze und Kuh', false, 'Im Vierfüßlerstand langsam rund und wieder gerade werden.'], ['Beckenkippen im Liegen', false, 'Rückenlage, Füße aufgestellt. Unteren Rücken sanft in den Boden drücken und lösen.'], ['Drehung im Liegen', true, 'Rückenlage, beide Knie langsam zur Seite sinken lassen. Schultern bleiben liegen.'],
    ['Oberkörper aufdrehen', true, 'Seitlage, Knie angewinkelt. Oberen Arm weit nach hinten öffnen.'], ['Flanke dehnen', true, 'Im Stehen einen Arm über den Kopf und zur Seite neigen.'], ['Kindhaltung', false, 'Gesäß Richtung Fersen, Arme nach vorn. Nur so tief, wie es für die Knie angenehm ist.']],
  'Hüfte und Beine': [['Knie zur Brust', true, 'Rückenlage. Hinter dem Oberschenkel greifen, das andere Bein bleibt lang.'], ['Hüftbeuger dehnen', true, 'Halber Kniestand auf weicher Unterlage. Gesäß anspannen, Becken nach vorn, kein Hohlkreuz.'], ['Beinrückseite im Liegen', true, 'Rückenlage, ein Bein mit Handtuch oder Händen anheben. Knie darf leicht gebeugt sein.'],
    ['Gesäß dehnen im Liegen', true, 'Knöchel auf das andere Knie legen und das untere Bein heranziehen.'], ['Oberschenkel innen', false, 'Im Sitzen Fußsohlen zusammen, Knie locker nach außen sinken lassen.'], ['Wade an der Wand', true, 'Hände an die Wand, hinteres Bein gestreckt, Ferse am Boden.'], ['Hüftkreisen', false, 'Im Stehen große, langsame Kreise. Nach der Hälfte die Richtung wechseln.'], ['Fußgelenke kreisen', true, 'Im Sitzen oder Stehen langsam in beide Richtungen.']],
  'Schulter und Nacken': [['Brust am Türrahmen', true, 'Unterarm an den Rahmen, Oberkörper langsam wegdrehen.'], ['Schulter quer dehnen', true, 'Arm vor der Brust mit der anderen Hand heranziehen.'], ['Trizeps über Kopf', true, 'Ellenbogen hinter den Kopf führen. Rippen unten lassen.'], ['Nacken seitlich', true, 'Kopf sanft zur Seite neigen, die andere Schulter bleibt unten.'], ['Armkreisen', false, 'Große, langsame Kreise. Nach der Hälfte die Richtung wechseln.'], ['Schulterblätter an der Wand', false, 'Rücken an die Wand, Arme langsam hoch und runter schieben.']],
  Stabilität: [['Arm und Bein diagonal', false, 'Vierfüßlerstand, gegenüberliegenden Arm und Bein strecken. Rücken ruhig halten, Seiten abwechseln.'], ['Schulterbrücke', false, 'Rückenlage, Gesäß anheben. Nur so hoch, wie der Rücken gerade bleibt.'], ['Unterarmstütz', false, 'Bauch und Gesäß fest, nicht durchhängen. Auf den Knien ist es leichter.'], ['Seitstütz', true, 'Auf Unterarm und Knien oder Füßen. Körper bleibt eine Linie.'], ['Käfer', false, 'Rückenlage, Arm und gegenüberliegendes Bein langsam senken. Unterer Rücken bleibt am Boden.']],
};
const ALLE = Object.values(VORRAT).flat();
const nimm = (...namen) => namen.map((n) => { const [name, je_seite, hinweis] = ALLE.find((x) => x[0] === n); return { name, je_seite, hinweis, sek: 50 }; });
const VORLAGEN = {
  Mobilität: () => nimm('Katze und Kuh', 'Beckenkippen im Liegen', 'Knie zur Brust', 'Drehung im Liegen', 'Oberkörper aufdrehen', 'Schulterbrücke', 'Arm und Bein diagonal', 'Hüftbeuger dehnen', 'Beinrückseite im Liegen', 'Schulterblätter an der Wand'),
  Dehnen: () => nimm('Nacken seitlich', 'Schulter quer dehnen', 'Trizeps über Kopf', 'Brust am Türrahmen', 'Flanke dehnen', 'Wade an der Wand', 'Hüftbeuger dehnen', 'Beinrückseite im Liegen', 'Gesäß dehnen im Liegen', 'Oberschenkel innen'),
};
export const programme = () => lebt(D.plaene).filter((p) => p.art === 'kurz').sort((a, b) => a.position - b.position);
const minuten = (p) => { const s = R.kurzDauer(p); return s % 60 ? L.pauseText(s) : String(s / 60); };
const umfang = (p) => `${p.schritte.length} ${p.schritte.length === 1 ? 'Übung' : 'Übungen'}, ${minuten(p)} min`;

/** Karte auf der Startseite. */
export function kurzKarte() {
  const l = programme();
  return h('section', { class: 'karte vorher', 'data-pos': 4 }, h('h2', {}, 'Kurz zuhause'),
    l.map((p) => h('button', { type: 'button', class: 'vzeile start', onclick: () => starteProgramm(p) }, symbol('start'), h('span', {}, h('strong', {}, p.name), h('small', {}, umfang(p))))),
    !l.length && [h('p', { class: 'leise klein' }, 'Dehnen oder Mobilität ohne Geräte. Die App führt dich mit einem Timer durch.'), knopf('Kurzprogramm anlegen', neuesProgramm, 'ton breit')]);
}

// ---------- Bereich Plan ----------
export function kurzPlaene() {
  const l = programme();
  return [h('h2', {}, 'Kurzprogramme'), h('p', { class: 'leise' }, 'Für zuhause und zwischendurch. Sie ändern nichts an der Reihenfolge deiner Krafteinheiten.'),
    l.map((p) => h('section', { class: 'plankarte', 'data-pos': 4 }, h('header', {}, h('div', {}, h('h2', {}, p.name), h('p', {}, umfang(p))), knopf([symbol('stift'), 'Bearbeiten'], () => bearbeite(p), 'aufkopf', { 'aria-label': `${p.name} bearbeiten` })),
      h('ol', { class: 'schrittliste' }, p.schritte.map((s) => h('li', {}, h('span', {}, s.name), h('span', { class: 'wert leise' }, sekText(s))))), knopf([symbol('start'), 'Starten'], () => starteProgramm(p), 'dazu'))),
    knopf([symbol('frei'), 'Neues Kurzprogramm'], neuesProgramm, 'breit mitbild')];
}
const sekText = (s) => (s.je_seite ? `2 × ${Math.round(s.sek / 2)} s` : `${s.sek} s`);

export function neuesProgramm() {
  const frei = (n) => { let name = n, i = 2; while (lebt(D.plaene).some((p) => p.name.toLowerCase() === name.toLowerCase())) name = `${n} ${i++}`; return name; };
  const los = (name, schritte) => bearbeite({ art: 'kurz', aktiv: false, name, wechsel_sek: 10, schritte });
  dialog(h('h1', {}, 'Neues Kurzprogramm'), h('p', { class: 'leise' }, 'Fang mit einer Vorlage an und ändere, was dir nicht passt.'), h('div', { class: 'wahl' },
    Object.entries(VORLAGEN).map(([n, f]) => knopf(`${n}: 10 Übungen in 10 Minuten`, () => los(frei(n), f()))), knopf('Leer anfangen', () => los('', []))),
    h('div', { class: 'zeile' }, knopf('Zurück', zu)));
}

/** Arbeitet auf einem Entwurf. Gespeichert wird erst mit "Speichern". */
function bearbeite(p) {
  const x = { ...p, schritte: p.schritte.map((s) => ({ ...s })) };
  const maske = () => {
    const name = h('input', { id: 'k-name', maxlength: 30, autocomplete: 'off', placeholder: 'z. B. Morgens locker', value: x.name, oninput: (ev) => { x.name = ev.target.value; } }), n = x.schritte.length;
    const gesamt = [5, 10, 15, 20].filter((m) => R.verteile(n, m, x.wechsel_sek));
    dialog(h('div', { 'data-pos': 4 }, h('h1', {}, p.id ? 'Kurzprogramm' : 'Neues Kurzprogramm'), h('label', { for: 'k-name' }, 'Name'), name,
      h('p', { class: 'summe' }, h('strong', {}, minuten(x)), ` Minuten, ${n} ${n === 1 ? 'Übung' : 'Übungen'}`),
      n > 0 && [h('label', {}, 'Gleichmäßig verteilen auf'), chips(gesamt.map((m) => `${m} min`), () => gesamt.map((m) => `${m} min`).find((m) => R.kurzDauer(x) === parseInt(m, 10) * 60), (w) => { if (w) { const s = R.verteile(n, parseInt(w, 10), x.wechsel_sek); x.schritte.forEach((y) => { y.sek = s; }); } maske(); }, 'Gesamtdauer')],
      h('ol', { class: 'planliste' }, x.schritte.map((s, i) => h('li', {}, h('button', { type: 'button', onclick: () => schritt(i) }, h('span', { class: 'nr' }, String(i + 1)), h('span', { class: 'name' }, h('strong', {}, s.name)), h('span', { class: 'wert' }, sekText(s)))))),
      n < 30 && knopf([symbol('frei'), 'Übung hinzufügen'], waehle, 'dazu'),
      h('p', { class: 'leise klein' }, `Vor jeder Übung hast du ${x.wechsel_sek} Sekunden zum Wechseln. Sie sind in der Dauer enthalten.`),
      p.id && knopf('Kurzprogramm löschen', () => frage(`${p.name} löschen?`, 'Schon eingetragene Durchgänge bleiben im Verlauf.', 'Löschen', async () => { await db.speichere('plaene', { ...p, geloescht: true }); await zeige(); }), 'gefahr breit'),
      h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
        x.name = x.name.trim().replace(/\s+/g, ' '); R.pruefeKurz(x);
        if (lebt(D.plaene).some((y) => y.id !== p.id && y.name.toLowerCase() === x.name.toLowerCase())) throw new Error(`„${x.name}“ gibt es schon. Wähle einen anderen Namen.`);
        await db.speichere('plaene', { ...x, position: x.position ?? 100 + programme().length }); zu(); await zeige(); melde('Gespeichert.');
      }, 'ton'))));
  };
  const schritt = (i) => {
    const s = { ...x.schritte[i] }, name = h('input', { id: 's-name', maxlength: 60, autocomplete: 'off', value: s.name }), hinweis = h('input', { id: 's-hinweis', maxlength: 200, autocomplete: 'off', value: s.hinweis || '' }), seite = h('input', { type: 'checkbox', checked: !!s.je_seite });
    const schiebe = (d) => () => { const l = x.schritte; [l[i], l[i + d]] = [l[i + d], l[i]]; schritt(i + d); };
    dialog(h('div', { 'data-pos': 4 }, h('p', { class: 'leise klein' }, `Platz ${i + 1} von ${x.schritte.length}`), h('h1', {}, 'Übung ändern'), h('label', { for: 's-name' }, 'Name'), name,
      steller('Dauer in Sekunden', s, 'sek', 5, { id: 's-sek', ganz: true, min: 10 }), h('label', { class: 'haken' }, seite, h('span', {}, 'Je Seite: zur Hälfte sagt die App den Wechsel an')), h('label', { for: 's-hinweis' }, 'Hinweis'), hinweis,
      h('div', { class: 'zeile' }, knopf([symbol('hoch'), 'Nach oben'], schiebe(-1), 'mitbild', { disabled: i === 0 }), knopf([symbol('runter'), 'Nach unten'], schiebe(1), 'mitbild', { disabled: i === x.schritte.length - 1 })),
      knopf('Aus dem Programm entfernen', () => { x.schritte.splice(i, 1); maske(); }, 'gefahr breit'),
      h('div', { class: 'zeile unten' }, knopf('Zurück', maske), knopf('Übernehmen', () => { const neu = { ...s, name: name.value.trim(), hinweis: hinweis.value.trim(), je_seite: seite.checked }; R.pruefeSchritt(neu); x.schritte[i] = neu; maske(); }, 'ton'))));
  };
  const waehle = () => {
    const drin = new Set(x.schritte.map((s) => s.name)), dazu = (s) => { x.schritte.push({ sek: x.schritte.at(-1)?.sek ?? 50, ...s }); };
    dialog(h('h1', {}, 'Übung hinzufügen'), knopf('Eigene Übung', () => { dazu({ name: 'Meine Übung', je_seite: false, hinweis: '' }); schritt(x.schritte.length - 1); }, 'breit'),
      Object.entries(VORRAT).map(([g, l]) => [h('h2', {}, g), l.map(([name, je_seite, hinweis]) => h('button', { type: 'button', class: 'eintrag', disabled: drin.has(name), onclick: () => { dazu({ name, je_seite, hinweis }); maske(); } }, name))]),
      h('div', { class: 'zeile unten' }, knopf('Zurück', maske)));
  };
  maske();
}

// ---------- Geführter Ablauf ----------
let lauf = null;
export const laeuftProgramm = () => !!lauf;
const jetzt = () => Date.now();
function starteProgramm(p) {
  if (lebt(D.trainings).some((t) => t.status === 'laeuft')) return melde('Es läuft noch ein Krafttraining. Schließe es zuerst ab.');
  lauf = { p, teile: R.abschnitte(p), i: 0, ende: 0, rest: null, getan: 0 }; beginne(0); gehZu('ablauf');
}
function beginne(i) { lauf.i = i; lauf.rest = null; lauf.ende = jetzt() + lauf.teile[i].sek * 1000; P.signal(lauf.teile[i].sek); }
const uebrig = () => (lauf.rest ?? lauf.ende - jetzt()) / 1000;
/** Schon geübte Zeit im aktuellen Abschnitt gutschreiben. Wechselzeiten zählen mit, Übersprungenes nicht. */
const buche = () => { lauf.getan += Math.max(0, Math.min(lauf.teile[lauf.i].sek, lauf.teile[lauf.i].sek - uebrig())); };
function springe(d) {
  if (!lauf) return; const nr = lauf.teile[lauf.i].nr, ziel = lauf.teile.findIndex((t) => t.nr === nr + d); buche();
  if (nr + d >= lauf.p.schritte.length) return fertig(); beginne(Math.max(0, ziel)); male();
}
function halte() { if (lauf.rest == null) { lauf.rest = Math.max(0, lauf.ende - jetzt()); P.stopp(); } else { lauf.ende = jetzt() + lauf.rest; const r = lauf.rest / 1000; lauf.rest = null; P.signal(r); } male(); }

const UMFANG = 2 * Math.PI * 52;
export function ablaufSeite() {
  if (!lauf) return [h('p', {}, 'Kein Kurzprogramm gestartet.'), knopf('Zurück zu Heute', () => gehZu('heute'))];
  const kreis = h('div', { class: 'zeitring gross' }); kreis.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="spur0" cx="60" cy="60" r="52"/><circle class="bogen" cx="60" cy="60" r="52" stroke-dasharray="${UMFANG.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>`;
  kreis.append(h('strong', { id: 'k-zeit', role: 'timer' }));
  setTimeout(male);
  return h('div', { class: 'einheit ablauf', 'data-pos': 4 }, h('header', { class: 'held kurz' }, scheibe(),
      h('div', { class: 'reihe' }, h('span', { id: 'k-stand' }), knopf('Beenden', abbruch, 'schlicht')), h('div', { class: 'punkte' }, lauf.p.schritte.map(() => h('b', {}, h('span')))), h('h1', { id: 'k-titel', 'aria-live': 'assertive' }), h('p', { id: 'k-hinweis' })),
    h('p', { id: 'k-phase' }), kreis, h('p', { id: 'k-danach', class: 'leise' }),
    h('div', { class: 'zeile tasten' }, knopf('Zurück', () => springe(-1)), knopf('Pause', halte, 'ton', { id: 'k-halt' }), knopf('Weiter', () => springe(1))));
}
function male() {
  const z = document.getElementById('k-zeit'); if (!lauf || !z) return;
  const t = lauf.teile[lauf.i], s = lauf.p.schritte[t.nr], r = Math.max(0, uebrig()), $ = (id) => document.getElementById(id), setze = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  setze('k-zeit', String(Math.ceil(r))); setze('k-stand', `${lauf.p.name}, Übung ${t.nr + 1} von ${lauf.p.schritte.length}`); setze('k-titel', s.name); setze('k-hinweis', s.hinweis || '');
  setze('k-phase', lauf.rest != null ? 'Angehalten' : t.art === 'bereit' ? 'Mach dich bereit' : t.art === 'seite1' ? 'Erste Seite' : t.art === 'seite2' ? 'Andere Seite' : 'Los'); setze('k-halt', lauf.rest != null ? 'Fortsetzen' : 'Pause');
  const d = lauf.p.schritte[t.nr + 1]; setze('k-danach', d ? `Danach: ${d.name}` : 'Letzte Übung');
  const seite = document.querySelector('.ablauf'); seite.classList.toggle('bereit', t.art === 'bereit');
  seite.querySelector('.bogen').setAttribute('stroke-dashoffset', (UMFANG * (1 - Math.min(1, r / t.sek))).toFixed(1));
  seite.querySelectorAll('.punkte b').forEach((b, i) => { b.className = i < t.nr ? 'fertig' : ''; if (i === t.nr) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
}
function takt() {
  if (!lauf || lauf.rest != null || lauf.ende > jetzt()) return male();
  if (jetzt() - lauf.ende > 60000) { lauf.rest = lauf.teile[lauf.i].sek * 1000; return male(); } // Handy war länger weg: anhalten statt weiterlaufen
  lauf.getan += lauf.teile[lauf.i].sek;
  if (lauf.i + 1 >= lauf.teile.length) { lauf.i = lauf.teile.length - 1; return fertig(); }
  P.ruettle(); beginne(lauf.i + 1); male();
}
setInterval(takt, 200);

const trageEin = (p, min, alles) => db.speichere('aktivitaeten', { datum: L.isoTag(), art: p.name, dauer_min: min, anstrengung: 'Leicht', distanz_km: null, notiz: alles ? `${p.schritte.length} Übungen` : 'Nicht ganz fertig' });
async function fertig() {
  const { p, getan } = lauf, min = Math.max(1, Math.round(getan / 60)), voll = getan >= R.kurzDauer(p) * 0.9; lauf = null; P.stopp();
  if (getan < 60) { await gehZu('heute'); return melde('Unter einer Minute geübt, deshalb nicht eingetragen.'); }
  await trageEin(p, min, voll); await gehZu('heute');
  dialog(h('div', { class: 'rueckblick', 'data-pos': 4 }, h('div', { class: 'oben' }, h('h1', {}, `${p.name} geschafft`), h('div', { class: 'zahlen' }, h('div', {}, h('strong', {}, String(min)), h('span', {}, min === 1 ? 'Minute' : 'Minuten')), h('div', {}, h('strong', {}, String(p.schritte.length)), h('span', {}, 'Übungen')))),
    h('p', { class: 'leise' }, 'Ist als Aktivität eingetragen und steht unter „Zuletzt“.'), h('div', { class: 'zeile unten' }, knopf('Fertig', zu, 'ton'))));
}
function abbruch() {
  if (lauf.rest == null) halte(); const bisher = lauf.getan + lauf.teile[lauf.i].sek - uebrig(), min = Math.round(bisher / 60);
  const weg = async (text) => { lauf = null; P.stopp(); zu(); await gehZu('heute'); melde(text); };
  dialog(h('h1', {}, 'Schon aufhören?'), h('div', { class: 'wahl' }, knopf('Weitermachen', () => { zu(); if (lauf?.rest != null) halte(); }),
    bisher >= 60 && knopf(`${min} ${min === 1 ? 'Minute' : 'Minuten'} eintragen`, async () => { await trageEin(lauf.p, min, false); await weg('Eingetragen.'); }), knopf('Nicht eintragen', () => weg('Beendet.'))));
}
