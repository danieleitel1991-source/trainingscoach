// Oberfläche. Regeln stehen in logik.js, Speicherung in db.js, Backup in backup.js.
import * as db from './db.js';
import * as L from './logik.js';
import * as backup from './backup.js';
import { svg, symbol, scheibe, aktivReihe, aktivText, neuerEintrag, uebungWaehlen } from './aktiv.js';
import { ring, muskelkarte, konfetti, tonnen } from './grafik.js';
import { coach, wochenFeedback } from './coach.js';
import { wocheFaellig, wochenDaten } from './ki.js';
import * as A from './auswertung.js';
import * as P from './pause.js';
import { fortschritt, gewichtEintragen, rueckblick } from './fortschritt.js';
import { planSeite } from './plan.js';
import * as Z from './zeit.js';
import { einrichten, urlaubsKarte } from './urlaub.js';
import { gesundKarte, gesundSeite } from './gesundheit.js';
import { bremse as gesundBremse } from './gesund.js';
import * as R from './regeln.js';
import { vorherKarte, listenSeite, leereListen, checkAm } from './checkliste.js';
import { kurzKarte, ablaufSeite, laeuftProgramm } from './kurz.js';
import { nachfrageKarte, spuernaseKarte } from './schmerz.js';

export { starte, h, D, knopf, melde, dialog, zu, chips, lebt, lade, zeige, oeffne, notfall, datum, satzText, frage, steller, heute, gehZu, REGIONEN, WARNZEICHEN };

const $ = (id) => document.getElementById(id);
const HINWEIS = $('hinweis');
const REGIONEN = ['Unterer Rücken', 'Mittlerer Rücken', 'Knie rechts', 'Knie links', 'Schulter', 'Ellenbogen', 'Handgelenk', 'Nacken', 'Hüfte', 'Brust', 'Arme', 'Oberschenkel vorn', 'Beinrückseite', 'Waden', 'Andere Stelle'];
let bereich = 'heute', trainingId = null, pos = 0, D = {}, entwurf = null;

// ---------- Hilfen ----------
function h(name, attr = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v; // als Attribut von der Sicherheitsregel blockiert
    else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat(9).filter((x) => x != null && x !== false));
  return e;
}
// Verhindert Doppeltipper und zeigt jeden Fehler an.
const tu = (f) => async (ev) => {
  const k = ev?.currentTarget; if (k?.dataset?.aktiv) return; if (k?.dataset) k.dataset.aktiv = '1';
  try { await f(ev); } catch (e) { console.error(e); melde(e.message || 'Das hat nicht geklappt.', null, 8000); } finally { if (k?.dataset) delete k.dataset.aktiv; }
};
const knopf = (text, f, klasse, attr = {}) => h('button', { type: 'button', class: klasse, onclick: tu(f), ...attr }, text);
let meldeUhr;
function melde(text, aktion, ms = 4000) {
  clearTimeout(meldeUhr);
  ($('dialog').open ? $('dialog') : document.body).append(HINWEIS); // sonst verdeckt ein offener Dialog die Meldung
  HINWEIS.replaceChildren(h('div', {}, h('span', {}, text), aktion));
  if (ms) meldeUhr = setTimeout(() => HINWEIS.replaceChildren(), ms);
}
function dialog(...inhalt) { const d = $('dialog'); d.replaceChildren(...inhalt.flat(3).filter(Boolean)); if (!d.open) d.showModal(); d.tabIndex = -1; d.focus(); d.scrollTop = 0; } // Fokus aufs Fenster, sonst springt die Tastatur auf
const zu = () => { document.body.append(HINWEIS); $('dialog').close(); };
const frage = (titel, text, ja, f) => dialog(h('h1', {}, titel), h('p', {}, text), h('div', { class: 'zeile' }, knopf('Zurück', zu), knopf(ja, async () => { await f(); zu(); })));
const datum = (iso) => new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });
const vor = (iso) => { const n = L.tageSeit(iso); return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`; };
const uebung = (id) => D.uebungen.find((u) => u.id === id) || { name: 'Unbekannte Übung' };
const plan = (id) => D.plaene.find((p) => p.id === id);
const lebt = (l) => l.filter((x) => !x.geloescht);
const plaeneSortiert = () => lebt(D.plaene).filter((p) => p.aktiv).sort((a, b) => a.position - b.position);
const eintraege = (planId) => lebt(D.plan_uebungen).filter((e) => e.plan === planId).sort((a, b) => a.reihenfolge - b.reihenfolge);
const chips = (werte, gewaehlt, f, name) => h('div', { class: 'chips', role: 'group', 'aria-label': name }, werte.map((w) => h('button', { type: 'button', 'aria-pressed': String(w === gewaehlt()), onclick: (e) => {
  f(w === gewaehlt() ? null : w); [...e.currentTarget.parentNode.children].forEach((b, i) => b.setAttribute('aria-pressed', String(werte[i] === gewaehlt()))); } }, String(w))));
const regionWahl = (wert, f) => h('select', { 'aria-label': 'Körperregion', onchange: (e) => f(e.target.value) }, h('option', { value: '' }, 'Stelle wählen'), REGIONEN.map((r) => h('option', { value: r, selected: r === wert }, r)));
const WARNZEICHEN = 'Taubheit im Schritt oder an der Innenseite der Oberschenkel, neue Probleme beim Wasserlassen, neuer Kontrollverlust über Blase oder Darm, neue Schwäche oder Lähmung im Bein';

// ---------- Ablauf ----------
async function lade() {
  for (const t of L.TABELLEN) D[t] = await db.alle(t);
  if (await einrichten()) for (const t of L.TABELLEN) D[t] = await db.alle(t);
  for (const k of ['backup', 'backup_ok', 'backup_fehler', 'coach', 'geraet', 'wochenfeedback', 'gepackt', 'entlastung_spaeter']) D[k] = await db.meta(k);
  D.offen = (await db.offene()).length; P.einstellen(D.geraet);
}
async function gehZu(b) { bereich = b; await zeige(); scrollTo(0, 0); }
async function zeige(neuLaden = true) {
  if (neuLaden) await lade();
  const t = trainingId && D.trainings.find((x) => x.id === trainingId && x.status === 'laeuft');
  if (!t) trainingId = null;
  $('inhalt').replaceChildren(...[t ? training(t) : { heute, plan: planSeite, fortschritt, coach, beschwerden, mehr, liste: listenSeite, verlauf: verlaufSeite, ablauf: ablaufSeite, gesundheit: gesundSeite }[bereich]()].flat(9).filter(Boolean));
  $('leiste').style.display = t || (bereich === 'ablauf' && laeuftProgramm()) ? 'none' : '';
  $('leiste').replaceChildren(...[['heute', 'Heute'], ['plan', 'Plan'], ['fortschritt', 'Fortschritt'], ['coach', 'Coach'], ['mehr', 'Mehr']].map(([k, n]) => h('button', { type: 'button', 'aria-current': (['beschwerden', 'liste', 'verlauf', 'gesundheit'].includes(bereich) ? 'heute' : bereich) === k && 'page', onclick: tu(async () => { bereich = k; await zeige(); scrollTo(0, 0); }) }, symbol(k), n)));
  Z.nurBei(t ? entwurf?.schluessel : null); P.wach(!!t || (bereich === 'ablauf' && laeuftProgramm())); P.male();
  const held = document.querySelector('.held');
  document.querySelector('meta[name=theme-color]').content = held ? getComputedStyle(held).backgroundColor : '#14161a';
}

// ---------- Heute ----------
function heute() {
  const naechster = L.naechsterPlan(D.plaene, D.trainings);
  if (!naechster) return [h('section', { class: 'held' }, scheibe(), h('h1', {}, 'Dein Training'), h('p', {}, 'Lade deine Startdatei mit dem Trainingsplan. Mit einem Backup geht es unter „Mehr“ weiter.'), dateiKnopf('Startdatei laden', 'haupt'))];
  const laeuft = lebt(D.trainings).find((t) => t.status === 'laeuft');
  const letztes = L.letztesTraining(D.trainings);
  const p = laeuft ? plan(laeuft.plan) || { name: laeuft.plan_name, position: 4 } : naechster;
  const liste = laeuft ? laeuft.uebungen : eintraege(p.id);
  const ruhe = !laeuft && (L.ruheHinweis(letztes) || L.aktivHinweis(D.aktivitaeten));
  const stark = L.aktuelleBeschwerden(D.beschwerden);
  const zuletzt = [...lebt(D.trainings).filter((t) => t.status !== 'laeuft').map((t) => [new Date(t.beginn), () => verlauf(t)]), ...lebt(D.aktivitaeten).map((a) => [new Date(a.datum + 'T12:00'), () => aktivZeile(a)])].sort((a, b) => b[0] - a[0]), anzahl = zuletzt.length; zuletzt.length = Math.min(5, anzahl);
  const leicht = R.laufendeEntlastung(D), satzzahl = (e) => (leicht && !laeuft ? R.entlastungsSaetze(e.saetze) : e.saetze);
  return [
    h('section', { class: 'held', 'data-pos': p.position }, scheibe(),
      h('p', { class: 'ueber' }, laeuft ? 'Läuft gerade' : 'Als Nächstes'), h('h1', {}, p.name),
      h('div', { class: 'zahlen' }, kennzahl(liste.length, liste.length === 1 ? 'Übung' : 'Übungen'), kennzahl(liste.reduce((n, e) => n + satzzahl(e), 0), 'Sätze')),
      h('p', { class: 'klein' }, letztes ? `Zuletzt ${letztes.plan_name}, ${vor(letztes.beginn)}` : 'Dein erstes Training in der App'),
      knopf(laeuft ? 'Training fortsetzen' : 'Training starten', () => (laeuft ? oeffne(laeuft) : starte(p)), 'haupt'),
      !laeuft && knopf('Andere Einheit wählen', () => dialog(h('h1', {}, 'Welche Einheit?'), h('p', { class: 'leise' }, 'Danach geht es von dort aus der Reihe nach weiter.'), h('div', { class: 'wahl' }, plaeneSortiert().map((x) => knopf(x.name, async () => { zu(); await starte(x); }))), h('div', { class: 'zeile' }, knopf('Zurück', zu))), 'schlicht')),
    leicht && h('div', { class: 'meldung gut' }, h('p', {}, h('strong', {}, 'Entlastungswoche '), `bis ${datum(leicht.bis)}. Halb so viele Sätze, rund 10 Prozent leichter.`), knopf('Vorzeitig beenden', () => frage('Entlastungswoche beenden?', 'Ab dem nächsten Training gilt wieder dein normaler Plan.', 'Beenden', async () => { await db.speichere('einstellungen', { ...leicht, geloescht: L.isoTag() === leicht.von, bis: tagPlus(-1) }); await zeige(); }))),
    ruhe && h('div', { class: 'meldung' }, h('p', {}, ruhe)),
    stark.length > 0 && h('div', { class: 'meldung stopp' }, h('p', {}, h('strong', {}, 'Zuletzt stärkere Beschwerden: '), stark.map((b) => `${b.region} ${b.staerke}/10 (${vor(b.zeitpunkt)})`).join(', ')), h('p', {}, 'Trainiere leichter, ersetze betroffene Übungen oder nimm dir noch einen Tag Pause.')),
    !laeuft && gesundKarte(),
    !laeuft && [nachfrageKarte(), vorherKarte(), entlastungsKarte()],
    wochenKarte(),
    !laeuft && kurzKarte(), !laeuft && urlaubsKarte(),
    !laeuft && D.backup && wocheFaellig(D, D.wochenfeedback) && h('section', { class: 'wkarte' }, symbol('coach'),
      h('div', {}, h('h2', {}, 'Dein Wochen-Feedback ist bereit'), h('p', { class: 'leise klein' }, `Rückblick auf ${wochenDaten(D).zeitraum} mit Vorschlägen für die nächste Woche. Deine Trainingsdaten gehen dafür wie beim Coach an Google Gemini.`)),
      knopf('Feedback holen', async () => { bereich = 'coach'; await zeige(); scrollTo(0, 0); await wochenFeedback(); }, 'ton')),
    muskelKarteHeute(),
    h('div', { class: 'zeile schnell' }, h('button', { type: 'button', onclick: tu(async () => { bereich = 'beschwerden'; await zeige(); scrollTo(0, 0); }) }, symbol('beschwerden'), 'Beschwerden'), h('button', { type: 'button', onclick: tu(gewichtEintragen) }, symbol('waage'), 'Körpergewicht')),
    aktivReihe(),
    zuletzt.length > 0 && [h('h2', {}, 'Zuletzt'), zuletzt.map((z) => z[1]()), anzahl > zuletzt.length && knopf(`Alle ${anzahl} Einträge anzeigen`, () => gehZu('verlauf'), 'breit')],
    backupZeile(),
  ];
}
const tagPlus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return L.isoTag(d); };
function entlastungsKarte() {
  if (D.entlastung_spaeter && L.tageSeit(D.entlastung_spaeter) < 7) return null;
  const f = R.entlastungFaellig(D); if (!f) return null;
  return h('section', { class: 'karte' }, h('h2', {}, 'Zeit für eine leichtere Woche?'), h('p', {}, f.grund, ' Sieben Tage mit halb so vielen Sätzen und etwas weniger Gewicht helfen oft, wieder voranzukommen. Dein Plan bleibt unverändert.'),
    h('div', { class: 'zeile' }, knopf('Später', async () => { await db.setzeMeta('entlastung_spaeter', new Date().toISOString()); await zeige(); }), knopf('Woche starten', async () => {
      await db.speichere('einstellungen', { art: 'entlastung', von: L.isoTag(), bis: tagPlus(6), grund: f.grund }); await zeige(); scrollTo(0, 0); melde('Entlastungswoche gestartet.'); }, 'ton')));
}
const kennzahl = (wert, name) => h('div', {}, h('strong', {}, String(wert)), h('span', {}, name));
function wochenKarte() {
  const u = A.ueberblick(D), w = L.woche(D.trainings, D.aktivitaeten), wert = (zahl, name, dazu) => h('div', {}, h('strong', {}, zahl), h('span', {}, name), dazu && h('small', {}, dazu));
  return h('section', { class: 'karte wochenkarte' }, ring(u.einheiten / u.ziel, `${u.einheiten}/${u.ziel}`, u.einheiten === 1 ? 'Einheit' : 'Einheiten'),
    h('div', { class: 'werte' }, h('h2', {}, 'Diese Woche'), wert(tonnen(u.kg), 'bewegt', u.kgDavor > 0 && `Vorwoche ${tonnen(u.kgDavor)}`), wert(String(u.serie), u.serie === 1 ? 'Woche in Folge' : 'Wochen in Folge')),
    h('ol', { class: 'tage' }, w.tage.map((t, i) => h('li', { class: [t.kraft.length > 0 && 'kraft', !t.kraft.length && t.aktiv.length > 0 && 'aktiv', i === w.heute && 'heute'].filter(Boolean).join(' ') || null, 'data-pos': t.kraft.length ? plan(t.kraft[0].plan)?.position || 4 : null },
      h('i'), h('span', {}, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][i])))));
}
function muskelKarteHeute() {
  const stand = A.muskelStand(D), oben = Object.entries(stand).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const geplant = new Set(lebt(D.plan_uebungen).filter((e) => plan(e.plan)?.aktiv).map((e) => uebung(e.uebung).muskelgruppe).filter(Boolean)), offen = [...geplant].filter((m) => !stand[m]);
  return h('section', { class: 'karte muskelblock' }, h('h2', {}, 'Deine Muskeln, letzte 7 Tage'),
    h('div', { class: 'reihe' }, muskelkarte(stand, (m, n) => melde(n ? `${m}: ${n} ${n === 1 ? 'Satz' : 'Sätze'} in den letzten 7 Tagen` : `${m}: in den letzten 7 Tagen noch kein Satz`, null, 2500)),
      h('div', { class: 'rang' }, oben.length ? h('ul', {}, oben.map(([m, n]) => h('li', {}, h('span', {}, m), h('strong', {}, String(n))))) : h('p', { class: 'leise klein' }, 'Nach deinem nächsten Training leuchten hier die Muskeln auf, die du trainiert hast.'),
        oben.length > 0 && offen.length > 0 && h('p', { class: 'leise klein' }, `Noch offen: ${offen.slice(0, 4).join(', ')}${offen.length > 4 ? ` und ${offen.length - 4} weitere` : ''}`))));
}
function aktivZeile(a) {
  return h('details', { 'data-pos': 4, class: 'streifen' }, h('summary', {}, `${datum(a.datum)}: ${a.art}`), h('p', {}, aktivText(a)),
    knopf('Löschen', () => frage('Aktivität löschen?', `${a.art}, ${datum(a.datum)}`, 'Löschen', async () => { await db.speichere('aktivitaeten', { ...a, geloescht: true }); await zeige(); }), 'schlicht'));
}
function verlauf(t) {
  const s = lebt(D.saetze).filter((x) => x.training === t.id);
  const ids = [...new Set(s.map((x) => x.uebung))];
  return h('details', { class: 'streifen', 'data-pos': plan(t.plan)?.position || 4 }, h('summary', {}, `${datum(t.beginn)}: ${t.plan_name}, ${s.length} ${s.length === 1 ? 'Satz' : 'Sätze'}${t.status === 'abgebrochen' ? ' (abgebrochen)' : ''}${t.entlastung ? ' (leichte Woche)' : ''}`),
    s.length > 0 && h('p', { class: 'leise klein' }, 'Tippe auf einen Satz, um Werte, Schmerz oder Notiz zu ändern.'),
    h('ul', { class: 'liste' }, ids.map((id) => { const u = uebung(id); return h('li', {}, u.name, h('div', { class: 'satzchips' }, s.filter((x) => x.uebung === id).sort((a, b) => a.satz_nr - b.satz_nr).map((x) =>
      h('button', { type: 'button', 'aria-label': `${u.name}, Satz ${x.satz_nr} ändern`, onclick: () => satzAendern(t, { uebung: id }, u, x) }, L.istZeit(u) ? L.satzKurz(x, u) : `${u.gewichtsart === 'koerpergewicht' && !x.gewicht ? '' : `${L.kg(x.gewicht)} × `}${x.wdh}`, x.schmerz > 0 && h('small', {}, `Schmerz ${x.schmerz}`))))); })),
    h('div', { class: 'reihe' }, t.status === 'abgeschlossen' && s.length > 0 ? knopf('Rückblick ansehen', () => rueckblick(t), 'schlicht') : h('span'), knopf('Training löschen', () => loescheTraining(t), 'schlicht rot')));
}
/** Löscht ein Training samt Sätzen in einem Schritt. Gelöschtes ist nur markiert, deshalb geht Rückgängig. */
function loescheTraining(t) {
  const s = lebt(D.saetze).filter((x) => x.training === t.id), vorher = L.naechsterPlan(D.plaene, D.trainings), danach = L.naechsterPlan(D.plaene, D.trainings.filter((x) => x.id !== t.id));
  frage('Training löschen?', `${t.plan_name} vom ${datum(t.beginn)} mit ${s.length} ${s.length === 1 ? 'Satz' : 'Sätzen'}. Kurven und Rekorde werden ohne dieses Training berechnet.${vorher && danach && vorher.id !== danach.id ? ` Als Nächstes ist dann ${danach.name} dran statt ${vorher.name}.` : ''}`, 'Löschen', async () => {
    const setze = (geloescht) => db.speichereAlle([['trainings', { ...t, geloescht }], ...s.map((x) => ['saetze', { ...x, geloescht }])]);
    await setze(true); await zeige();
    setTimeout(() => melde('Training gelöscht.', knopf('Rückgängig', async () => { await setze(false); await zeige(); melde('Wieder da.'); }), 8000));
  });
}
/** Alle Trainings und Aktivitäten, nach Monat sortiert. */
function verlaufSeite() {
  const l = [...lebt(D.trainings).filter((t) => t.status !== 'laeuft').map((t) => [new Date(t.beginn), () => verlauf(t)]), ...lebt(D.aktivitaeten).map((a) => [new Date(a.datum + 'T12:00'), () => aktivZeile(a)])].sort((a, b) => b[0] - a[0]);
  let monat = ''; return [knopf('Zurück zu Heute', () => gehZu('heute'), 'schlicht zurueck'), h('h1', {}, 'Verlauf'), l.length ? l.map(([d, f]) => { const m = d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), kopf = m !== monat && h('h2', {}, m); monat = m; return [kopf, f()]; }) : h('p', {}, 'Noch keine Einträge.')];
}
function satzText(s, u) {
  if (L.istZeit(u)) return new Set(s.map((x) => x.gewicht)).size === 1 ? `${s[0].gewicht ? `${L.gewichtText(s[0], u)}, ` : ''}${s.map((x) => x.wdh).join(' / ')} s` : s.map((x) => L.satzKurz(x, u)).join(' / ');
  if (new Set(s.map((x) => x.gewicht)).size === 1) return `${L.gewichtText(s[0], u)} × ${s.map((x) => x.wdh).join(' / ')}`;
  return s.map((x) => `${L.kg(x.gewicht)} × ${x.wdh}`).join(' / ');
}
function backupZeile() {
  if (!D.backup) return h('div', { class: 'meldung' }, h('p', {}, 'Backup ist noch nicht verbunden. Deine Daten liegen nur auf diesem Handy.'), knopf('Backup einrichten', async () => { bereich = 'mehr'; await zeige(); }));
  const alt = !D.backup_ok || L.tageSeit(D.backup_ok) > 7;
  const text = D.backup_ok ? `Backup: ${vor(D.backup_ok)}${D.offen ? `, ${D.offen} Einträge warten` : ''}` : 'Backup: noch nie gelaufen';
  return alt || D.backup_fehler ? h('div', { class: 'meldung' }, h('p', {}, text), D.backup_fehler && h('p', {}, D.backup_fehler)) : h('p', { class: 'leise klein' }, text);
}

// ---------- Training ----------
async function starte(p) {
  if (lebt(D.trainings).some((t) => t.status === 'laeuft')) throw new Error('Es läuft schon ein Training.');
  navigator.storage?.persist?.();
  const t = await db.speichere('trainings', { plan: p.art === 'urlaub' ? null : p.id, plan_name: p.name, beginn: new Date().toISOString(), ende: null, status: 'laeuft', notiz: '', entlastung: !!R.laufendeEntlastung(D),
    uebungen: eintraege(p.id).map((e) => ({ uebung: e.uebung, superset: e.superset ?? null, saetze: R.laufendeEntlastung(D) ? R.entlastungsSaetze(e.saetze) : e.saetze, wdh_von: e.wdh_von, wdh_bis: e.wdh_bis, pause_sek: e.pause_sek, startgewicht: e.startgewicht ?? null, vorgabe: e.vorgabe ?? null, uebersprungen: false })) });
  await lade(); await oeffne(t);
}
const saetzeVon = (t, e) => lebt(D.saetze).filter((s) => s.training === t.id && s.uebung === e.uebung).sort((a, b) => a.satz_nr - b.satz_nr);
const anzahlen = (t) => t.uebungen.map((e) => saetzeVon(t, e).length);
const istFertig = (t, e) => e.uebersprungen || saetzeVon(t, e).length >= e.saetze;
async function oeffne(t) {
  trainingId = t.id; pos = Math.max(0, t.uebungen.findIndex((e) => !istFertig(t, e))); entwurf = null;
  const s = lebt(D.saetze).filter((x) => x.training === t.id).sort((a, b) => b.erstellt_am.localeCompare(a.erstellt_am))[0], sek = s && (t.uebungen.find((e) => e.uebung === s.uebung)?.pause_sek || 90);
  const i = s ? t.uebungen.findIndex((e) => e.uebung === s.uebung) : -1, zug = i >= 0 && R.partner(t.uebungen, i) >= 0 ? R.naechsterZug(t.uebungen, i, anzahlen(t)) : null;
  if (zug && !istFertig(t, t.uebungen[zug.pos])) pos = zug.pos; // mitten im Supersatz weitermachen
  if (s && zug?.pause !== false) P.starte(sek, +new Date(s.erstellt_am) + sek * 1000); else P.stopp(); // laufende Pause nach einem Neustart fortsetzen
  await zeige(); scrollTo(0, 0);
}
async function gehe(i) { pos = i; entwurf = null; await zeige(); scrollTo(0, 0); }

function training(t) {
  const e = t.uebungen[pos], u = uebung(e.uebung), bisher = saetzeVon(t, e);
  const normale = D.trainings.filter((y) => !y.entlastung), basis = normale.some((y) => y.id !== t.id && !y.geloescht && D.saetze.some((s) => !s.geloescht && s.training === y.id && s.uebung === e.uebung)) ? normale : D.trainings; // leichte Wochen sind kein Maßstab
  const alt = L.letzteSaetze(e.uebung, basis, D.saetze, t.id);
  const schonen = gesundBremse(D), check = checkAm(t.beginn), partner = R.partner(t.uebungen, pos);
  const zeit = L.istZeit(u), schluessel = `${t.id}/${e.uebung}/${bisher.length}/${u.messart || ''}`; // nach dem Umstellen gelten die alten Eingaben nicht mehr
  if (entwurf?.schluessel !== schluessel) entwurf = { schluessel, ...L.vorbelegung(schonen ? { ...e, vorgabe: null } : e, u, bisher, alt.saetze, alt.datum), rir: null, schmerz: null, schmerzregion: '', notiz: '' };
  const x = entwurf, koerper = u.gewichtsart === 'koerpergewicht';
  const altSchmerz = alt.saetze.filter((s) => s.schmerz > 0).sort((a, b) => b.schmerz - a.schmerz)[0];
  const jetztSchmerz = L.schmerzHinweis(Math.max(0, ...bisher.map((s) => s.schmerz || 0)));
  const fertig = istFertig(t, e), alleFertig = t.uebungen.every((y) => istFertig(t, y));
  const letzte = pos === t.uebungen.length - 1;
  const vorgabe = schonen ? null : L.gueltigeVorgabe(e, alt.datum), heutige = lebt(D.saetze).filter((s) => s.training === t.id);
  const tipp = !bisher.length && !e.uebersprungen && A.vorschlag({ eintrag: e, uebung: u, verlauf: A.historie(e.uebung, basis, D.saetze, t.id), vorgabe: t.entlastung ? null : vorgabe, ruhig: R.ruhigerTag(check), schonen, entlastung: !!t.entlastung, beschwerden: D.beschwerden, schmerzHeute: heutige.some((s) => s.schmerz > 0) });
  const offene = t.uebungen.map((y, i) => (i !== pos && !istFertig(t, y) ? i : -1)).filter((i) => i >= 0), naechste = fertig && offene.length ? offene.find((i) => i > pos) ?? offene[0] : letzte ? null : pos + 1;
  const weiter = naechste == null ? null : knopf('Nächste Übung', () => gehe(naechste), fertig && !alleFertig && 'haupt');
  const speichern = knopf(`Satz ${x.satz_nr} speichern`, () => speichereSatz(t, e, u), 'haupt'); speichern.append(h('small', { id: 'werte' }, werteText(u)));
  const satzForm = h('div', { class: 'satzform' },
    h('h2', {}, `Satz ${x.satz_nr} von ${Math.max(e.saetze, x.satz_nr)}`),
    steller(gewichtName(u), x, 'gewicht', u.schritt || 2.5, { nach: () => { zeigeWerte(); document.getElementById('aufwaermen')?.replaceWith(aufwaermKarte(t, e, u) || h('div', { id: 'aufwaermen' })); } }),
    zeit && Z.stoppuhr(schluessel, e, (n) => { x.wdh = n; if ($('f-wdh')) $('f-wdh').value = String(n); zeigeWerte(); }),
    steller(wdhName(u), x, 'wdh', zeit ? L.ZEIT_SCHRITT : 1, { ganz: true, min: 1, nach: zeigeWerte }),
    h('details', { open: x.schmerz != null || !!x.notiz }, h('summary', {}, 'Schmerz oder Notiz'),
      schmerzFelder(x, 'notiz')),
    h('div', { class: 'fuss' }, speichern));
  return h('div', { class: 'einheit', 'data-pos': plan(t.plan)?.position || 4 },
    h('header', { class: 'held kurz' }, scheibe(),
      h('div', { class: 'reihe' }, h('span', {}, `${t.plan_name}, Übung ${pos + 1} von ${t.uebungen.length}${dauerText(t)}`), knopf('Beenden', () => beenden(t), 'schlicht')),
      h('div', { class: 'punkte' }, t.uebungen.map((y, i) => h('button', { type: 'button', class: istFertig(t, y) && 'fertig', 'aria-current': i === pos && 'step', 'aria-label': `${i + 1}: ${uebung(y.uebung).name}`, onclick: tu(() => gehe(i)) }, h('span')))),
      h('h1', {}, u.name), h('p', {}, `Ziel: ${e.wdh_von} bis ${e.wdh_bis} ${zeit ? 'Sekunden' : 'Wiederholungen'}, ${L.pauseText(e.pause_sek || 90)} Pause`)),
    pausenBlock(t, e, u, bisher),
    partner >= 0 && h('div', { class: 'paarkarte' }, symbol('paar'), h('span', {}, h('small', {}, 'Supersatz im Wechsel mit'), h('strong', {}, uebung(t.uebungen[partner].uebung).name)), knopf('Lösen', () => loesePaar(t), 'schlicht')),
    !e.uebersprungen && satzSpur(t, e, u, bisher),
    !bisher.length && u.hinweis && h('p', { class: 'klein hinweis' }, u.hinweis),
    h('p', { class: 'zuletzt' }, h('small', {}, alt.datum ? `Zuletzt, ${datum(alt.datum)}` : 'Noch keine Werte in der App'), alt.datum ? satzText(alt.saetze, u) : e.startgewicht != null ? `Start mit ${L.kg(e.startgewicht)} kg` : koerper ? 'Körpergewicht' : 'Leicht beginnen und herantasten'),
    vorgabe != null && h('p', {}, h('strong', {}, `Vorgabe für heute: ${L.kg(vorgabe)} kg`)),
    tipp && tippKarte(tipp, e),
    !bisher.length && !e.uebersprungen && P.einstellung().aufwaermen !== false && R.willAufwaermen(e, pos) && (aufwaermKarte(t, e, u) || h('div', { id: 'aufwaermen' })),
    altSchmerz && h('div', { class: 'meldung' }, h('p', {}, `Letztes Mal Schmerz ${altSchmerz.schmerz}/10${altSchmerz.schmerzregion ? ` (${altSchmerz.schmerzregion})` : ''}. Heute nicht steigern.`)),
    jetztSchmerz && h('div', { class: `meldung ${jetztSchmerz.stufe}` }, h('p', {}, jetztSchmerz.text)),
    jetztSchmerz?.stufe === 'stopp' && !fertig ? [knopf('Alternative wählen', () => ersetzen(t), 'haupt'), h('details', {}, h('summary', {}, 'Trotzdem einen Satz eintragen'), satzForm)]
      : e.uebersprungen ? h('div', { class: 'meldung' }, h('p', {}, 'Übersprungen'), knopf('Doch machen', () => setzeEintrag(t, { uebersprungen: false })))
      : fertig ? h('p', { class: 'geschafft' }, e.saetze === 1 ? 'Der Satz ist gespeichert.' : `Alle ${e.saetze} Sätze sind gespeichert.`, ' Mit dem Plus oben hängst du noch einen an.') : satzForm,
    alleFertig && t.plan && h('p', { class: 'leise' }, 'Alle geplanten Übungen sind erledigt.'),
    alleFertig ? h('div', { class: 'fuss' }, knopf('Training abschließen', () => abschliessen(t, 'abgeschlossen'), 'haupt')) : fertig && weiter && h('div', { class: 'fuss' }, weiter),
    h('div', { class: 'zeile' }, pos > 0 && knopf('Zurück', () => gehe(pos - 1)), alleFertig || !fertig ? weiter : null),
    h('div', { class: 'zeile' }, bisher.length === 0 && knopf('Übung ersetzen', () => ersetzen(t), 'schlicht'), knopf('Übung hinzufügen', () => uebungWaehlen('Übung hinzufügen', (x2) => fuegeHinzu(t, x2), new Set(t.uebungen.map((y) => y.uebung))), 'schlicht'), partner < 0 && !fertig && offene.length > 0 && knopf('Supersatz', () => paarWaehlen(t), 'schlicht'), !zeit && u.gewichtsart === 'koerpergewicht' && knopf('Auf Zeit umstellen', () => Z.umstellen(u), 'schlicht'), !fertig && knopf('Überspringen', async () => { await setzeEintrag(t, { uebersprungen: true }, false); await (naechste == null ? zeige() : gehe(naechste)); }, 'schlicht')));
}
/** Aufwärmsätze zum Abhaken. Sie werden nie als Satz gespeichert und zählen deshalb nirgends mit. */
function aufwaermKarte(t, e, u) {
  const l = R.aufwaermen(entwurf.gewicht, u); if (!l.length) return null;
  const da = new Set(e.aufgewaermt || []);
  return h('section', { class: 'aufw', id: 'aufwaermen' }, h('div', { class: 'reihe' }, h('h2', {}, 'Aufwärmen'), h('span', { class: 'leise klein' }, 'zählt nicht mit')),
    h('div', { class: 'aufwreihe' }, l.map((a, i) => h('button', { type: 'button', 'aria-pressed': String(da.has(i)), 'aria-label': `Aufwärmsatz ${i + 1}: ${L.kg(a.gewicht)} kg, ${a.wdh} Wiederholungen`, onclick: tu(async (ev) => {
      const k = ev.currentTarget; if (da.has(i)) da.delete(i); else da.add(i); k.setAttribute('aria-pressed', String(da.has(i)));
      const akt = D.trainings.find((y) => y.id === t.id), neu = await db.speichere('trainings', { ...akt, uebungen: akt.uebungen.map((y) => (y.uebung === e.uebung ? { ...y, aufgewaermt: [...da] } : y)) });
      D.trainings = D.trainings.map((y) => (y.id === t.id ? neu : y)); }) }, h('strong', {}, `${L.kg(a.gewicht)} kg`), h('span', {}, `${a.wdh} Wdh.`)))));
}
function paarWaehlen(t) {
  const akt = D.trainings.find((y) => y.id === t.id), frei = akt.uebungen.map((y, i) => i).filter((i) => i !== pos && !istFertig(akt, akt.uebungen[i]) && R.partner(akt.uebungen, i) < 0);
  dialog(h('h1', {}, 'Supersatz'), h('p', { class: 'leise' }, `Du machst abwechselnd einen Satz ${uebung(akt.uebungen[pos].uebung).name} und einen Satz der anderen Übung. Pause ist erst nach beiden. Nimm am besten zwei Übungen für verschiedene Muskeln. Gilt nur für heute.`),
    frei.length ? h('div', { class: 'wahl' }, frei.map((i) => knopf(uebung(akt.uebungen[i].uebung).name, async () => { const k = crypto.randomUUID(); zu(); await db.speichere('trainings', { ...akt, uebungen: akt.uebungen.map((y, n) => (n === pos || n === i ? { ...y, superset: k } : y)) }); await zeige(); }))) : h('p', {}, 'Gerade ist keine weitere Übung frei.'),
    h('div', { class: 'zeile' }, knopf('Zurück', zu)));
}
async function loesePaar(t) {
  const akt = D.trainings.find((y) => y.id === t.id), k = akt.uebungen[pos].superset;
  await db.speichere('trainings', { ...akt, uebungen: akt.uebungen.map((y) => (y.superset === k ? { ...y, superset: null } : y)) }); await zeige(); melde('Supersatz für heute gelöst.');
}
const dauerText = (t) => { const m = Math.floor((Date.now() - new Date(t.beginn)) / 6e4); return m >= 1 && m < 300 ? `, ${m} min` : ''; };
const gewichtName = (u) => (u.gewichtsart === 'koerpergewicht' ? 'Zusatzgewicht (kg)' : u.gewichtsart === 'je_hantel' ? 'Gewicht je Hantel (kg)' : 'Gewicht (kg)');
const wdhName = (u) => (L.istZeit(u) ? (u.einseitig ? 'Sekunden je Seite' : 'Sekunden') : u.einseitig ? 'Wiederholungen je Seite' : 'Wiederholungen');

/** Alle Sätze der Übung auf einen Blick: erledigte antippen zum Ändern, mit Minus und Plus die Zahl für heute anpassen. */
function satzSpur(t, e, u, bisher) {
  const offen = Math.max(0, e.saetze - bisher.length), koerper = u.gewichtsart === 'koerpergewicht';
  const kurz = (s) => (L.istZeit(u) ? `${s.gewicht ? `+${L.kg(s.gewicht)}, ` : ''}${s.wdh} s` : `${koerper ? (s.gewicht ? `+${L.kg(s.gewicht)}` : 'Körper') : L.kg(s.gewicht)} × ${s.wdh}`);
  const dazu = (s) => [s.rir != null && `${stufen(u)[Math.min(4, s.rir)]} übrig`, s.schmerz > 0 && `Schmerz ${s.schmerz}`].filter(Boolean).join(', ');
  return h('section', { class: 'spur-saetze' },
    h('div', { class: 'reihe' }, h('h2', {}, `${bisher.length} von ${e.saetze} ${e.saetze === 1 ? 'Satz' : 'Sätzen'}`),
      h('div', { class: 'satzzahl', role: 'group', 'aria-label': 'Anzahl der Sätze heute' },
        knopf('−', () => aendereSaetze(t, e, bisher.length, -1), 'rund', { 'aria-label': 'Einen Satz weniger', disabled: e.saetze <= Math.max(1, bisher.length) }),
        h('span', {}, 'Sätze'),
        knopf('+', () => aendereSaetze(t, e, bisher.length, 1), 'rund', { 'aria-label': 'Einen Satz mehr', disabled: e.saetze >= 10 }))),
    h('ol', { class: 'saetze' },
      bisher.map((s) => h('li', {}, h('button', { type: 'button', class: 'satz fertig', 'aria-label': `Satz ${s.satz_nr}, ${L.satzKurz(s, u)}. Ändern oder löschen`, onclick: () => satzAendern(t, e, u, s) }, h('b', {}, String(s.satz_nr)), h('span', { class: 'wert' }, kurz(s)), dazu(s) && h('small', {}, dazu(s))))),
      Array.from({ length: offen }, (_, i) => h('li', {}, h('div', { class: `satz ${i ? 'offen' : 'jetzt'}` }, h('b', {}, String(bisher.length + i + 1)), h('span', {}, i ? 'Offen' : 'Jetzt'))))));
}
async function aendereSaetze(t, e, erledigt, d) {
  const n = L.satzzahl(e.saetze + d, erledigt); if (n === e.saetze) return;
  const akt = D.trainings.find((y) => y.id === t.id);
  await db.speichere('trainings', { ...akt, uebungen: akt.uebungen.map((y, i) => (i === pos ? { ...y, saetze: n, uebersprungen: false } : y)) });
  await zeige(); // die schon eingestellten Werte für den nächsten Satz bleiben stehen
  melde(`Heute ${n} ${n === 1 ? 'Satz' : 'Sätze'}.${t.plan ? ' Dein Plan bleibt, wie er ist.' : ''}`, null, 2500);
}
function pruefeSatz(x, u) {
  if (x.gewicht == null || x.gewicht > 500) throw new Error('Trage ein Gewicht zwischen 0 und 500 kg ein.');
  L.pruefeMenge(x.wdh, u);
}
const STUFEN = ['0', '1', '2', '3', '4+'], ZEITSTUFEN = ['0 s', '5 s', '10 s', '15 s', '20+ s'];
const stufen = (u) => (L.istZeit(u) ? ZEITSTUFEN : STUFEN), reserveFrage = (u) => (L.istZeit(u) ? 'Wie lange wäre es noch gegangen?' : 'Wie viele wären noch gegangen?');
/** Ändert einen gespeicherten Satz, auch nach dem Training: Werte, Reserve, Schmerz und Notiz. */
function satzAendern(t, e, u, s, nurSchmerz = false) {
  const x = { gewicht: s.gewicht, wdh: s.wdh, rir: s.rir ?? null, schmerz: s.schmerz ?? null, schmerzregion: s.schmerzregion || '', notiz: s.notiz || '' };
  dialog(h('div', { 'data-pos': plan(t.plan)?.position || 4 }, h('p', { class: 'leise klein' }, u.name), h('h1', {}, nurSchmerz ? `Satz ${s.satz_nr}: Schmerz oder Notiz` : `Satz ${s.satz_nr} ändern`),
    !nurSchmerz && [steller(gewichtName(u), x, 'gewicht', u.schritt || 2.5, { id: 'b-gewicht' }), steller(wdhName(u), x, 'wdh', L.istZeit(u) ? L.ZEIT_SCHRITT : 1, { id: 'b-wdh', ganz: true, min: 1 }),
      h('label', {}, reserveFrage(u)), chips(stufen(u), () => (x.rir == null ? null : stufen(u)[Math.min(4, x.rir)]), (w) => { x.rir = w == null ? null : stufen(u).indexOf(w); }, 'Reserve')],
    schmerzFelder(x, 'b-notiz'),
    !nurSchmerz && knopf('Diesen Satz löschen', () => frage('Satz löschen?', `Satz ${s.satz_nr} wird entfernt.`, 'Löschen', () => loescheSatz(t, e, s)), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      pruefeSatz(x, u); pruefeSchmerz(x);
      await db.speichere('saetze', { ...s, gewicht: x.gewicht, wdh: x.wdh, rir: x.rir, schmerz: x.schmerz, schmerzregion: x.schmerz > 0 ? x.schmerzregion : '', notiz: x.notiz.trim() });
      if (!nurSchmerz) entwurf = null; // beim Nachtragen bleiben die eingestellten Werte für den nächsten Satz stehen
      zu(); await zeige(); melde('Gespeichert.', null, 2000);
    }, 'ton'))));
}
const schmerzFelder = (x, id) => [h('label', {}, 'Schmerz (0 bis 10)'), chips([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], () => x.schmerz, (w) => { x.schmerz = w; }, 'Schmerz'),
  h('label', {}, 'Wo?'), regionWahl(x.schmerzregion, (w) => { x.schmerzregion = w; }),
  h('label', { for: id }, 'Notiz'), h('input', { id, value: x.notiz, oninput: (ev) => { x.notiz = ev.target.value; } })];
function pruefeSchmerz(x) { if (x.schmerz > 0 && !x.schmerzregion) throw new Error('Wähle noch die Stelle, an der es schmerzt.'); }
// Steht auf dem Speicherknopf, damit nie ungesehene Werte gespeichert werden.
const werteText = (u) => (entwurf.gewicht == null || entwurf.wdh == null ? 'Werte fehlen noch' : L.satzKurz(entwurf, u));
function zeigeWerte() { const f = $('werte'), t = D.trainings.find((y) => y.id === trainingId); if (f && t) f.textContent = werteText(uebung(t.uebungen[pos].uebung)); }
const PFEIL = { hoch: '<path d="M12 20V5M5 12l7-7 7 7"/>', runter: '<path d="M12 4v15M5 12l7 7 7-7"/>', halten: '<path d="M5 9h14M5 15h14"/>', ersetzen: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>' };
function tippKarte(v, e) {
  const wert = v.gewicht != null, drin = wert && entwurf.gewicht === v.gewicht;
  return h('div', { class: `tipp ${v.art}` }, svg(`<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true">${PFEIL[v.art]}</svg>`),
    h('div', {}, h('small', {}, 'Vorschlag'), h('strong', {}, wert ? `${L.kg(v.gewicht)} kg statt ${L.kg(v.basis)} kg` : v.text), v.grund && h('p', { class: 'klein' }, v.grund)),
    wert && knopf(drin ? 'Übernommen' : 'Übernehmen', async () => { entwurf.gewicht = v.gewicht; entwurf.wdh = e.wdh_von; await zeige(false); }, drin ? '' : 'ton', { disabled: drin }));
}
/** Während der Pause: Uhr, Rekord und die eine Frage, von der die nächste Steigerung abhängt. */
function pausenBlock(t, e, u, bisher) {
  let s = bisher[bisher.length - 1]; const j = R.partner(t.uebungen, pos);
  if (j >= 0) { const p = saetzeVon(t, t.uebungen[j]).at(-1); if (p && (!s || p.erstellt_am > s.erstellt_am)) { s = p; e = t.uebungen[j]; u = uebung(e.uebung); } } // im Supersatz gehört die Frage zum zuletzt gespeicherten Satz
  let rir = s?.rir ?? null;
  const r = s && A.rekord(s, u, lebt(D.saetze).filter((x) => x.uebung === s.uebung && x.id !== s.id && (x.training !== t.id || x.satz_nr < s.satz_nr) && D.trainings.some((y) => y.id === x.training && !y.geloescht)));
  return h('div', { class: 'pause' }, P.uhr(h), r && h('div', { class: 'rekord' }, konfetti(), h('strong', {}, 'Neuer Rekord'), h('span', {}, r.text)),
    s && h('div', { class: 'reserve' }, h('label', {}, `${j >= 0 ? `${u.name}, ` : ''}Satz ${s.satz_nr}: ${reserveFrage(u)}`), chips(stufen(u), () => (rir == null ? null : stufen(u)[Math.min(4, rir)]), (w) => { rir = w == null ? null : stufen(u).indexOf(w); tu(async () => { await db.speichere('saetze', { ...s, rir }); await zeige(); })(); }, 'Reserve'),
      knopf(s.schmerz != null || s.notiz ? `${s.schmerz != null ? `Schmerz ${s.schmerz}/10` : 'Notiz'} ändern` : 'Schmerz oder Notiz nachtragen', () => satzAendern(t, e, u, s, true), 'nachtrag')));
}
/** Plus-Minus-Feld für x[feld]. nach() läuft nach jeder Änderung. */
function steller(name, x, feld, schritt, { id = `f-${feld}`, ganz = false, min = 0, klein = false, nach = () => {} } = {}) {
  const ein = h('input', { id, inputmode: ganz ? 'numeric' : 'decimal', autocomplete: 'off', value: x[feld] == null ? '' : L.kg(x[feld]), onfocus: (ev) => ev.target.select(), oninput: (ev) => { x[feld] = L.zahl(ev.target.value); nach(); } });
  const um = (d) => () => { x[feld] = Math.max(min, Math.round(((x[feld] ?? 0) + d) * 100) / 100); ein.value = L.kg(x[feld]); nach(); };
  return [h('label', { for: id }, name), h('div', { class: klein ? 'stell klein' : 'stell' }, h('button', { type: 'button', 'aria-label': `${name} verringern`, onclick: um(-schritt) }, '−'), ein, h('button', { type: 'button', 'aria-label': `${name} erhöhen`, onclick: um(schritt) }, '+'))];
}
async function speichereSatz(t, e, u) {
  Z.halt(); // läuft die Stoppuhr noch, gilt die angezeigte Zeit
  const x = entwurf;
  pruefeSatz(x, u);
  pruefeSchmerz(x);
  await db.speichere('saetze', { training: t.id, datum: t.beginn.slice(0, 10), uebung: e.uebung, uebung_name: u.name, satz_nr: x.satz_nr, gewicht: x.gewicht, wdh: x.wdh, rir: x.rir, schmerz: x.schmerz, schmerzregion: x.schmerz > 0 ? x.schmerzregion : '', notiz: x.notiz.trim() });
  if (e.uebersprungen || x.satz_nr > e.saetze) await setzeEintrag(t, { uebersprungen: false, saetze: Math.max(e.saetze, x.satz_nr) }, false);
  entwurf = null; HINWEIS.replaceChildren(); await lade();
  const akt = D.trainings.find((y) => y.id === t.id), zug = R.naechsterZug(akt.uebungen, pos, anzahlen(akt)), j = R.partner(akt.uebungen, pos);
  if (zug.pause) P.starte(Math.max(e.pause_sek || 90, j >= 0 ? akt.uebungen[j].pause_sek || 90 : 0)); else P.stopp();
  pos = zug.pos; await zeige(); scrollTo(0, 0);
}
async function loescheSatz(t, e, s) {
  await db.speichere('saetze', { ...s, geloescht: true });
  let n = 1; for (const r of saetzeVon(t, e)) if (r.id !== s.id) { if (r.satz_nr !== n) await db.speichere('saetze', { ...r, satz_nr: n }); n++; }
  entwurf = null; await zeige();
}
async function setzeEintrag(t, neu, malen = true) {
  const akt = D.trainings.find((y) => y.id === t.id);
  await db.speichere('trainings', { ...akt, uebungen: akt.uebungen.map((y, i) => (i === pos ? { ...y, ...neu } : y)) });
  entwurf = null; if (malen) await zeige(); else await lade();
}
async function fuegeHinzu(t, u) {
  const akt = D.trainings.find((y) => y.id === t.id), l = [...akt.uebungen];
  l.splice(pos + 1, 0, neuerEintrag(u));
  await db.speichere('trainings', { ...akt, uebungen: l }); await lade(); await gehe(pos + 1);
}
function ersetzen(t) {
  const e = t.uebungen[pos], u = uebung(e.uebung), drin = new Set(t.uebungen.map((y) => y.uebung));
  const nah = lebt(D.uebungen).filter((x) => x.status !== 'gesperrt' && !drin.has(x.id) && ((u.alternativen || []).includes(x.id) || x.muskelgruppe === u.muskelgruppe));
  const nimm = async (x) => {
    const neu = { ...e, ...L.bereichNachTausch(u, x), uebung: x.id, startgewicht: null, vorgabe: null, uebersprungen: false, aufgewaermt: [] }, schon = saetzeVon(t, e).length;
    if (!schon) return setzeEintrag(t, neu);
    const l = [...t.uebungen]; l[pos] = { ...e, saetze: schon, superset: null }; l.splice(pos + 1, 0, neu); // geschaffte Sätze bleiben stehen
    await db.speichere('trainings', { ...t, uebungen: l }); await lade(); await gehe(pos + 1);
  };
  dialog(h('h1', {}, 'Übung ersetzen'), h('p', { class: 'leise' }, 'Gilt nur für heute. Beginne leicht.'),
    nah.length > 0 ? h('div', { class: 'wahl' }, nah.map((x) => knopf(x.name, async () => { zu(); await nimm(x); }))) : h('p', {}, 'Für diese Übung ist keine direkte Alternative hinterlegt.'),
    h('div', { class: 'zeile' }, knopf('Zurück', zu), knopf('Alle Übungen', () => uebungWaehlen('Übung ersetzen', nimm, drin))));
}
function beenden(t) {
  const n = lebt(D.saetze).filter((s) => s.training === t.id).length;
  dialog(h('h1', {}, 'Training beenden'), h('p', {}, `${n} Sätze sind gespeichert.`), h('div', { class: 'wahl' },
    knopf('Später fortsetzen', async () => { zu(); trainingId = null; bereich = 'heute'; await zeige(); }),
    n > 0 && knopf(t.plan ? 'Als erledigt abschließen, weiter mit der nächsten Einheit' : 'Training abschließen', async () => { zu(); await abschliessen(t, 'abgeschlossen'); }),
    (t.plan || !n) && knopf(n > 0 ? 'Abbrechen, diese Einheit kommt noch einmal' : 'Verwerfen', async () => { zu(); await abschliessen(t, 'abgebrochen'); }),
    knopf('Zurück zum Training', zu)));
}
async function abschliessen(t, status) {
  const akt = D.trainings.find((y) => y.id === t.id);
  const leer = !lebt(D.saetze).some((s) => s.training === t.id);
  if (leer && status === 'abgeschlossen') throw new Error('Es ist noch kein Satz gespeichert.');
  await db.speichere('trainings', { ...akt, status, ende: new Date().toISOString(), geloescht: leer });
  trainingId = null; P.stopp(); bereich = 'heute'; await zeige(); scrollTo(0, 0);
  if (status === 'abgeschlossen') { await leereListen('training'); await zeige(); }
  if (status === 'abgeschlossen') rueckblick(D.trainings.find((y) => y.id === t.id));
  await backup.sichere().catch(() => {}); if (!trainingId) await zeige();
}

// ---------- Beschwerden ----------
function beschwerden() {
  const x = { region: '', staerke: null, art: 'Schmerz', warn: false };
  const aus = h('input', { id: 'ausloeser', placeholder: 'z. B. Padel, langes Sitzen' }), not = h('input', { id: 'bnotiz' });
  const liste = lebt(D.beschwerden).sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt)).slice(0, 30);
  return [knopf('Zurück zu Heute', async () => { bereich = 'heute'; await zeige(); scrollTo(0, 0); }, 'schlicht zurueck'), h('h1', {}, 'Beschwerden'), h('p', { class: 'leise' }, 'Die App stellt keine Diagnose. Sie merkt sich, was wann aufgetreten ist.'),
    spuernaseKarte(), h('h2', {}, 'Neu eintragen'),
    h('label', {}, 'Art'), chips(['Schmerz', 'Muskelkater'], () => x.art, (w) => { if (w) x.art = w; }, 'Art'),
    h('label', {}, 'Wo?'), regionWahl('', (w) => { x.region = w; }),
    h('label', {}, 'Wie stark? (1 bis 10)'), chips([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], () => x.staerke, (w) => { x.staerke = w; }, 'Stärke'),
    h('label', { for: 'ausloeser' }, 'Möglicher Auslöser (freiwillig)'), aus, h('label', { for: 'bnotiz' }, 'Notiz (freiwillig)'), not,
    h('label', { class: 'haken' }, h('input', { type: 'checkbox', onchange: (ev) => { x.warn = ev.target.checked; if (x.warn) notfall(); } }), h('span', {}, `Ich habe eines dieser Warnzeichen: ${WARNZEICHEN}.`)),
    h('p', {}),
    knopf('Eintragen', async () => {
      if (!x.region) throw new Error('Wähle eine Körperregion.'); if (!x.staerke) throw new Error('Wähle die Stärke.');
      await db.speichere('beschwerden', { zeitpunkt: new Date().toISOString(), region: x.region, staerke: x.staerke, art: x.art, ausloeser: aus.value.trim(), notiz: not.value.trim(), warnzeichen: x.warn });
      await zeige(); scrollTo(0, 0); melde('Eingetragen.');
    }, 'haupt'),
    liste.length > 0 && [h('h2', {}, 'Bisher'), h('ul', { class: 'liste' }, liste.map((b) => h('li', {}, h('div', { class: 'reihe' }, h('span', {}, `${b.region}, ${b.art}`), h('strong', { class: 'wert' }, `${b.staerke}/10`)), h('div', { class: 'reihe leise klein' }, h('span', {}, [datum(b.zeitpunkt), b.ausloeser, b.notiz].filter(Boolean).join(', ')), knopf('Löschen', () => frage('Eintrag löschen?', `${b.region}, ${datum(b.zeitpunkt)}`, 'Löschen', async () => { await db.speichere('beschwerden', { ...b, geloescht: true }); await zeige(); }), 'schlicht')))))]];
}
function notfall() { dialog(h('h1', {}, 'Lass das sofort ärztlich abklären'), h('p', {}, 'Trainiere heute nicht. Diese Zeichen können ein Notfall sein. Geh jetzt in eine Notaufnahme oder ruf die 112 an.'), h('div', { class: 'zeile' }, knopf('Verstanden', zu))); }

// ---------- Mehr ----------
function dateiKnopf(text, klasse) {
  const ein = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: tu(async () => {
    const f = ein.files[0]; if (!f) return; let d;
    try { d = JSON.parse(await f.text()); } catch { throw new Error('Die Datei ist nicht lesbar.'); }
    navigator.storage?.persist?.();
    const n = await db.uebernehme(d, true); await zeige(); melde(n ? `${n} Einträge übernommen.` : 'Alles war schon vorhanden.'); }) });
  return h('div', {}, ein, knopf(text, () => ein.click(), klasse));
}
function mehr() {
  const url = h('input', { id: 'burl', type: 'url', autocomplete: 'off', placeholder: 'https://script.google.com/…/exec', value: D.backup?.url || '' });
  const key = h('input', { id: 'bkey', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: '' , placeholder: D.backup ? 'Gespeichert' : '' });
  const formular = [h('label', { for: 'burl' }, 'Adresse der Web-App'), url, h('label', { for: 'bkey' }, 'Schlüssel'), key, h('p', {}), knopf(D.backup ? 'Neu verbinden' : 'Verbinden und sichern', async () => {
    melde('Verbinde …', null, 0); await backup.verbinde(url.value, key.value || D.backup?.schluessel || ''); await backup.sichere(); await zeige(); melde('Backup verbunden.'); }, D.backup ? '' : 'haupt')];
  return [h('h1', {}, 'Mehr'), h('h2', {}, 'Backup ins Google Sheet'), backupStatus(),
    D.backup ? [h('div', { class: 'zeile' }, knopf('Jetzt sichern', async () => { melde('Sichere …', null, 0); await backup.sichere().finally(() => zeige()); melde('Backup ist aktuell.'); }),
      knopf('Wiederherstellen', () => frage('Aus dem Backup laden?', 'Fehlende und neuere Einträge kommen auf dieses Handy. Neuere Einträge auf dem Handy bleiben erhalten.', 'Laden', async () => { const n = await backup.stelleWiederHer(); await zeige(); melde(n ? `${n} Einträge geladen.` : 'Alles war schon vorhanden.'); }))), h('details', {}, h('summary', {}, 'Verbindung ändern'), formular)] : formular,
    h('h2', {}, 'Im Training'), [['ton', 'Ton am Ende der Pause'], ['vibration', 'Vibration am Ende der Pause'], ['wach', 'Bildschirm anlassen'], ['aufwaermen', 'Aufwärmsätze vorschlagen']].map(([k, n]) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: P.einstellung()[k] !== false, onchange: tu(async (ev) => { await db.setzeMeta('geraet', { ...P.einstellung(), [k]: ev.target.checked }); P.einstellen(await db.meta('geraet')); }) }), h('span', {}, n))),
    h('p', { class: 'leise klein' }, 'Der Ton folgt der Medienlautstärke. Bei ausgeschaltetem Bildschirm kann er ausbleiben.'), knopf('Ton und Vibration ausprobieren', P.probe),
    h('h2', {}, 'Datei'), h('p', { class: 'leise' }, 'Zweites Backup zum Selbstablegen. Die Datei enthält persönliche Daten.'),
    h('div', { class: 'zeile' }, knopf('Exportieren', async () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(await db.exportiere())], { type: 'application/json' })), download: `trainingscoach-backup-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }), dateiKnopf('Datei laden')),
    h('p', { class: 'leise klein' }, 'Version 1.9.0')];
}
function backupStatus() { return D.backup ? h('p', {}, D.backup_ok ? `Zuletzt gesichert: ${new Date(D.backup_ok).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}. ${D.offen ? `${D.offen} Einträge warten.` : 'Alles gesichert.'}` : 'Noch nicht gesichert.', D.backup_fehler && ` Letzter Fehler: ${D.backup_fehler}`) : h('p', { class: 'leise' }, 'Folge der Anleitung und trage hier Adresse und Schlüssel ein.'); }

// ---------- Start ----------
let sicherUhr;
const baldSichern = (ms = 5000) => { clearTimeout(sicherUhr); sicherUhr = setTimeout(() => { if (navigator.onLine) backup.sichere().catch(() => {}); }, ms); };
db.onAenderung(() => baldSichern());
addEventListener('online', () => baldSichern(1000));
document.addEventListener('visibilitychange', () => { if (!document.hidden) baldSichern(1000); });

if ('serviceWorker' in navigator) {
  const hatte = !!navigator.serviceWorker.controller; let neu = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte && !neu) { neu = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then((r) => {
    const biete = () => r.waiting && navigator.serviceWorker.controller && melde('Neue Version verfügbar.', knopf('Laden', () => r.waiting.postMessage('aktualisieren')), 0);
    const achte = () => r.installing?.addEventListener('statechange', biete);
    biete(); achte(); r.addEventListener('updatefound', achte);
  }).catch((e) => console.error(e));
}
zeige().then(() => baldSichern(1500)).catch((e) => { console.error(e); $('inhalt').textContent = 'Der Speicher konnte nicht geöffnet werden. Nutze die App nicht im Inkognito-Modus. ' + e.message; });
