// Auswertung: Gewichtsvorschlag, Rekorde, Wochensätze, Körpergewicht. Ohne Bildschirm und Speicher, dadurch testbar.
import { tageSeit, kg, gewichtText } from './logik.js';

const lebt = (l) => l.filter((x) => !x.geloescht);
const rund = (n) => Math.round(n * 100) / 100;
/** Bei Klimmzugmaschinen mit Unterstützung heißt weniger Gewicht mehr Leistung. */
export const istUnterstuetzt = (u) => /unterstützung/i.test(u.name || '');
/** Umrechnung auf eine Wiederholung (Epley). Nur zum Vergleichen, kein Ziel zum Ausprobieren. */
export const staerke = (s) => (s.wdh === 1 ? s.gewicht : s.gewicht * (1 + s.wdh / 30));

/** Alle Einheiten mit dieser Übung, neueste zuerst. */
export function historie(uebungId, trainings, saetze, ohneTraining) {
  const t = new Map(lebt(trainings).filter((x) => x.id !== ohneTraining).map((x) => [x.id, x])), je = new Map();
  for (const s of lebt(saetze)) if (s.uebung === uebungId && t.has(s.training)) je.set(s.training, [...(je.get(s.training) || []), s]);
  return [...je].map(([id, l]) => ({ training: id, datum: t.get(id).beginn, saetze: l.sort((a, b) => a.satz_nr - b.satz_nr) })).sort((a, b) => b.datum.localeCompare(a.datum));
}

/** Eingetragener Schmerz der letzten 7 Tage oder Muskelkater der letzten 3 Tage. Sperrt jede Steigerung. */
export function bremse(beschwerden, jetzt = new Date()) {
  return lebt(beschwerden).filter((b) => tageSeit(b.zeitpunkt, jetzt) <= (b.art === 'Muskelkater' ? 3 : 7)).sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt))[0] || null;
}

const wochen = (n) => (n < 14 ? `${n} Tage` : `${Math.floor(n / 7)} Wochen`);

/** Vorschlag vor dem ersten Satz. Ändert nie selbst etwas. art: hoch, runter, halten, ersetzen */
export function vorschlag({ eintrag, uebung, verlauf, vorgabe = null, beschwerden = [], schmerzHeute = false }, jetzt = new Date()) {
  const letzte = verlauf[0]; if (!letzte || vorgabe != null || uebung.status === 'gesperrt') return null;
  const weh = (v) => v?.saetze.some((s) => s.schmerz > 0);
  if (weh(letzte)) return weh(verlauf[1]) ? { art: 'ersetzen', text: 'Nimm heute eine andere Übung', grund: 'Hier hattest du zweimal in Folge Schmerzen.' } : null; // der Schmerzhinweis steht schon da
  if (istUnterstuetzt(uebung)) return null;
  const s = letzte.saetze, basis = Math.max(...s.map((x) => x.gewicht)), schritt = uebung.schritt || 2.5, koerper = uebung.gewichtsart === 'koerpergewicht';
  const runter = (g, grund) => (g > 0 ? { art: 'runter', gewicht: rund(g), basis, wdh: eintrag.wdh_von, grund } : null);
  const alt = tageSeit(letzte.datum, jetzt);
  if (alt > 21 && basis > 0) { const v = runter(basis - Math.max(schritt, Math.floor((basis * 0.1) / schritt) * schritt), `Das letzte Mal ist ${wochen(alt)} her. Steig etwas leichter ein.`); if (v) return v; }
  const halte = (text, grund = '') => ({ art: 'halten', text, grund });
  const bleib = basis > 0 ? `Bleib bei ${kg(basis)} kg` : 'Bleib beim Körpergewicht';
  if (s.some((x) => x.gewicht !== basis)) return halte('Nimm in allen Sätzen dasselbe Gewicht', 'Dann kann die App erkennen, wann du steigern kannst.');
  const oben = s.length >= eintrag.saetze && s.every((x) => x.wdh >= eintrag.wdh_bis);
  if (!oben) {
    if (Math.max(...s.map((x) => x.wdh)) < eintrag.wdh_von && basis > 0) { const v = runter(basis - schritt, `Letztes Mal waren es weniger als ${eintrag.wdh_von} Wiederholungen.`); if (v) return v; }
    return halte(s.length < eintrag.saetze ? `${bleib} und mach alle ${eintrag.saetze} Sätze` : `${bleib}, eine Wiederholung mehr als zuletzt`);
  }
  const b = bremse(beschwerden, jetzt), n = b && tageSeit(b.zeitpunkt, jetzt);
  if (b) return halte('Heute nicht steigern', `${b.art} ${b.region} ${b.staerke}/10, ${n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`} eingetragen.`);
  if (schmerzHeute) return halte('Heute nicht steigern', 'Du hast in diesem Training schon Schmerzen eingetragen.');
  const rir = s[s.length - 1].rir;
  if (rir == null) return halte(bleib, 'Alle Sätze am oberen Ende. Tippe heute nach dem letzten Satz an, wie viel noch ging. Dann kann die App steigern.');
  if (s.some((x) => x.rir === 0)) return halte(bleib, 'Alle Sätze am oberen Ende, aber ohne Reserve. Festige das erst.');
  if (koerper && !basis) return halte('Mach je Satz eine Wiederholung mehr', 'Oder nimm etwas Zusatzgewicht.');
  if (schritt / basis > 0.1 && rir < 2) return halte(bleib, `Der nächste Schritt wäre über 10 Prozent. Steigere erst, wenn noch 2 Wiederholungen gehen.`);
  return { art: 'hoch', gewicht: rund(basis + schritt), basis, wdh: eintrag.wdh_von, grund: `Letztes Mal alle Sätze am oberen Ende, ${rir >= 4 ? 'mindestens 4' : rir} ${rir === 1 ? 'wäre' : 'wären'} noch gegangen.` };
}

/** Rekord gegenüber früheren Sätzen. Nie bei Schmerz und nie beim ersten Training mit der Übung. */
export function rekord(satz, uebung, frueher) {
  if (satz.schmerz > 0 || istUnterstuetzt(uebung) || !frueher.some((s) => s.training !== satz.training)) return null;
  const max = Math.max(...frueher.map((s) => s.gewicht)), koerper = uebung.gewichtsart === 'koerpergewicht';
  if (satz.gewicht > max) return { art: 'gewicht', text: `${gewichtText(satz, uebung)}, bisher ${gewichtText({ gewicht: max }, uebung)}` };
  const beste = Math.max(...frueher.filter((s) => s.gewicht >= satz.gewicht).map((s) => s.wdh));
  if (satz.wdh <= beste || (!koerper && staerke(satz) <= Math.max(...frueher.map(staerke)))) return null;
  return { art: 'wdh', text: `${satz.wdh} Wiederholungen mit ${gewichtText(satz, uebung)}, bisher ${beste}` };
}

/** Unterschied zur vorigen Einheit mit derselben Übung. */
export function vergleich(neu, alt, uebung) {
  if (!alt?.length) return 'zum ersten Mal';
  const g = rund(Math.max(...neu.map((s) => s.gewicht)) - Math.max(...alt.map((s) => s.gewicht)));
  if (g) return `${g > 0 ? '+' : '−'}${kg(Math.abs(g))} kg${istUnterstuetzt(uebung) ? ' Hilfe' : ''}`;
  const zahl = (l) => (neu.length === alt.length ? l.reduce((n, s) => n + s.wdh, 0) : Math.max(...l.map((s) => s.wdh))), w = zahl(neu) - zahl(alt);
  return w ? `${w > 0 ? '+' : '−'}${Math.abs(w)} Wdh.` : 'gleich';
}

/** Rückblick auf ein Training. */
export function rueckblick(t, D) {
  const s = lebt(D.saetze).filter((x) => x.training === t.id), U = new Map(D.uebungen.map((u) => [u.id, u]));
  const davor = lebt(D.trainings).filter((x) => x.beginn < t.beginn);
  const zeilen = [...new Set([...t.uebungen.map((e) => e.uebung), ...s.map((x) => x.uebung)])].map((id) => {
    const u = U.get(id) || { name: 'Unbekannte Übung' }, neu = s.filter((x) => x.uebung === id).sort((a, b) => a.satz_nr - b.satz_nr); if (!neu.length) return null;
    const h = historie(id, davor, D.saetze), frueher = h.flatMap((x) => x.saetze);
    const r = neu.map((x) => rekord(x, u, frueher)).map((x, i) => x && { ...x, satz: neu[i] }).filter(Boolean).sort((a, b) => b.satz.gewicht - a.satz.gewicht || b.satz.wdh - a.satz.wdh)[0] || null;
    return { uebung: u, saetze: neu, rekord: r, vergleich: vergleich(neu, h[0]?.saetze, u) };
  }).filter(Boolean);
  const min = t.ende ? Math.round((new Date(t.ende) - new Date(t.beginn)) / 6e4) : 0;
  return { minuten: min > 0 && min < 240 ? min : null, saetze: s.length, zeilen, rekorde: zeilen.filter((z) => z.rekord) };
}

/** Punkte für die Kurve einer Übung, älteste zuerst. */
export function punkte(uebungId, uebung, D, mass) {
  const wert = { staerke, gewicht: (s) => s.gewicht, wdh: (s) => s.wdh }[mass], hilfe = istUnterstuetzt(uebung) && mass === 'gewicht';
  return historie(uebungId, D.trainings.filter((t) => t.status !== 'laeuft'), D.saetze).reverse().map((h) => {
    const best = h.saetze.reduce((a, b) => (hilfe ? wert(b) < wert(a) : wert(b) > wert(a) || (wert(b) === wert(a) && b.wdh > a.wdh)) ? b : a);
    return { t: +new Date(h.datum), y: rund(wert(best)), satz: best };
  });
}

const FOLGE = ['Brust', 'Latissimus', 'Rücken', 'Hintere Schulter', 'Schulter', 'Seitliche Schulter', 'Bizeps', 'Trizeps', 'Bauch', 'Unterer Rücken', 'Quadrizeps', 'Beinbeuger', 'Gesäß', 'Seitliches Gesäß', 'Adduktoren', 'Waden'];
/** Sätze je Hauptmuskel, Montag bis Sonntag. geplant = Summe aller aktiven Einheiten, jede einmal. zurueck = Wochen in die Vergangenheit. */
export function muskelWoche(D, zurueck = 0, jetzt = new Date()) {
  const muskel = new Map(D.uebungen.map((u) => [u.id, u.muskelgruppe || 'Andere'])), n = new Map(), g = new Map(), plus = (m, k, w) => m.set(k, (m.get(k) || 0) + w);
  const seitMontag = (jetzt.getDay() + 6) % 7, wann = new Map(lebt(D.trainings).map((t) => [t.id, tageSeit(t.beginn, jetzt)]));
  for (const s of lebt(D.saetze)) { const d = wann.get(s.training); if (d != null && d <= seitMontag + 7 * zurueck && d > seitMontag + 7 * (zurueck - 1)) plus(n, muskel.get(s.uebung) || 'Andere', 1); }
  const aktiv = new Set(lebt(D.plaene).filter((p) => p.aktiv).map((p) => p.id));
  for (const e of lebt(D.plan_uebungen)) if (aktiv.has(e.plan)) plus(g, muskel.get(e.uebung) || 'Andere', e.saetze);
  const platz = (m) => { const i = FOLGE.indexOf(m); return i < 0 ? 99 : i; };
  return [...new Set([...g.keys(), ...n.keys()])].sort((a, b) => platz(a) - platz(b) || a.localeCompare(b, 'de')).map((name) => ({ name, saetze: n.get(name) || 0, geplant: g.get(name) || 0 }));
}

/** Körpergewicht mit gleitendem 7-Tage-Schnitt. Vergleich zweier Wochen erst ab je drei Messungen. */
export function gewichtstrend(liste, jetzt = new Date()) {
  const l = lebt(liste).sort((a, b) => a.datum.localeCompare(b.datum)), mittel = (x) => (x.length ? x.reduce((n, e) => n + e.gewicht, 0) / x.length : null);
  const zwischen = (bis, von) => l.filter((e) => { const d = tageSeit(e.datum, jetzt); return d >= bis && d <= von; });
  const neu = zwischen(0, 6), alt = zwischen(7, 13), genug = neu.length >= 3 && alt.length >= 3;
  const werte = l.map((e, i) => { const x = [e]; for (let k = i - 1; k >= 0 && tageSeit(l[k].datum, new Date(e.datum)) < 7; k--) x.push(l[k]); return { ...e, schnitt: rund(mittel(x)) }; });
  return { werte, letzter: l[l.length - 1] || null, schnitt: mittel(neu), anzahl: neu.length, anzahlVorher: alt.length, vorher: mittel(alt), diff: genug ? mittel(neu) - mittel(alt) : null };
}

/** Runde Achsenwerte für ein Diagramm. */
export function achse(min, max) {
  if (min === max) { const r = Math.max(1, Math.abs(min) * 0.05); min -= r; max += r; }
  const roh = (max - min) / 3, zehn = 10 ** Math.floor(Math.log10(roh)), schritt = [1, 2, 2.5, 5, 10].map((x) => x * zehn).find((x) => x >= roh);
  const von = Math.max(0, Math.floor(min / schritt) * schritt), l = []; for (let y = von; y < max + schritt * 0.999; y += schritt) l.push(rund(y));
  return l;
}
