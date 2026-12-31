// Regeln seit V1.6: Aufwärmen, Kurzcheck, Supersätze, Ziele, Stillstand, Entlastung, Schmerz-Spürnase, Checkliste.
// Ohne Bildschirm und Speicher, dadurch testbar.
import { tageSeit, isoTag, istZeit } from './logik.js';
import { historie, istUnterstuetzt, staerke, wocheZurueck } from './auswertung.js';

const lebt = (l) => (l || []).filter((x) => !x.geloescht);
const rund = (n) => Math.round(n * 100) / 100;
/** Eintrag aus der Tabelle "einstellungen". Dort liegen Listen, Ziele, Kurzchecks und Entlastungswochen, so bleibt das Google-Skript unverändert. */
export const einst = (D, id) => lebt(D.einstellungen).find((x) => x.id === id) || null;

// ---------- Aufwärmen ----------
/** Bei den schweren Übungen (lange Pause) und bei der ersten Übung des Tages. */
export const willAufwaermen = (e, pos) => pos === 0 || (e.pause_sek || 0) >= 120;
/** Leichte Sätze vor dem ersten Arbeitssatz: [{gewicht, wdh}]. Zählen nirgends mit. */
export function aufwaermen(gewicht, u) {
  if (!(gewicht > 0) || u.gewichtsart === 'koerpergewicht' || istUnterstuetzt(u) || istZeit(u)) return [];
  const schritt = u.schritt || 2.5, min = /langhantel/i.test(u.geraet || '') ? 20 : schritt;
  const stufen = gewicht >= (u.gewichtsart === 'je_hantel' ? 20 : 40) ? [[0.4, 10], [0.6, 6], [0.8, 3]] : [[0.5, 10], [0.75, 5]], l = [];
  for (const [anteil, wdh] of stufen) {
    const g = rund(Math.max(min, Math.round((gewicht * anteil) / schritt) * schritt));
    if (g <= gewicht * 0.9 && !l.some((x) => x.gewicht === g)) l.push({ gewicht: g, wdh });
  }
  return l;
}

// ---------- Kurzcheck ----------
/** wert: schlaf und energie 0 (schlecht) bis 2 (gut), kater 0 (keiner) bis 2 (stark). Rückgabe: Grund für einen ruhigen Tag oder null. */
export function ruhigerTag(wert) {
  if (!wert) return null;
  if (wert.kater === 2) return 'Kurzcheck: starker Muskelkater.';
  return wert.schlaf + wert.energie <= 1 ? 'Kurzcheck: wenig Schlaf oder Energie.' : null;
}

// ---------- Supersätze ----------
/** Platz der Partnerübung oder -1. Ein Paar sind genau zwei Einträge mit derselben Kennung in "superset". */
export function partner(liste, i) {
  const k = liste[i]?.superset; if (!k) return -1;
  const l = liste.map((e, n) => (e.superset === k && !e.geloescht ? n : -1)).filter((n) => n >= 0);
  return l.length === 2 ? l.find((n) => n !== i) : -1;
}
/** Wohin nach einem gespeicherten Satz, und kommt jetzt eine Pause? zahl: gespeicherte Sätze je Eintrag. */
export function naechsterZug(liste, i, zahl) {
  const j = partner(liste, i); if (j < 0) return { pos: i, pause: true };
  const offen = (n) => !liste[n].uebersprungen && zahl[n] < liste[n].saetze;
  if (offen(j) && zahl[j] < zahl[i]) return { pos: j, pause: false };
  const [a, b] = [Math.min(i, j), Math.max(i, j)];
  return { pos: offen(a) && (zahl[a] <= zahl[b] || !offen(b)) ? a : offen(b) ? b : i, pause: true };
}

// ---------- Ziele ----------
const normale = (D) => lebt(D.trainings).filter((t) => t.status === 'abgeschlossen' && !t.entlastung);
/** Gewicht im letzten normalen Training gegen das Zielgewicht. */
export function ziele(D) {
  const tr = normale(D);
  return lebt(D.uebungen).filter((u) => !istUnterstuetzt(u)).map((u) => {
    const ziel = einst(D, `ziel:${u.id}`)?.wert; if (!(ziel > 0)) return null;
    const h = historie(u.id, tr, D.saetze)[0], start = lebt(D.plan_uebungen).find((e) => e.uebung === u.id && e.startgewicht != null)?.startgewicht ?? null;
    const jetzt = h ? Math.max(...h.saetze.map((s) => s.gewicht)) : start;
    return { uebung: u, ziel, jetzt, nurStart: !h, anteil: jetzt == null ? 0 : Math.min(1, jetzt / ziel) };
  }).filter(Boolean).sort((a, b) => b.anteil - a.anteil || a.uebung.name.localeCompare(b.uebung.name, 'de'));
}

// ---------- Stillstand und Entlastung ----------
/** Die letzten drei Trainings einer Übung waren nicht besser als die drei davor, über mindestens zwei Wochen. */
export function stillstand(u, D, jetzt = new Date()) {
  if (istUnterstuetzt(u)) return null;
  const h = historie(u.id, normale(D), D.saetze).slice(0, 6); if (h.length < 5 || tageSeit(h[0].datum, jetzt) > 21) return null;
  const koerper = u.gewichtsart === 'koerpergewicht' || istZeit(u); // hier zählen Wiederholungen oder Sekunden
  if (koerper && h.some((x) => x.saetze.some((s) => s.gewicht > 0))) return null; // mit wechselndem Zusatzgewicht nicht vergleichbar
  const wert = h.map((x) => Math.max(...x.saetze.map((s) => (koerper ? s.wdh : staerke(s)))));
  if (Math.max(...wert.slice(0, 3)) > Math.max(...wert.slice(3)) + 1e-9) return null;
  const tage = tageSeit(h[h.length - 1].datum, new Date(h[0].datum));
  return tage >= 14 ? { uebung: u, trainings: h.length, tage } : null;
}
export function stillstaende(D, jetzt = new Date()) {
  const aktiv = new Set(lebt(D.plaene).filter((p) => p.aktiv).map((p) => p.id)), drin = new Set(lebt(D.plan_uebungen).filter((e) => aktiv.has(e.plan)).map((e) => e.uebung));
  return lebt(D.uebungen).filter((u) => drin.has(u.id)).map((u) => stillstand(u, D, jetzt)).filter(Boolean);
}
const entlastungen = (D) => lebt(D.einstellungen).filter((x) => x.art === 'entlastung').sort((a, b) => b.von.localeCompare(a.von));
export const laufendeEntlastung = (D, jetzt = new Date()) => { const h = isoTag(jetzt); return entlastungen(D).find((x) => x.von <= h && h <= x.bis) || null; };
export const entlastungsSaetze = (n) => Math.max(1, Math.ceil(n / 2));
/** Vorschlag für eine leichtere Woche: ab drei Übungen ohne Fortschritt oder nach sechs vollen Trainingswochen am Stück. */
export function entlastungFaellig(D, jetzt = new Date()) {
  if (laufendeEntlastung(D, jetzt)) return null;
  const letzte = entlastungen(D)[0]; if (letzte && tageSeit(letzte.bis, jetzt) < 21) return null;
  const still = stillstaende(D, jetzt), je = new Set(normale(D).filter((t) => !letzte || isoTag(new Date(t.beginn)) > letzte.bis).map((t) => wocheZurueck(t.beginn, jetzt)));
  let wochen = 0; for (let i = 1; je.has(i); i++) wochen++;
  if (still.length >= 3) return { grund: `${still.length} Übungen kommen gerade nicht voran.`, still };
  return wochen >= 6 ? { grund: `Du hast ${wochen} Wochen am Stück trainiert.`, still } : null;
}

// ---------- Schmerz-Spürnase ----------
/** Letztes Training von gestern bis vor drei Tagen, zu dem die Nachfrage noch offen ist. */
export function offeneNachfrage(D, jetzt = new Date()) {
  if (!einst(D, 'nachfrage')?.wert?.length) return null;
  const t = lebt(D.trainings).filter((x) => x.status === 'abgeschlossen').sort((a, b) => b.beginn.localeCompare(a.beginn))[0]; if (!t || t.nachher) return null;
  const n = tageSeit(t.beginn, jetzt); return n >= 1 && n <= 3 ? t : null;
}
export const MIN_JE_SEITE = 3;
/** Vergleicht für eine Körperstelle: Wie oft tat es nach Trainings MIT einer Übung weh, wie oft nach Trainings OHNE sie?
 *  Übungen, die immer zusammen vorkommen, lassen sich nicht trennen und stehen deshalb in einer Gruppe. */
export function spuernase(D, region) {
  const name = new Map((D.uebungen || []).map((u) => [u.id, u.name]));
  const t = lebt(D.trainings).filter((x) => x.status === 'abgeschlossen' && x.nachher?.werte?.[region] != null), weh = t.map((x) => x.nachher.werte[region] > 0), wer = new Map();
  const merke = (k, i) => wer.set(k, (wer.get(k) || new Set()).add(i));
  t.forEach((x, i) => {
    for (const s of lebt(D.saetze)) if (s.training === x.id) merke(name.get(s.uebung) || 'Unbekannte Übung', i);
    for (const a of lebt(D.aktivitaeten)) { const d = tageSeit(x.beginn, new Date(`${a.datum}T12:00`)); if (d === 0 || (d === 1 && a.datum < isoTag(new Date(x.nachher.am)))) merke(`${a.art} am selben oder nächsten Tag`, i); }
  });
  const gruppen = new Map(); for (const [k, m] of wer) { const muster = [...m].sort((a, b) => a - b).join(','); gruppen.set(muster, [...(gruppen.get(muster) || []), k]); }
  const zaehle = (l) => ({ weh: l.filter((i) => weh[i]).length, von: l.length }), alle = t.map((_, i) => i);
  const treffer = [...gruppen].map(([m, namen]) => { const drin = new Set(m.split(',').map(Number)); return { drin, namen: namen.sort((a, b) => a.localeCompare(b, 'de')), mit: zaehle(alle.filter((i) => drin.has(i))), ohne: zaehle(alle.filter((i) => !drin.has(i))) }; })
    .filter((g) => g.mit.von >= MIN_JE_SEITE && g.ohne.von >= MIN_JE_SEITE).map((g) => ({ ...g, abstand: g.mit.weh / g.mit.von - g.ohne.weh / g.ohne.von }))
    .filter((g) => g.abstand >= 0.3 && g.mit.weh >= 2).sort((a, b) => b.abstand - a.abstand);
  // Mitläufer weglassen: Bleibt ohne die Trainings der stärkeren Treffer kein Unterschied übrig, sagt die Gruppe nichts Eigenes.
  const klar = [], belegt = new Set();
  for (const g of treffer) {
    const rest = zaehle([...g.drin].filter((i) => !belegt.has(i)));
    if (klar.length && !(rest.von >= 2 && rest.weh / rest.von - g.ohne.weh / g.ohne.von >= 0.3)) continue;
    klar.push(g); g.drin.forEach((i) => belegt.add(i));
  }
  return { antworten: t.length, weh: weh.filter(Boolean).length, genug: t.length >= 2 * MIN_JE_SEITE, treffer: klar.slice(0, 3).map(({ drin, ...g }) => g) };
}
/** Übungen, bei denen schon während der Sätze Schmerz eingetragen wurde. */
export function schmerzBeimTraining(D) {
  const tr = lebt(D.trainings).filter((t) => t.status !== 'laeuft');
  return (D.uebungen || []).map((u) => {
    const h = historie(u.id, tr, D.saetze), w = h.filter((x) => x.saetze.some((s) => s.schmerz > 0)); if (!w.length) return null;
    return { uebung: u, weh: w.length, von: h.length, max: Math.max(...w.flatMap((x) => x.saetze.map((s) => s.schmerz || 0))), stellen: [...new Set(w.flatMap((x) => x.saetze.filter((s) => s.schmerz > 0).map((s) => s.schmerzregion)).filter(Boolean))] };
  }).filter(Boolean).sort((a, b) => b.weh / b.von - a.weh / a.von || b.weh - a.weh);
}

// ---------- Checkliste ----------
const FRISCH = 36 * 36e5; // Abends packen und am nächsten Abend trainieren muss gehen
/** Abgehakte Punkte einer Liste. Haken verfallen 36 Stunden nach dem letzten Antippen. */
export function gepackt(stand, liste, jetzt = Date.now()) {
  const s = stand?.[liste.id]; return new Set(s && jetzt - s.am < FRISCH ? s.punkte.filter((p) => liste.punkte.includes(p)) : []);
}
/** Ein Punkt je Zeile, ohne Leerzeilen und Doppelte. */
export const lesePunkte = (text) => [...new Set(text.split('\n').map((z) => z.trim().replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean))].slice(0, 60);

// ---------- Kurzprogramme ----------
const wechsel = (p) => p.wechsel_sek ?? 10;
/** Gesamtdauer in Sekunden, mit der Wechselzeit vor jeder Übung. */
export const kurzDauer = (p) => p.schritte.reduce((n, s) => n + s.sek + wechsel(p), 0);
/** Gleiche Dauer je Übung für eine Gesamtzeit, oder null, wenn das nicht sinnvoll aufgeht. */
export function verteile(anzahl, minuten, wechselSek = 10) {
  const s = Math.floor((minuten * 60) / anzahl) - wechselSek; return anzahl > 0 && s >= 15 && s <= 300 ? s : null;
}
/** Zeitabschnitte des geführten Ablaufs: bereit machen, dann üben. Übungen je Seite werden halbiert. */
export const abschnitte = (p) => p.schritte.flatMap((s, nr) => [...(wechsel(p) > 0 ? [{ nr, art: 'bereit', sek: wechsel(p) }] : []),
  ...(s.je_seite ? [{ nr, art: 'seite1', sek: s.sek / 2 }, { nr, art: 'seite2', sek: s.sek / 2 }] : [{ nr, art: 'los', sek: s.sek }])]);
export function pruefeSchritt(s) {
  if (!s.name) throw new Error('Gib der Übung einen Namen.');
  if (!Number.isInteger(s.sek) || s.sek < 10 || s.sek > 600) throw new Error(`${s.name}: Trage 10 bis 600 Sekunden ein.`);
}
export function pruefeKurz(p) {
  if (!p.name) throw new Error('Gib dem Kurzprogramm einen Namen.');
  if (!p.schritte.length) throw new Error('Füge mindestens eine Übung hinzu.');
  if (p.schritte.length > 30) throw new Error('Höchstens 30 Übungen.');
  p.schritte.forEach(pruefeSchritt);
}
