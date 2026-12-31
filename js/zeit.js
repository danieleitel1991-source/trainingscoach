// Übungen auf Zeit: Stoppuhr im Training, Umstellen einer Übung und eine kleine Auswahl ohne Geräte.
import * as db from './db.js';
import * as L from './logik.js';
import * as P from './pause.js';
import { h, D, knopf, melde, dialog, zu, lebt, lade, zeige, datum } from './app.js';

export const MESSARTEN = ['Wiederholungen', 'Zeit'];

// ---------- Auswahl ohne Geräte ----------
// Allgemeine Übungen, keine persönlichen Daten. Gespeichert wird eine Übung erst, wenn sie ausgewählt wird.
export const VORRAT = [
  { name: 'Plank', muskelgruppe: 'Bauch', messart: 'zeit', hinweis: 'Unterarmstütz. Bauch und Gesäß fest, nicht ins Hohlkreuz fallen. Auf den Knien ist es leichter.' },
  { name: 'Seitstütz', muskelgruppe: 'Bauch', messart: 'zeit', einseitig: true, hinweis: 'Körper bleibt eine Linie. Mit angewinkelten Knien ist es leichter.' },
  { name: 'Käfer', muskelgruppe: 'Bauch', einseitig: true, hinweis: 'Rückenlage, Arm und gegenüberliegendes Bein langsam senken. Unterer Rücken bleibt am Boden.' },
  { name: 'Arm und Bein diagonal', muskelgruppe: 'Unterer Rücken', einseitig: true, hinweis: 'Vierfüßlerstand, gegenüberliegenden Arm und Bein strecken. Rücken ruhig halten.' },
  { name: 'Schulterbrücke halten', muskelgruppe: 'Gesäß', messart: 'zeit', hinweis: 'Rückenlage, Gesäß anheben und oben bleiben. Nur so hoch, wie der Rücken gerade bleibt.' },
  { name: 'Wandsitz', muskelgruppe: 'Quadrizeps', messart: 'zeit', hinweis: 'Rücken an die Wand. Nur so tief, wie die Knie schmerzfrei bleiben.' },
  { name: 'Ausfallschritt rückwärts', muskelgruppe: 'Quadrizeps', einseitig: true, hinweis: 'Großer Schritt nach hinten. Nur so tief, wie das Knie schmerzfrei bleibt.' },
  { name: 'Enge Liegestütze', muskelgruppe: 'Trizeps', hinweis: 'Hände schulterbreit oder enger, Ellenbogen nah am Körper.' },
  { name: 'Schulter-Liegestütze', muskelgruppe: 'Schulter', hinweis: 'Gesäß weit nach oben, Kopf senkt sich zwischen die Hände. Leichter: Hände auf eine feste Bettkante oder Stufe.' },
  { name: 'W-Heben in Bauchlage', muskelgruppe: 'Hintere Schulter', hinweis: 'Arme als W, nur Arme und Schulterblätter heben. Brustkorb bleibt am Boden, kein Hohlkreuz.' },
  { name: 'Handtuchrudern halten', muskelgruppe: 'Rücken', messart: 'zeit', hinweis: 'Im Sitzen Handtuch um die Füße, Knie gebeugt, Rücken gerade. Ellenbogen nach hinten ziehen und Spannung halten.' },
  { name: 'Wadenheben im Stehen', muskelgruppe: 'Waden', hinweis: 'Langsam hoch und runter. Auf einem Bein ist es schwerer.' },
];
export const ohneGeraete = () => { const da = new Set(lebt(D.uebungen).map((u) => u.name.toLowerCase())); return VORRAT.filter((v) => !da.has(v.name.toLowerCase())); };

// ---------- Stoppuhr ----------
const VORLAUF = 5, HOECHSTENS = 600, UMFANG = 2 * Math.PI * 52;
let lauf = null; // { schluessel, los, bis, offen: Zielzeiten ohne Vibration, setze, zuletzt }
const vergangen = () => (Date.now() - lauf.los) / 1000;

/** schluessel gehört zu genau einem Satz. setze(sekunden) trägt die laufende Zeit ins Feld ein, damit immer das Gesehene gespeichert wird. */
export function stoppuhr(schluessel, e, setze) {
  if (lauf?.schluessel === schluessel) lauf.setze = setze; // Seite wurde neu gezeichnet, die Uhr läuft weiter
  const kreis = h('div', { class: 'zeitring' });
  kreis.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="spur0" cx="60" cy="60" r="52"/><circle class="bogen" cx="60" cy="60" r="52" stroke-dasharray="${UMFANG.toFixed(1)}" stroke-dashoffset="${UMFANG.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>`;
  kreis.append(h('strong', { role: 'timer', 'aria-label': 'Stoppuhr' }, '0'));
  setTimeout(male);
  return h('div', { class: 'stoppuhr', id: 'stoppuhr' }, kreis, h('div', {},
    knopf('Uhr starten', () => { if (lauf) return halt(); beginne(schluessel, e, setze); }, 'ton', { id: 'z-knopf' }),
    h('p', { class: 'leise klein', id: 'z-text', 'aria-live': 'polite' })));
}
function beginne(schluessel, e, setze) {
  const ziele = [...new Set([e.wdh_von, e.wdh_bis])];
  lauf = { schluessel, setze, bis: e.wdh_bis, los: Date.now() + VORLAUF * 1000, offen: [0, ...ziele] };
  P.signal([VORLAUF, ...ziele.map((z) => VORLAUF + z)]); male();
}
/** Hält die Uhr an. Die zuletzt angezeigte Zeit bleibt im Feld stehen. */
export function halt() { if (!lauf) return; takt(); lauf = null; P.stopp(); male(); }
/** Verlässt man den Satz, hält die Uhr an. */
export function nurBei(schluessel) { if (lauf && lauf.schluessel !== schluessel) { lauf = null; P.stopp(); } }
function takt() {
  if (!lauf) return; const s = Math.floor(vergangen()); if (s < 0) return;
  while (lauf.offen.length && s >= lauf.offen[0]) if (s - lauf.offen.shift() < 2) P.ruettle();
  if (s >= 1 && s !== lauf.zuletzt) { lauf.zuletzt = s; lauf.setze(Math.min(s, HOECHSTENS)); }
}
function male() {
  const f = document.getElementById('stoppuhr'); if (!f) return;
  const s = lauf ? vergangen() : null, vor = lauf && s < 0, k = document.getElementById('z-knopf'), text = document.getElementById('z-text');
  const setze = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  f.classList.toggle('laeuft', !!lauf && !vor); f.classList.toggle('vor', !!vor);
  if (lauf) setze(f.querySelector('strong'), String(vor ? Math.ceil(-s) : Math.floor(s)));
  setze(k, !lauf ? 'Uhr starten' : vor ? 'Abbrechen' : 'Stopp');
  setze(text, !lauf ? `${VORLAUF} Sekunden Vorlauf. Ton beim Start und an beiden Zielzeiten.` : vor ? 'Geh in Position.' : 'Läuft. „Stopp“ oder „Satz speichern“ beendet die Uhr.');
  f.querySelector('.bogen').setAttribute('stroke-dashoffset', (UMFANG * (1 - (lauf && !vor ? Math.min(1, s / lauf.bis) : 0))).toFixed(1));
}
setInterval(() => { if (!lauf) return; if (vergangen() >= HOECHSTENS) { halt(); return melde('Die Uhr hat nach 10 Minuten angehalten. Prüfe den Wert.'); } takt(); male(); }, 200);

// ---------- Umstellen ----------
/** Wechselt zwischen Wiederholungen und Zeit. Zahlen alter Sätze bleiben stehen und lassen sich danach korrigieren. */
export function umstellen(u) {
  const zeit = !L.istZeit(u), ziel = L.bereich({ messart: zeit ? 'zeit' : null }), wort = zeit ? 'Sekunden' : 'Wiederholungen';
  const drin = lebt(D.plan_uebungen).filter((e) => e.uebung === u.id), offen = lebt(D.trainings).filter((t) => t.status === 'laeuft' && t.uebungen.some((e) => e.uebung === u.id));
  dialog(h('h1', {}, `${u.name} auf ${zeit ? 'Zeit' : 'Wiederholungen'} umstellen?`),
    h('p', {}, `Die App zählt dann ${wort}. Das Ziel ist zuerst ${ziel.wdh_von} bis ${ziel.wdh_bis} ${wort}, im Plan kannst du es ändern.`),
    h('div', { class: 'zeile' }, knopf('Zurück', zu), knopf('Umstellen', async () => {
      const neu = { ...D.uebungen.find((x) => x.id === u.id), messart: zeit ? 'zeit' : null };
      await db.speichereAlle([['uebungen', neu], ...drin.map((e) => ['plan_uebungen', { ...e, ...ziel }]),
        ...offen.map((t) => ['trainings', { ...t, uebungen: t.uebungen.map((e) => (e.uebung === u.id ? { ...e, ...ziel } : e)) }])]);
      await lade(); zu(); await zeige(); if (!korrigiere(neu)) melde(`${u.name} zählt jetzt ${wort}.`);
    }, 'ton')));
}
/** Alte Sätze mit der neuen Einheit nachtragen. Rückgabe: ob es welche gibt. */
function korrigiere(u) {
  const wann = new Map(lebt(D.trainings).map((t) => [t.id, t.beginn])), wort = L.istZeit(u) ? 'Sekunden' : 'Wiederholungen';
  const l = lebt(D.saetze).filter((s) => s.uebung === u.id && wann.has(s.training)).sort((a, b) => wann.get(b.training).localeCompare(wann.get(a.training)) || a.satz_nr - b.satz_nr).slice(0, 40);
  if (!l.length) return false;
  const felder = l.map((s) => [s, h('input', { id: `k-${s.id}`, inputmode: 'numeric', autocomplete: 'off', placeholder: String(s.wdh) })]);
  dialog(h('h1', {}, 'Alte Sätze prüfen'), h('p', { class: 'leise' }, `Diese Zahlen gelten jetzt als ${wort}. Trage ein, was wirklich war. Leere Felder bleiben, wie sie sind.`),
    felder.map(([s, ein]) => h('div', { class: 'zielzeile' }, h('label', { for: ein.id }, `${datum(wann.get(s.training))}, Satz ${s.satz_nr}`, h('small', { class: 'leise block' }, `bisher ${s.wdh}${s.notiz ? `, Notiz: ${s.notiz}` : ''}`)), ein)),
    h('div', { class: 'zeile unten' }, knopf('So lassen', zu), knopf('Speichern', async () => {
      const neu = []; for (const [s, ein] of felder) { if (!ein.value.trim()) continue; const n = L.zahl(ein.value); L.pruefeMenge(n, u); if (n !== s.wdh) neu.push(['saetze', { ...s, wdh: n }]); }
      await db.speichereAlle(neu); zu(); await zeige(); melde(neu.length ? `${neu.length} ${neu.length === 1 ? 'Satz' : 'Sätze'} korrigiert.` : 'Nichts geändert.');
    }, 'ton')));
  return true;
}
