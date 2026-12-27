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

export { h, D, knopf, melde, dialog, zu, chips, lebt, lade, zeige, oeffne, notfall, datum, satzText, frage, steller, heute };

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
function dialog(...inhalt) { const d = $('dialog'); d.replaceChildren(...inhalt.flat(3).filter(Boolean)); if (!d.open) d.showModal(); d.scrollTop = 0; }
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
const WARNZEICHEN = 'Taubheit im Schritt oder an der Innenseite der Oberschenkel, neue Probleme mit Blase oder Darm, neue Schwäche oder Lähmung im Bein';

// ---------- Ablauf ----------
async function lade() {
  for (const t of L.TABELLEN) D[t] = await db.alle(t);
  for (const k of ['backup', 'backup_ok', 'backup_fehler', 'coach', 'geraet', 'wochenfeedback']) D[k] = await db.meta(k);
  D.offen = (await db.offene()).length; P.einstellen(D.geraet);
}
async function zeige(neuLaden = true) {
  if (neuLaden) await lade();
  const t = trainingId && D.trainings.find((x) => x.id === trainingId && x.status === 'laeuft');
  if (!t) trainingId = null;
  $('inhalt').replaceChildren(...[t ? training(t) : { heute, plan: planSeite, fortschritt, coach, beschwerden, mehr }[bereich]()].flat(9).filter(Boolean));
  $('leiste').style.display = t ? 'none' : '';
  $('leiste').replaceChildren(...[['heute', 'Heute'], ['plan', 'Plan'], ['fortschritt', 'Fortschritt'], ['coach', 'Coach'], ['mehr', 'Mehr']].map(([k, n]) => h('button', { type: 'button', 'aria-current': (bereich === 'beschwerden' ? 'heute' : bereich) === k && 'page', onclick: tu(async () => { bereich = k; await zeige(); scrollTo(0, 0); }) }, symbol(k), n)));
  P.wach(!!t); P.male();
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
  const zuletzt = [...lebt(D.trainings).filter((t) => t.status !== 'laeuft').map((t) => [new Date(t.beginn), () => verlauf(t)]), ...lebt(D.aktivitaeten).map((a) => [new Date(a.datum + 'T12:00'), () => aktivZeile(a)])].sort((a, b) => b[0] - a[0]).slice(0, 8);
  return [
    h('section', { class: 'held', 'data-pos': p.position }, scheibe(),
      h('p', { class: 'ueber' }, laeuft ? 'Läuft gerade' : 'Als Nächstes'), h('h1', {}, p.name),
      h('div', { class: 'zahlen' }, kennzahl(liste.length, liste.length === 1 ? 'Übung' : 'Übungen'), kennzahl(liste.reduce((n, e) => n + e.saetze, 0), 'Sätze')),
      h('p', { class: 'klein' }, letztes ? `Zuletzt ${letztes.plan_name}, ${vor(letztes.beginn)}` : 'Dein erstes Training in der App'),
      knopf(laeuft ? 'Training fortsetzen' : 'Training starten', () => (laeuft ? oeffne(laeuft) : starte(p)), 'haupt'),
      !laeuft && knopf('Andere Einheit wählen', () => dialog(h('h1', {}, 'Welche Einheit?'), h('p', { class: 'leise' }, 'Danach geht es von dort aus der Reihe nach weiter.'), h('div', { class: 'wahl' }, plaeneSortiert().map((x) => knopf(x.name, async () => { zu(); await starte(x); }))), h('div', { class: 'zeile' }, knopf('Zurück', zu))), 'schlicht')),
    ruhe && h('div', { class: 'meldung' }, h('p', {}, ruhe)),
    stark.length > 0 && h('div', { class: 'meldung stopp' }, h('p', {}, h('strong', {}, 'Zuletzt stärkere Beschwerden: '), stark.map((b) => `${b.region} ${b.staerke}/10 (${vor(b.zeitpunkt)})`).join(', ')), h('p', {}, 'Trainiere leichter, ersetze betroffene Übungen oder nimm dir noch einen Tag Pause.')),
    wochenKarte(),
    !laeuft && D.backup && wocheFaellig(D, D.wochenfeedback) && h('section', { class: 'wkarte' }, symbol('coach'),
      h('div', {}, h('h2', {}, 'Dein Wochen-Feedback ist bereit'), h('p', { class: 'leise klein' }, `Rückblick auf ${wochenDaten(D).zeitraum} mit Vorschlägen für die nächste Woche. Deine Trainingsdaten gehen dafür wie beim Coach an Google Gemini.`)),
      knopf('Feedback holen', async () => { bereich = 'coach'; await zeige(); scrollTo(0, 0); await wochenFeedback(); }, 'ton')),
    muskelKarteHeute(),
    h('div', { class: 'zeile schnell' }, h('button', { type: 'button', onclick: tu(async () => { bereich = 'beschwerden'; await zeige(); scrollTo(0, 0); }) }, symbol('beschwerden'), 'Beschwerden'), h('button', { type: 'button', onclick: tu(gewichtEintragen) }, symbol('waage'), 'Körpergewicht')),
    aktivReihe(),
    zuletzt.length > 0 && [h('h2', {}, 'Zuletzt'), zuletzt.map((z) => z[1]())],
    backupZeile(),
  ];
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
  return h('details', { class: 'streifen', 'data-pos': plan(t.plan)?.position || 4 }, h('summary', {}, `${datum(t.beginn)}: ${t.plan_name}, ${s.length} ${s.length === 1 ? 'Satz' : 'Sätze'}${t.status === 'abgebrochen' ? ' (abgebrochen)' : ''}`),
    h('ul', { class: 'liste' }, ids.map((id) => { const u = uebung(id); return h('li', {}, u.name, h('div', { class: 'leise wert' }, satzText(s.filter((x) => x.uebung === id).sort((a, b) => a.satz_nr - b.satz_nr), u))); })),
    t.status === 'abgeschlossen' && s.length > 0 && knopf('Rückblick ansehen', () => rueckblick(t), 'schlicht'));
}
function satzText(s, u) {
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
  const t = await db.speichere('trainings', { plan: p.id, plan_name: p.name, beginn: new Date().toISOString(), ende: null, status: 'laeuft', notiz: '',
    uebungen: eintraege(p.id).map((e) => ({ uebung: e.uebung, saetze: e.saetze, wdh_von: e.wdh_von, wdh_bis: e.wdh_bis, pause_sek: e.pause_sek, startgewicht: e.startgewicht ?? null, vorgabe: e.vorgabe ?? null, uebersprungen: false })) });
  await lade(); await oeffne(t);
}
const saetzeVon = (t, e) => lebt(D.saetze).filter((s) => s.training === t.id && s.uebung === e.uebung).sort((a, b) => a.satz_nr - b.satz_nr);
const istFertig = (t, e) => e.uebersprungen || saetzeVon(t, e).length >= e.saetze;
async function oeffne(t) {
  trainingId = t.id; pos = Math.max(0, t.uebungen.findIndex((e) => !istFertig(t, e))); entwurf = null;
  const s = lebt(D.saetze).filter((x) => x.training === t.id).sort((a, b) => b.erstellt_am.localeCompare(a.erstellt_am))[0], sek = s && (t.uebungen.find((e) => e.uebung === s.uebung)?.pause_sek || 90);
  if (s) P.starte(sek, +new Date(s.erstellt_am) + sek * 1000); else P.stopp(); // laufende Pause nach einem Neustart fortsetzen
  await zeige(); scrollTo(0, 0);
}
async function gehe(i) { pos = i; entwurf = null; await zeige(); scrollTo(0, 0); }

function training(t) {
  const e = t.uebungen[pos], u = uebung(e.uebung), bisher = saetzeVon(t, e);
  const alt = L.letzteSaetze(e.uebung, D.trainings, D.saetze, t.id);
  const schluessel = `${e.uebung}/${bisher.length}`;
  if (entwurf?.schluessel !== schluessel) entwurf = { schluessel, ...L.vorbelegung(e, u, bisher, alt.saetze, alt.datum), rir: null, schmerz: null, schmerzregion: '', notiz: '' };
  const x = entwurf, koerper = u.gewichtsart === 'koerpergewicht';
  const altSchmerz = alt.saetze.filter((s) => s.schmerz > 0).sort((a, b) => b.schmerz - a.schmerz)[0];
  const jetztSchmerz = L.schmerzHinweis(Math.max(0, ...bisher.map((s) => s.schmerz || 0)));
  const fertig = istFertig(t, e), alleFertig = t.uebungen.every((y) => istFertig(t, y));
  const letzte = pos === t.uebungen.length - 1;
  const vorgabe = L.gueltigeVorgabe(e, alt.datum), heutige = lebt(D.saetze).filter((s) => s.training === t.id);
  const tipp = !bisher.length && !e.uebersprungen && A.vorschlag({ eintrag: e, uebung: u, verlauf: A.historie(e.uebung, D.trainings, D.saetze, t.id), vorgabe, beschwerden: D.beschwerden, schmerzHeute: heutige.some((s) => s.schmerz > 0) });
  const weiter = letzte ? null : knopf('Nächste Übung', () => gehe(pos + 1), fertig && !alleFertig && 'haupt');
  const speichern = knopf(`Satz ${x.satz_nr} speichern`, () => speichereSatz(t, e, u), 'haupt'); speichern.append(h('small', { id: 'werte' }, werteText(u)));
  const satzForm = h('div', { class: 'satzform' },
    h('h2', {}, `Satz ${x.satz_nr} von ${Math.max(e.saetze, x.satz_nr)}`),
    steller(gewichtName(u), x, 'gewicht', u.schritt || 2.5, { nach: zeigeWerte }),
    steller(wdhName(u), x, 'wdh', 1, { ganz: true, nach: zeigeWerte }),
    h('details', { open: x.schmerz != null || !!x.notiz }, h('summary', {}, 'Schmerz oder Notiz'),
      h('label', {}, 'Schmerz (0 bis 10)'), chips([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], () => x.schmerz, (w) => { x.schmerz = w; }, 'Schmerz'),
      h('label', {}, 'Wo?'), regionWahl(x.schmerzregion, (w) => { x.schmerzregion = w; }),
      h('label', { for: 'notiz' }, 'Notiz'), h('input', { id: 'notiz', value: x.notiz, oninput: (ev) => { x.notiz = ev.target.value; } })),
    h('div', { class: 'fuss' }, speichern));
  return h('div', { class: 'einheit', 'data-pos': plan(t.plan)?.position || 4 },
    h('header', { class: 'held kurz' }, scheibe(),
      h('div', { class: 'reihe' }, h('span', {}, `${t.plan_name}, Übung ${pos + 1} von ${t.uebungen.length}${dauerText(t)}`), knopf('Beenden', () => beenden(t), 'schlicht')),
      h('div', { class: 'punkte' }, t.uebungen.map((y, i) => h('button', { type: 'button', class: istFertig(t, y) && 'fertig', 'aria-current': i === pos && 'step', 'aria-label': `${i + 1}: ${uebung(y.uebung).name}`, onclick: tu(() => gehe(i)) }, h('span')))),
      h('h1', {}, u.name), h('p', {}, `Ziel: ${e.wdh_von} bis ${e.wdh_bis} Wiederholungen, ${L.pauseText(e.pause_sek || 90)} Pause`)),
    pausenBlock(t, u, bisher),
    !e.uebersprungen && satzSpur(t, e, u, bisher),
    !bisher.length && u.hinweis && h('p', { class: 'klein hinweis' }, u.hinweis),
    h('p', { class: 'zuletzt' }, h('small', {}, alt.datum ? `Zuletzt, ${datum(alt.datum)}` : 'Noch keine Werte in der App'), alt.datum ? satzText(alt.saetze, u) : e.startgewicht != null ? `Start mit ${L.kg(e.startgewicht)} kg` : koerper ? 'Körpergewicht' : 'Leicht beginnen und herantasten'),
    vorgabe != null && h('p', {}, h('strong', {}, `Vorgabe für heute: ${L.kg(vorgabe)} kg`)),
    tipp && tippKarte(tipp, e),
    altSchmerz && h('div', { class: 'meldung' }, h('p', {}, `Letztes Mal Schmerz ${altSchmerz.schmerz}/10${altSchmerz.schmerzregion ? ` (${altSchmerz.schmerzregion})` : ''}. Heute nicht steigern.`)),
    jetztSchmerz && h('div', { class: `meldung ${jetztSchmerz.stufe}` }, h('p', {}, jetztSchmerz.text)),
    jetztSchmerz?.stufe === 'stopp' && !fertig ? [knopf('Alternative wählen', () => ersetzen(t), 'haupt'), h('details', {}, h('summary', {}, 'Trotzdem einen Satz eintragen'), satzForm)]
      : e.uebersprungen ? h('div', { class: 'meldung' }, h('p', {}, 'Übersprungen'), knopf('Doch machen', () => setzeEintrag(t, { uebersprungen: false })))
      : fertig ? h('p', { class: 'geschafft' }, e.saetze === 1 ? 'Der Satz ist gespeichert.' : `Alle ${e.saetze} Sätze sind gespeichert.`, ' Mit dem Plus oben hängst du noch einen an.') : satzForm,
    alleFertig && t.plan && h('p', { class: 'leise' }, 'Alle geplanten Übungen sind erledigt.'),
    alleFertig ? h('div', { class: 'fuss' }, knopf('Training abschließen', () => abschliessen(t, 'abgeschlossen'), 'haupt')) : fertig && weiter && h('div', { class: 'fuss' }, weiter),
    h('div', { class: 'zeile' }, pos > 0 && knopf('Zurück', () => gehe(pos - 1)), alleFertig || !fertig ? weiter : null),
    h('div', { class: 'zeile' }, bisher.length === 0 && knopf('Übung ersetzen', () => ersetzen(t), 'schlicht'), knopf('Übung hinzufügen', () => uebungWaehlen('Übung hinzufügen', (x2) => fuegeHinzu(t, x2), new Set(t.uebungen.map((y) => y.uebung))), 'schlicht'), !fertig && knopf('Überspringen', async () => { await setzeEintrag(t, { uebersprungen: true }, false); await (letzte ? zeige() : gehe(pos + 1)); }, 'schlicht')));
}
const dauerText = (t) => { const m = Math.floor((Date.now() - new Date(t.beginn)) / 6e4); return m >= 1 && m < 300 ? `, ${m} min` : ''; };
const gewichtName = (u) => (u.gewichtsart === 'koerpergewicht' ? 'Zusatzgewicht (kg)' : u.gewichtsart === 'je_hantel' ? 'Gewicht je Hantel (kg)' : 'Gewicht (kg)');
const wdhName = (u) => (u.einseitig ? 'Wiederholungen je Seite' : 'Wiederholungen');

/** Alle Sätze der Übung auf einen Blick: erledigte antippen zum Ändern, mit Minus und Plus die Zahl für heute anpassen. */
function satzSpur(t, e, u, bisher) {
  const offen = Math.max(0, e.saetze - bisher.length), koerper = u.gewichtsart === 'koerpergewicht';
  const kurz = (s) => `${koerper ? (s.gewicht ? `+${L.kg(s.gewicht)}` : 'Körper') : L.kg(s.gewicht)} × ${s.wdh}`;
  const dazu = (s) => [s.rir != null && `${s.rir >= 4 ? '4+' : s.rir} übrig`, s.schmerz > 0 && `Schmerz ${s.schmerz}`].filter(Boolean).join(', ');
  return h('section', { class: 'spur-saetze' },
    h('div', { class: 'reihe' }, h('h2', {}, `${bisher.length} von ${e.saetze} ${e.saetze === 1 ? 'Satz' : 'Sätzen'}`),
      h('div', { class: 'satzzahl', role: 'group', 'aria-label': 'Anzahl der Sätze heute' },
        knopf('−', () => aendereSaetze(t, e, bisher.length, -1), 'rund', { 'aria-label': 'Einen Satz weniger', disabled: e.saetze <= Math.max(1, bisher.length) }),
        h('span', {}, 'Sätze'),
        knopf('+', () => aendereSaetze(t, e, bisher.length, 1), 'rund', { 'aria-label': 'Einen Satz mehr', disabled: e.saetze >= 10 }))),
    h('ol', { class: 'saetze' },
      bisher.map((s) => h('li', {}, h('button', { type: 'button', class: 'satz fertig', 'aria-label': `Satz ${s.satz_nr}, ${L.gewichtText(s, u)} × ${s.wdh}. Ändern oder löschen`, onclick: () => satzAendern(t, e, u, s) }, h('b', {}, String(s.satz_nr)), h('span', { class: 'wert' }, kurz(s)), dazu(s) && h('small', {}, dazu(s))))),
      Array.from({ length: offen }, (_, i) => h('li', {}, h('div', { class: `satz ${i ? 'offen' : 'jetzt'}` }, h('b', {}, String(bisher.length + i + 1)), h('span', {}, i ? 'Offen' : 'Jetzt'))))));
}
async function aendereSaetze(t, e, erledigt, d) {
  const n = L.satzzahl(e.saetze + d, erledigt); if (n === e.saetze) return;
  const akt = D.trainings.find((y) => y.id === t.id);
  await db.speichere('trainings', { ...akt, uebungen: akt.uebungen.map((y, i) => (i === pos ? { ...y, saetze: n, uebersprungen: false } : y)) });
  await zeige(); // die schon eingestellten Werte für den nächsten Satz bleiben stehen
  melde(`Heute ${n} ${n === 1 ? 'Satz' : 'Sätze'}.${t.plan ? ' Dein Plan bleibt, wie er ist.' : ''}`, null, 2500);
}
function pruefeSatz(x) {
  if (x.gewicht == null || x.gewicht > 500) throw new Error('Trage ein Gewicht zwischen 0 und 500 kg ein.');
  if (!Number.isInteger(x.wdh) || x.wdh < 1 || x.wdh > 200) throw new Error('Trage ganze Wiederholungen ein, mindestens 1.');
}
function satzAendern(t, e, u, s) {
  const x = { gewicht: s.gewicht, wdh: s.wdh };
  dialog(h('div', { 'data-pos': plan(t.plan)?.position || 4 }, h('p', { class: 'leise klein' }, u.name), h('h1', {}, `Satz ${s.satz_nr} ändern`),
    steller(gewichtName(u), x, 'gewicht', u.schritt || 2.5, { id: 'b-gewicht' }), steller(wdhName(u), x, 'wdh', 1, { id: 'b-wdh', ganz: true }),
    knopf('Diesen Satz löschen', () => frage('Satz löschen?', `Satz ${s.satz_nr} wird entfernt.`, 'Löschen', () => loescheSatz(t, e, s)), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      pruefeSatz(x); await db.speichere('saetze', { ...s, gewicht: x.gewicht, wdh: x.wdh });
      zu(); entwurf = null; await zeige();
    }, 'ton'))));
}
// Steht auf dem Speicherknopf, damit nie ungesehene Werte gespeichert werden.
const werteText = (u) => (entwurf.gewicht == null || entwurf.wdh == null ? 'Werte fehlen noch' : `${L.gewichtText(entwurf, u)} × ${entwurf.wdh}`);
function zeigeWerte() { const f = $('werte'), t = D.trainings.find((y) => y.id === trainingId); if (f && t) f.textContent = werteText(uebung(t.uebungen[pos].uebung)); }
const PFEIL = { hoch: '<path d="M12 20V5M5 12l7-7 7 7"/>', runter: '<path d="M12 4v15M5 12l7 7 7-7"/>', halten: '<path d="M5 9h14M5 15h14"/>', ersetzen: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>' };
function tippKarte(v, e) {
  const wert = v.gewicht != null, drin = wert && entwurf.gewicht === v.gewicht;
  return h('div', { class: `tipp ${v.art}` }, svg(`<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true">${PFEIL[v.art]}</svg>`),
    h('div', {}, h('small', {}, 'Vorschlag'), h('strong', {}, wert ? `${L.kg(v.gewicht)} kg statt ${L.kg(v.basis)} kg` : v.text), v.grund && h('p', { class: 'klein' }, v.grund)),
    wert && knopf(drin ? 'Übernommen' : 'Übernehmen', async () => { entwurf.gewicht = v.gewicht; entwurf.wdh = e.wdh_von; await zeige(false); }, drin ? '' : 'ton', { disabled: drin }));
}
/** Während der Pause: Uhr, Rekord und die eine Frage, von der die nächste Steigerung abhängt. */
function pausenBlock(t, u, bisher) {
  const s = bisher[bisher.length - 1], stufen = ['0', '1', '2', '3', '4+']; let rir = s?.rir ?? null;
  const r = s && A.rekord(s, u, lebt(D.saetze).filter((x) => x.uebung === s.uebung && x.id !== s.id && (x.training !== t.id || x.satz_nr < s.satz_nr) && D.trainings.some((y) => y.id === x.training && !y.geloescht)));
  return h('div', { class: 'pause' }, P.uhr(h), r && h('div', { class: 'rekord' }, konfetti(), h('strong', {}, 'Neuer Rekord'), h('span', {}, r.text)),
    s && h('div', { class: 'reserve' }, h('label', {}, `Satz ${s.satz_nr}: Wie viele wären noch gegangen?`), chips(stufen, () => (rir == null ? null : stufen[Math.min(4, rir)]), (w) => { rir = w == null ? null : stufen.indexOf(w); tu(async () => { await db.speichere('saetze', { ...s, rir }); await zeige(); })(); }, 'Reserve')));
}
/** Plus-Minus-Feld für x[feld]. nach() läuft nach jeder Änderung. */
function steller(name, x, feld, schritt, { id = `f-${feld}`, ganz = false, min = 0, klein = false, nach = () => {} } = {}) {
  const ein = h('input', { id, inputmode: ganz ? 'numeric' : 'decimal', autocomplete: 'off', value: x[feld] == null ? '' : L.kg(x[feld]), onfocus: (ev) => ev.target.select(), oninput: (ev) => { x[feld] = L.zahl(ev.target.value); nach(); } });
  const um = (d) => () => { x[feld] = Math.max(min, Math.round(((x[feld] ?? 0) + d) * 100) / 100); ein.value = L.kg(x[feld]); nach(); };
  return [h('label', { for: id }, name), h('div', { class: klein ? 'stell klein' : 'stell' }, h('button', { type: 'button', 'aria-label': `${name} verringern`, onclick: um(-schritt) }, '−'), ein, h('button', { type: 'button', 'aria-label': `${name} erhöhen`, onclick: um(schritt) }, '+'))];
}
async function speichereSatz(t, e, u) {
  const x = entwurf;
  pruefeSatz(x);
  if (x.schmerz > 0 && !x.schmerzregion) throw new Error('Wähle noch die Stelle, an der es schmerzt.');
  await db.speichere('saetze', { training: t.id, datum: t.beginn.slice(0, 10), uebung: e.uebung, uebung_name: u.name, satz_nr: x.satz_nr, gewicht: x.gewicht, wdh: x.wdh, rir: x.rir, schmerz: x.schmerz, schmerzregion: x.schmerz > 0 ? x.schmerzregion : '', notiz: x.notiz.trim() });
  if (e.uebersprungen || x.satz_nr > e.saetze) await setzeEintrag(t, { uebersprungen: false, saetze: Math.max(e.saetze, x.satz_nr) }, false);
  P.starte(e.pause_sek || 90); entwurf = null; HINWEIS.replaceChildren();
  await zeige(); scrollTo(0, 0);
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
    const neu = { ...e, uebung: x.id, startgewicht: null, vorgabe: null, uebersprungen: false }, schon = saetzeVon(t, e).length;
    if (!schon) return setzeEintrag(t, neu);
    const l = [...t.uebungen]; l[pos] = { ...e, saetze: schon }; l.splice(pos + 1, 0, neu); // geschaffte Sätze bleiben stehen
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
  if (status === 'abgeschlossen') rueckblick(D.trainings.find((y) => y.id === t.id));
  await backup.sichere().catch(() => {}); if (!trainingId) await zeige();
}

// ---------- Beschwerden ----------
function beschwerden() {
  const x = { region: '', staerke: null, art: 'Schmerz', warn: false };
  const aus = h('input', { id: 'ausloeser', placeholder: 'z. B. Padel, langes Sitzen' }), not = h('input', { id: 'bnotiz' });
  const liste = lebt(D.beschwerden).sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt)).slice(0, 30);
  return [knopf('Zurück zu Heute', async () => { bereich = 'heute'; await zeige(); scrollTo(0, 0); }, 'schlicht zurueck'), h('h1', {}, 'Beschwerden'), h('p', { class: 'leise' }, 'Die App stellt keine Diagnose. Sie merkt sich, was wann aufgetreten ist.'),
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
    h('h2', {}, 'Im Training'), [['ton', 'Ton am Ende der Pause'], ['vibration', 'Vibration am Ende der Pause'], ['wach', 'Bildschirm anlassen']].map(([k, n]) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: P.einstellung()[k], onchange: tu(async (ev) => { await db.setzeMeta('geraet', { ...P.einstellung(), [k]: ev.target.checked }); P.einstellen(await db.meta('geraet')); }) }), h('span', {}, n))),
    h('p', { class: 'leise klein' }, 'Der Ton folgt der Medienlautstärke. Bei ausgeschaltetem Bildschirm kann er ausbleiben.'), knopf('Ton und Vibration ausprobieren', P.probe),
    h('h2', {}, 'Datei'), h('p', { class: 'leise' }, 'Zweites Backup zum Selbstablegen. Die Datei enthält persönliche Daten.'),
    h('div', { class: 'zeile' }, knopf('Exportieren', async () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(await db.exportiere())], { type: 'application/json' })), download: `trainingscoach-backup-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }), dateiKnopf('Datei laden')),
    h('p', { class: 'leise klein' }, 'Version 1.5.0')];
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
