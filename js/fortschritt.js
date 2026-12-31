// Bereich "Fortschritt": Kurven je Übung, Sätze je Muskel, Körpergewicht. Dazu der Rückblick nach dem Training.
import * as db from './db.js';
import * as L from './logik.js';
import * as A from './auswertung.js';
import * as R from './regeln.js';
import { h, D, knopf, melde, dialog, zu, chips, lebt, zeige, satzText, datum } from './app.js';
import { svg } from './aktiv.js';
import { umstellen } from './zeit.js';
import { muskelkarte, wochenBalken, kalenderBild, tonnen } from './grafik.js';

// ---------- Ziele und Stillstand ----------
function zielKarte() {
  const l = R.ziele(D);
  return h('section', { class: 'karte' }, h('div', { class: 'reihe' }, h('h2', {}, 'Weg zum Ziel'), knopf('Ziele festlegen', zieleAendern, 'schlicht')),
    !l.length && h('p', { class: 'leise' }, 'Lege für einzelne Übungen ein Zielgewicht fest. Hier siehst du dann, wie weit du schon bist.'),
    h('div', { class: 'muskeln' }, l.map((z) => h('div', { class: 'muskel' }, h('span', {}, z.uebung.name), h('span', { class: 'wert' }, z.jetzt == null ? `Ziel ${L.kg(z.ziel)} kg` : `${L.kg(z.jetzt)} von ${L.kg(z.ziel)} kg`), h('div', { class: 'spur' }, h('i', { class: 'soll', style: 'width:100%' }), z.anteil > 0 && h('i', { class: z.anteil >= 1 ? 'ist voll' : 'ist', style: `width:${z.anteil * 100}%` }))))),
    l.length > 0 && h('p', { class: 'leise klein' }, 'Es zählt das schwerste Gewicht aus deinem letzten Training, sonst dein Startgewicht.'));
}
function zieleAendern() {
  const drin = new Set(lebt(D.plan_uebungen).map((e) => e.uebung)), l = lebt(D.uebungen).filter((u) => (drin.has(u.id) || R.einst(D, `ziel:${u.id}`)) && !A.istUnterstuetzt(u) && u.status !== 'gesperrt').sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const felder = l.map((u) => [u, h('input', { id: `z-${u.id}`, inputmode: 'decimal', autocomplete: 'off', value: R.einst(D, `ziel:${u.id}`) ? L.kg(R.einst(D, `ziel:${u.id}`).wert) : '', placeholder: 'kein Ziel' })]);
  dialog(h('h1', {}, 'Deine Ziele'), h('p', { class: 'leise' }, 'Gewicht in kg. Leer heißt kein Ziel. Die App steigert deshalb nicht schneller, das bleibt bei den vorsichtigen Vorschlägen.'),
    felder.map(([u, ein]) => h('div', { class: 'zielzeile' }, h('label', { for: ein.id }, u.name, u.gewichtsart === 'je_hantel' ? ' (je Hantel)' : u.gewichtsart === 'koerpergewicht' ? ' (Zusatzgewicht)' : ''), ein)),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      const neu = []; for (const [u, ein] of felder) { const t = ein.value.trim(), w = t ? L.zahl(t) : null, alt = R.einst(D, `ziel:${u.id}`); if (t && !(w > 0 && w <= 500)) throw new Error(`${u.name}: Trage ein Gewicht zwischen 1 und 500 kg ein.`); if ((alt?.wert ?? null) !== w) neu.push(['einstellungen', w == null ? { ...alt, geloescht: true } : { id: `ziel:${u.id}`, art: 'ziel', wert: w }]); }
      await db.speichereAlle(neu); zu(); await zeige(); melde('Ziele gespeichert.');
    }, 'ton')));
}
function stillKarte() {
  const l = R.stillstaende(D); if (!l.length) return null;
  return h('section', { class: 'karte' }, h('h2', {}, 'Kommt gerade nicht voran'), h('ul', { class: 'liste' }, l.map((x) => h('li', {}, h('strong', {}, x.uebung.name), h('div', { class: 'leise klein' }, `In den letzten 3 Trainings nicht stärker als davor (${x.trainings} Trainings in ${x.tage} Tagen).`)))),
    h('p', { class: 'leise klein' }, 'Das ist normal und kein Grund zur Sorge. Oft helfen mehr Schlaf und Essen, eine leichtere Woche oder für einige Wochen eine andere Übung.'));
}

let teil = 'Überblick', zurueck = 0;
const kurz = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const komma = (n, stellen = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

export function fortschritt() {
  const wahl = chips(['Überblick', 'Übungen', 'Muskeln', 'Gewicht'], () => teil, (w) => { teil = w || teil; zeige(false); }, 'Ansicht'); wahl.classList.add('reiter');
  return [h('h1', {}, 'Fortschritt'), wahl, { Überblick: ueberblick, Übungen: uebungen, Muskeln: muskeln, Gewicht: gewicht }[teil]()];
}

// ---------- Überblick ----------
function ueberblick() {
  const w = A.volumenWochen(D, 8), k = A.kalender(D, 12), tage = k.flat().filter((t) => t.kraft > 0).length, rek = A.rekordeZuletzt(D).slice(0, 6), u = A.ueberblick(D);
  if (!w.some((x) => x.einheiten) && !tage) return [zielKarte(), h('p', {}, 'Nach deinem ersten abgeschlossenen Training siehst du hier Kalender, bewegtes Gewicht und Rekorde.')];
  return [h('section', { class: 'karte' }, h('div', { class: 'reihe' }, h('h2', {}, 'Trainingstage'), h('span', { class: 'leise klein' }, `${tage} in 12 Wochen`)), kalenderBild(k, `${tage} Trainingstage in den letzten 12 Wochen`),
      h('p', { class: 'leise klein legende' }, h('i', { class: 'k1' }), 'Krafttraining', h('i', { class: 'k2' }), 'andere Aktivität', u.serie > 0 && h('strong', {}, `${u.serie} ${u.serie === 1 ? 'Woche' : 'Wochen'} in Folge`))),
    h('section', { class: 'karte' }, h('div', { class: 'reihe' }, h('h2', {}, 'Bewegtes Gewicht'), h('span', { class: 'leise klein' }, 'je Woche')), h('p', { class: 'summe' }, h('strong', {}, tonnen(w[7].kg)), ' diese Woche'),
      wochenBalken(w, `Bewegtes Gewicht je Woche, diese Woche ${tonnen(w[7].kg)}`), h('p', { class: 'leise klein' }, 'Gewicht mal Wiederholungen über alle Sätze. Kurzhanteln zählen doppelt, Körpergewicht ohne Zusatz und Übungen auf Zeit zählen nicht.')),
    zielKarte(), stillKarte(),
    rek.length > 0 && h('section', { class: 'karte' }, h('h2', {}, 'Rekorde der letzten 30 Tage'), h('ul', { class: 'liste' }, rek.map((r) => h('li', { class: 'goldstreifen' }, h('strong', {}, r.uebung.name), h('div', { class: 'wert' }, r.text), h('div', { class: 'leise klein' }, datum(r.datum))))))];
}

// ---------- Diagramm ----------
const W = 350, H = 190, LI = 38, RE = 14, OB = 12, UN = 26;
/** Verlauf über die Zeit. p: [{t, y, schnitt?, text}]. Antippen zeigt den nächstgelegenen Punkt. */
export function kurve(p, name) {
  const linie = p.map((x) => x.schnitt ?? x.y), alle = [...p.map((x) => x.y), ...linie], ticks = A.achse(Math.min(...alle), Math.max(...alle));
  const t0 = p[0].t, t1 = p[p.length - 1].t, y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const X = (t) => (t1 === t0 ? (LI + W - RE) / 2 : LI + 6 + ((t - t0) / (t1 - t0)) * (W - RE - LI - 12)), Y = (y) => OB + (1 - (y - y0) / (y1 - y0)) * (H - OB - UN);
  const punkte = p.length <= 24 || p[0].schnitt != null, r = p[0].schnitt != null ? 2.5 : 4;
  const bild = svg(`<svg class="kurve" viewBox="0 0 ${W} ${H}" tabindex="0" role="img">
    ${ticks.map((y) => `<line class="gitter" x1="${LI}" x2="${W - RE}" y1="${Y(y)}" y2="${Y(y)}"/><text x="${LI - 6}" y="${Y(y) + 4}" text-anchor="end">${L.kg(y)}</text>`).join('')}
    <text x="${t1 === t0 ? X(t0) : LI + 6}" y="${H - 6}" text-anchor="${t1 === t0 ? 'middle' : 'start'}">${kurz(t0)}</text>${t1 > t0 ? `<text x="${W - RE}" y="${H - 6}" text-anchor="end">${kurz(t1)}</text>` : ''}
    ${p.length > 1 ? `<path class="linie" d="M${p.map((x, i) => `${X(x.t).toFixed(1)} ${Y(linie[i]).toFixed(1)}`).join('L')}"/>` : ''}
    ${punkte ? p.map((x) => `<circle class="${p[0].schnitt != null ? 'mess' : 'punkt'}" cx="${X(x.t).toFixed(1)}" cy="${Y(x.y).toFixed(1)}" r="${r}"/>`).join('') : ''}
    <line class="lot" y1="${OB}" y2="${H - UN}"/><circle class="marke" r="6"/></svg>`);
  bild.setAttribute('aria-label', name); // Namen nie als HTML einsetzen
  const anzeige = h('p', { class: 'ablesen', 'aria-live': 'polite' }); let i = p.length - 1;
  const waehle = (n) => { i = Math.max(0, Math.min(p.length - 1, n)); const x = X(p[i].t); const lot = bild.querySelector('.lot'), m = bild.querySelector('.marke'); lot.setAttribute('x1', x); lot.setAttribute('x2', x); m.setAttribute('cx', x); m.setAttribute('cy', Y(p[i].y)); anzeige.replaceChildren(h('strong', {}, p[i].text), h('span', { class: 'leise' }, new Date(p[i].t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(Date.now() - p[i].t > 3e10 && { year: '2-digit' }) }))); };
  const finde = (ev) => { const b = bild.getBoundingClientRect(), x = ((ev.clientX - b.left) / b.width) * W; waehle(p.reduce((n, q, k) => (Math.abs(X(q.t) - x) < Math.abs(X(p[n].t) - x) ? k : n), 0)); };
  bild.addEventListener('pointerdown', finde); bild.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' || ev.buttons) finde(ev); });
  bild.addEventListener('keydown', (ev) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (d) { ev.preventDefault(); waehle(i + d); } });
  waehle(i); return h('div', {}, anzeige, bild);
}
function mini(p) {
  const y = p.map((x) => x.y), a = Math.min(...y), b = Math.max(...y), t0 = p[0].t, dt = p[p.length - 1].t - t0 || 1;
  const X = (t) => 4 + ((t - t0) / dt) * 68, Y = (v) => (a === b ? 14 : 23 - ((v - a) / (b - a)) * 18), e = p[p.length - 1];
  return svg(`<svg class="mini" viewBox="0 0 78 28" aria-hidden="true">${p.length > 1 ? `<path class="linie" d="M${p.map((x) => `${X(x.t).toFixed(1)} ${Y(x.y).toFixed(1)}`).join('L')}"/>` : ''}<circle class="punkt" cx="${p.length > 1 ? X(e.t) : 72}" cy="${Y(e.y)}" r="4"/></svg>`);
}

// ---------- Übungen ----------
const masse = (u) => (L.istZeit(u) ? { Zeit: 'wdh', Zusatzgewicht: 'gewicht' } : u.gewichtsart === 'koerpergewicht' ? { Wiederholungen: 'wdh', Zusatzgewicht: 'gewicht' } : A.istUnterstuetzt(u) ? { Unterstützung: 'gewicht', Wiederholungen: 'wdh' } : { Stärke: 'staerke', Gewicht: 'gewicht', Wiederholungen: 'wdh' });
const satz = L.satzKurz;
function uebungen() {
  const l = D.uebungen.map((u) => ({ u, p: A.punkte(u.id, u, D, Object.values(masse(u))[0]) })).filter((x) => x.p.length).sort((a, b) => a.u.name.localeCompare(b.u.name, 'de'));
  if (!l.length) return h('p', {}, 'Nach deinem ersten abgeschlossenen Training steht hier zu jeder Übung eine Kurve.');
  return [h('p', { class: 'leise' }, 'Tippe auf eine Übung für Kurve und Bestwerte.'), h('ul', { class: 'liste uebersicht' }, l.map(({ u, p }) => h('li', {}, h('button', { type: 'button', onclick: () => einzeln(u) }, h('span', {}, h('strong', {}, u.name), h('span', { class: 'leise klein wert' }, `Zuletzt ${satz(p[p.length - 1].satz, u)}`)), mini(p)))))];
}
function einzeln(u, mass = Object.keys(masse(u))[0]) {
  const p = A.punkte(u.id, u, D, masse(u)[mass]), verlauf = A.historie(u.id, D.trainings.filter((t) => t.status !== 'laeuft'), D.saetze), alle = verlauf.flatMap((x) => x.saetze);
  const top = (f) => alle.reduce((a, b) => (f(b) > f(a) || (f(b) === f(a) && b.wdh > a.wdh) ? b : a)), zeit = L.istZeit(u), koerper = zeit || u.gewichtsart === 'koerpergewicht';
  const text = (x) => (mass === 'Stärke' ? `${L.kg(Math.round(x.y))} kg (${satz(x.satz, u)})` : satz(x.satz, u));
  const erklaert = { Stärke: 'Bester Satz, umgerechnet auf eine Wiederholung. So werden 40 kg × 12 und 45 kg × 8 vergleichbar. Das ist ein Rechenwert, kein Gewicht zum Ausprobieren.', Gewicht: 'Schwerstes Gewicht je Training.', Zeit: 'Längster Satz in Sekunden.', Wiederholungen: 'Meiste Wiederholungen in einem Satz.', Zusatzgewicht: 'Schwerstes Zusatzgewicht je Training.', Unterstützung: 'Weniger Unterstützung heißt mehr eigene Kraft.' }[mass];
  dialog(h('h1', {}, u.name), chips(Object.keys(masse(u)), () => mass, (w) => { if (w) einzeln(u, w); }, 'Was zeigen?'),
    kurve(p.map((x) => ({ ...x, text: text(x) })), `${mass} bei ${u.name}, ${p.length} Trainings`), p.length < 2 && h('p', {}, 'Ab dem zweiten Training entsteht eine Kurve.'), h('p', { class: 'leise klein' }, erklaert),
    !A.istUnterstuetzt(u) && [h('h2', {}, 'Bestwerte'), h('ul', { class: 'liste' },
      (!koerper || alle.some((s) => s.gewicht > 0)) && h('li', { class: 'reihe' }, h('span', {}, 'Schwerster Satz'), h('strong', { class: 'wert' }, satz(top((s) => s.gewicht), u))),
      koerper ? h('li', { class: 'reihe' }, h('span', {}, zeit ? 'Längste Zeit' : 'Meiste Wiederholungen'), h('strong', { class: 'wert' }, satz(top((s) => s.wdh), u))) : h('li', { class: 'reihe' }, h('span', {}, 'Stärkster Satz'), h('strong', { class: 'wert' }, satz(top(A.staerke), u))))],
    h('h2', {}, 'Alle Trainings'), h('ul', { class: 'liste' }, verlauf.slice(0, 40).map((x) => h('li', {}, h('div', { class: 'leise klein' }, datum(x.datum)), h('div', { class: 'wert' }, satzText(x.saetze, u))))),
    knopf(zeit ? 'Auf Wiederholungen umstellen' : 'Auf Zeit umstellen', () => umstellen(u), 'schlicht'),
    h('div', { class: 'zeile unten' }, knopf('Schließen', zu)));
}

// ---------- Muskeln ----------
function muskeln() {
  const l = A.muskelWoche(D, zurueck), max = Math.max(1, ...l.map((x) => Math.max(x.saetze, x.geplant))), summe = l.reduce((n, x) => n + x.saetze, 0), geplant = l.reduce((n, x) => n + x.geplant, 0);
  return [chips(['Diese Woche', 'Letzte Woche'], () => (zurueck ? 'Letzte Woche' : 'Diese Woche'), (w) => { if (w) { zurueck = w === 'Letzte Woche' ? 1 : 0; zeige(false); } }, 'Woche'),
    h('p', { class: 'summe' }, h('strong', {}, String(summe)), ` von ${geplant} geplanten Sätzen`),
    summe > 0 && h('div', { class: 'kartenmitte' }, muskelkarte(Object.fromEntries(l.map((x) => [x.name, x.saetze])), (m, n) => melde(`${m}: ${n} ${n === 1 ? 'Satz' : 'Sätze'}`, null, 2500))),
    h('div', { class: 'muskeln' }, l.map((x) => h('div', { class: 'muskel', role: 'img', 'aria-label': `${x.name}: ${x.saetze} Sätze${x.geplant ? ` von ${x.geplant} geplanten` : ''}` }, h('span', {}, x.name), h('span', { class: 'wert' }, x.geplant ? `${x.saetze} von ${x.geplant}` : `${x.saetze}`),
      h('div', { class: 'spur' }, x.geplant > 0 && h('i', { class: 'soll', style: `width:${(x.geplant / max) * 100}%` }), x.saetze > 0 && h('i', { class: 'ist', style: `width:${(x.saetze / max) * 100}%` }))))),
    h('p', { class: 'leise klein' }, 'Der helle Balken zeigt, was zusammenkommt, wenn du jede Einheit deines Plans einmal machst. Gezählt wird nur der Hauptmuskel: Beim Bankdrücken arbeitet der Trizeps mit, zählt hier aber nicht.')];
}

// ---------- Körpergewicht ----------
function gewicht() {
  const g = A.gewichtstrend(D.koerperdaten), neu = knopf('Gewicht eintragen', gewichtEintragen, 'haupt');
  if (!g.letzter) return h('div', { 'data-pos': 4 }, h('p', {}, 'Wiege dich am besten morgens und mehrmals pro Woche. Einzelne Tage schwanken, erst der Wochenschnitt sagt etwas aus.'), neu);
  const trend = g.diff == null ? 'Für den Vergleich mit der Vorwoche brauchst du in beiden Wochen mindestens drei Messungen.' : Math.abs(g.diff) < 0.05 ? 'Gegenüber den 7 Tagen davor unverändert.' : `${komma(Math.abs(g.diff))} kg ${g.diff > 0 ? 'mehr' : 'weniger'} als in den 7 Tagen davor.`;
  return h('div', { 'data-pos': 4 }, h('p', { class: 'summe' }, h('strong', {}, `${komma(g.schnitt ?? g.letzter.gewicht)} kg`), g.schnitt == null ? ` am ${datum(g.letzter.datum)}` : g.anzahl === 1 ? ' aus einer Messung' : ' im 7-Tage-Schnitt'), h('p', {}, trend), gewichtsziel(g.schnitt ?? g.letzter.gewicht),
    kurve(g.werte.slice(-180).map((e) => ({ t: +new Date(`${e.datum}T12:00`), y: e.gewicht, schnitt: e.schnitt, text: `${komma(e.gewicht)} kg, Schnitt ${komma(e.schnitt)} kg` })), `Körpergewicht, ${g.werte.length} Messungen`),
    h('p', { class: 'leise klein legende' }, h('i', { class: 'l1' }), 'einzelne Messung', h('i', { class: 'l2' }), '7-Tage-Schnitt'), neu,
    h('h2', {}, 'Bisher'), h('ul', { class: 'liste' }, [...g.werte].reverse().slice(0, 30).map((e) => h('li', { class: 'reihe' }, h('span', {}, datum(e.datum)), h('span', { class: 'wert' }, `${komma(e.gewicht)} kg `, knopf('Löschen', async () => { const { schnitt, ...alt } = e; await db.speichere('koerperdaten', { ...alt, geloescht: true }); await zeige(); melde('Gelöscht.', knopf('Rückgängig', async () => { await db.speichere('koerperdaten', { ...alt, geloescht: false }); await zeige(); melde('Wieder da.'); })); }, 'schlicht'))))));
}
function gewichtsziel(jetzt) {
  const z = R.einst(D, 'ziel:koerpergewicht'), ein = h('input', { id: 'g-ziel', inputmode: 'decimal', autocomplete: 'off', value: z ? L.kg(z.wert) : '' }), d = z && z.wert - jetzt;
  return h('div', { class: 'reihe' }, h('span', {}, z ? Math.abs(d) < 0.25 ? `Zielgewicht ${L.kg(z.wert)} kg erreicht` : `Noch ${komma(Math.abs(d))} kg bis zu deinem Ziel von ${L.kg(z.wert)} kg` : 'Noch kein Zielgewicht'), knopf(z ? 'Ändern' : 'Festlegen', () => dialog(h('h1', {}, 'Zielgewicht'), h('label', { for: 'g-ziel' }, 'Körpergewicht (kg), leer heißt kein Ziel'), ein,
    h('div', { class: 'zeile' }, knopf('Zurück', zu), knopf('Speichern', async () => { const t = ein.value.trim(), w = t ? L.zahl(t) : null; if (t && !(w >= 30 && w <= 300)) throw new Error('Trage ein Gewicht zwischen 30 und 300 kg ein.'); if (w != null) await db.speichere('einstellungen', { id: 'ziel:koerpergewicht', art: 'ziel', wert: w }); else if (z) await db.speichere('einstellungen', { ...z, geloescht: true }); zu(); await zeige(); }, 'ton'))), 'schlicht'));
}
export function gewichtEintragen() {
  const heute = L.isoTag(), letzter = A.gewichtstrend(D.koerperdaten).letzter;
  const tag = h('input', { id: 'g-tag', type: 'date', value: heute, max: heute }), ein = h('input', { id: 'g-kg', inputmode: 'decimal', autocomplete: 'off', value: letzter ? L.kg(letzter.gewicht) : '', onfocus: (e) => e.target.select() });
  const um = (d) => () => { const w = L.zahl(ein.value); if (w != null) ein.value = L.kg(w + d); };
  dialog(h('h1', {}, 'Gewicht eintragen'), h('label', { for: 'g-kg' }, 'Körpergewicht (kg)'), h('div', { class: 'stell' }, h('button', { type: 'button', 'aria-label': 'Gewicht verringern', onclick: um(-0.1) }, '−'), ein, h('button', { type: 'button', 'aria-label': 'Gewicht erhöhen', onclick: um(0.1) }, '+')),
    h('label', { for: 'g-tag' }, 'Wann?'), tag,
    h('div', { class: 'zeile' }, knopf('Zurück', zu), knopf('Eintragen', async () => {
      const w = L.zahl(ein.value); if (w == null || w < 30 || w > 300) throw new Error('Trage ein Gewicht zwischen 30 und 300 kg ein.');
      if (!tag.value || tag.value > heute) throw new Error('Wähle heute oder einen früheren Tag.');
      const da = lebt(D.koerperdaten).find((x) => x.datum === tag.value); // ein Wert pro Tag, der neue ersetzt den alten
      await db.speichere('koerperdaten', { ...(da || {}), datum: tag.value, gewicht: Math.round(w * 10) / 10 });
      zu(); await zeige(); melde(da ? 'Gewicht für diesen Tag geändert.' : 'Gewicht eingetragen.');
    }, 'ton')));
}

// ---------- Rückblick ----------
export function rueckblick(t) {
  const r = A.rueckblick(t, D), n = r.zeilen.length, b = Math.min(20, 128 / n);
  const scheiben = r.zeilen.map((z, i) => { const hoehe = 92 - i * (50 / Math.max(6, n)); return [175 - 34 - (i + 1) * b, 175 + 34 + i * b].map((x) => `<rect class="${z.rekord ? 'gold' : 'platte'}" data-i="${i}" x="${x + 1}" y="${55 - hoehe / 2}" width="${b - 2}" height="${hoehe}" rx="4"/>`).join(''); }).join('');
  const stange = svg(`<svg viewBox="0 0 350 110" aria-hidden="true"><rect class="stab" x="4" y="50" width="342" height="10" rx="5"/>${scheiben}</svg>`); stange.querySelectorAll('[data-i]').forEach((x) => x.style.setProperty('--i', x.dataset.i));
  const zahl = (wert, name) => h('div', {}, h('strong', {}, String(wert)), h('span', {}, name));
  dialog(h('div', { class: 'rueckblick', 'data-pos': D.plaene.find((p) => p.id === t.plan)?.position || 4 },
    h('div', { class: 'oben' }, h('h1', {}, `${t.plan_name} geschafft`), stange,
      h('div', { class: 'zahlen' }, r.minuten && zahl(r.minuten, r.minuten === 1 ? 'Minute' : 'Minuten'), zahl(r.saetze, r.saetze === 1 ? 'Satz' : 'Sätze'), zahl(r.rekorde.length, r.rekorde.length === 1 ? 'Rekord' : 'Rekorde'))),
    r.rekorde.length > 0 && [h('h2', {}, r.rekorde.length === 1 ? 'Neuer Rekord' : 'Neue Rekorde'), h('ul', { class: 'liste' }, r.rekorde.map((z) => h('li', { class: 'goldstreifen' }, h('strong', {}, z.uebung.name), h('div', { class: 'wert' }, z.rekord.text))))],
    h('h2', {}, 'Gegenüber dem letzten Mal'), h('ul', { class: 'liste' }, r.zeilen.map((z) => h('li', {}, h('div', { class: 'reihe' }, h('span', {}, z.uebung.name), h('strong', { class: 'wert' }, z.vergleich)), h('div', { class: 'leise klein wert' }, satzText(z.saetze, z.uebung))))),
    h('div', { class: 'zeile unten' }, knopf('Fertig', zu, 'ton'))));
}
