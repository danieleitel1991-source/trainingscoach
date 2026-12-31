// Reine Rechen- und Regellogik. Kein Zugriff auf Bildschirm oder Speicher, dadurch einzeln testbar.

export const TABELLEN = ['uebungen', 'plaene', 'plan_uebungen', 'trainings', 'saetze', 'beschwerden', 'einstellungen', 'aktivitaeten', 'koerperdaten'];
export const FORMAT = 'trainingscoach';
export const DATENVERSION = 3;

const lebt = (x) => x && !x.geloescht;

/** Nächste Einheit: folgt auf das zuletzt ABGESCHLOSSENE Training. Pausen und Abbrüche ändern nichts. */
export function naechsterPlan(plaene, trainings) {
  const aktiv = plaene.filter((p) => lebt(p) && p.aktiv).sort((a, b) => a.position - b.position);
  if (!aktiv.length) return null;
  const letztes = letztesTraining(trainings.filter((t) => t.plan)); // freies Training verschiebt die Reihenfolge nicht
  if (!letztes) return aktiv[0];
  const i = aktiv.findIndex((p) => p.id === letztes.plan);
  return aktiv[(i + 1) % aktiv.length];
}

export function letztesTraining(trainings) {
  return trainings.filter((t) => lebt(t) && t.status === 'abgeschlossen')
    .sort((a, b) => b.beginn.localeCompare(a.beginn))[0] || null;
}

/** Sätze der Übung aus der jüngsten früheren Einheit, sortiert nach Satznummer. */
export function letzteSaetze(uebungId, trainings, saetze, ohneTraining) {
  const zeit = new Map(trainings.filter((t) => lebt(t) && t.id !== ohneTraining).map((t) => [t.id, t.beginn]));
  const passend = saetze.filter((s) => lebt(s) && s.uebung === uebungId && zeit.has(s.training));
  if (!passend.length) return { datum: null, saetze: [] };
  const neu = passend.reduce((a, b) => (zeit.get(b.training) > zeit.get(a.training) ? b : a)).training;
  return { datum: zeit.get(neu), saetze: passend.filter((s) => s.training === neu).sort((a, b) => a.satz_nr - b.satz_nr) };
}

/** Bestätigte Gewichtsvorgabe des Coachs. Gilt, bis die Übung danach einmal trainiert wurde. */
export const gueltigeVorgabe = (eintrag, letztesDatum) => (eintrag.vorgabe && (!letztesDatum || eintrag.vorgabe.am > letztesDatum) ? eintrag.vorgabe.gewicht : null);

/** Vorausgefüllte Werte für den nächsten Satz. Nie eine automatische Steigerung, die schlägt auswertung.js nur vor. */
export function vorbelegung(eintrag, uebung, bisher, letzte, letztesDatum = null) {
  const nr = bisher.length + 1;
  const vorher = bisher[bisher.length - 1];
  const damals = letzte[nr - 1] || letzte[letzte.length - 1];
  const koerper = uebung.gewichtsart === 'koerpergewicht';
  const gewicht = vorher ? vorher.gewicht : gueltigeVorgabe(eintrag, letztesDatum) != null ? eintrag.vorgabe.gewicht : damals ? damals.gewicht : eintrag.startgewicht ?? (koerper ? 0 : null);
  let wdh = damals && damals.gewicht === gewicht ? damals.wdh : vorher?.wdh ?? eintrag.wdh_von;
  if (istZeit(uebung) && wdh < 5) wdh = eintrag.wdh_von; // alter Eintrag aus der Zeit vor dem Umstellen
  return { satz_nr: nr, gewicht, wdh };
}

export function schmerzHinweis(staerke) {
  if (!staerke) return null;
  if (staerke >= 4) return { stufe: 'stopp', text: 'Beende diese Übung für heute. Wähle eine Alternative oder überspringe sie.' };
  return { stufe: 'achtung', text: 'Heute nicht steigern. Wird es stärker, beende die Übung.' };
}

const tag = (iso) => { const d = new Date(iso); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
/** Datum am Ort des Handys als JJJJ-MM-TT. */
export const isoTag = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const tageSeit = (iso, jetzt = new Date()) => tag(jetzt) - tag(iso);

export function ruheHinweis(letztes, jetzt = new Date()) {
  if (!letztes) return null;
  return tageSeit(letztes.beginn, jetzt) < 2
    ? 'Dein letztes Training ist weniger als zwei Tage her. Jede Einheit trainiert den ganzen Körper, ein freier Tag dazwischen hilft.' : null;
}

/** Harte Aktivität von heute oder gestern. */
export function aktivHinweis(liste, jetzt = new Date()) {
  const a = liste.filter((x) => lebt(x) && x.anstrengung === 'Hart' && tageSeit(x.datum, jetzt) < 2).sort((x, y) => y.datum.localeCompare(x.datum))[0];
  return a ? `${tageSeit(a.datum, jetzt) < 1 ? 'Heute' : 'Gestern'} war ${a.art} hart. Trainiere leichter oder warte einen Tag, wenn du das noch spürst.` : null;
}

/** Montag bis Sonntag mit abgeschlossenen Trainings und Aktivitäten. */
export function woche(trainings, aktivitaeten, jetzt = new Date()) {
  const heute = (jetzt.getDay() + 6) % 7, tage = Array.from({ length: 7 }, () => ({ kraft: [], aktiv: [] }));
  const lege = (art, x, wann) => { const n = heute - tageSeit(wann, jetzt); if (n >= 0 && n <= heute) tage[n][art].push(x); };
  for (const t of trainings) if (lebt(t) && t.status === 'abgeschlossen') lege('kraft', t, t.beginn);
  for (const a of aktivitaeten) if (lebt(a)) lege('aktiv', a, a.datum);
  return { heute, tage };
}

/** Starke Beschwerden der letzten drei Tage. */
export function aktuelleBeschwerden(liste, jetzt = new Date()) {
  return liste.filter((b) => lebt(b) && b.staerke >= 4 && tageSeit(b.zeitpunkt, jetzt) <= 3)
    .sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt));
}

// ---------- Übungen auf Zeit ----------
/** Bei Übungen auf Zeit (messart 'zeit') stehen in wdh, wdh_von und wdh_bis Sekunden statt Wiederholungen. Eine Reserve-Stufe (rir) sind dann 5 Sekunden. */
export const istZeit = (u) => u?.messart === 'zeit';
export const ZEIT_SCHRITT = 5;
/** Üblicher Bereich für einen neuen Plan-Eintrag. */
export const bereich = (u) => (istZeit(u) ? { wdh_von: 30, wdh_bis: 60 } : { wdh_von: 8, wdh_bis: 12 });
/** Beim Tauschen: Bereich behalten, außer die Messart wechselt. Aus 8 bis 12 Wiederholungen dürfen nie 8 bis 12 Sekunden werden. */
export const bereichNachTausch = (alt, neu) => (istZeit(alt) === istZeit(neu) ? {} : bereich(neu));
export const menge = (n, u) => (istZeit(u) ? `${n} s` : `${n} Wdh.`);
/** Ein Satz als Text, z. B. "40 kg × 10" oder "45 s". */
export function satzKurz(s, u) {
  if (istZeit(u)) return s.gewicht ? `${gewichtText(s, u)}, ${s.wdh} s` : `${s.wdh} s`;
  return `${gewichtText(s, u)} × ${s.wdh}`;
}
/** Geschätzte Dauer in Minuten: 3 Sekunden je Wiederholung in der Mitte des Bereichs, dazu Pausen und 20 Sekunden Wechsel je Übung. */
export const dauerSchaetzung = (liste) => Math.round(liste.reduce((n, e) => n + 20 + e.saetze * (((e.wdh_von + e.wdh_bis) / 2) * (istZeit(e.u) ? 1 : 3) * (e.u?.einseitig ? 2 : 1) + (e.pause_sek || 0)), 0) / 60);
/** Prüft die Zahl eines Satzes: Wiederholungen oder Sekunden. */
export function pruefeMenge(n, u) {
  if (istZeit(u)) { if (!Number.isInteger(n) || n < 1 || n > 1800) throw new Error('Trage ganze Sekunden zwischen 1 und 1800 ein.'); return; }
  if (!Number.isInteger(n) || n < 1 || n > 200) throw new Error('Trage ganze Wiederholungen ein, mindestens 1.');
}

/** Deutsche Zahleneingabe. Liefert null bei ungültigem Text. */
export function zahl(text) {
  const t = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}
export const kg = (n) => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));

export function gewichtText(satz, uebung) {
  if (uebung.gewichtsart === 'koerpergewicht') return satz.gewicht ? `Körpergewicht + ${kg(satz.gewicht)} kg` : 'Körpergewicht';
  return `${kg(satz.gewicht)} kg${uebung.gewichtsart === 'je_hantel' ? ' je Hantel' : ''}`;
}

/** Neuerer Stand gewinnt. Rückgabe: nur die Datensätze, die übernommen werden müssen. */
export function zuUebernehmen(vorhanden, neu) {
  const alt = new Map(vorhanden.map((x) => [x.id, x]));
  return neu.filter((n) => !alt.has(n.id) || n.geaendert_am > alt.get(n.id).geaendert_am);
}

/** Prüft eine Datei, bevor irgendetwas gespeichert wird. */
export function pruefeDatei(d) {
  if (!d || d.format !== FORMAT || typeof d.tabellen !== 'object' || !d.tabellen) throw new Error('Das ist keine Trainingscoach-Datei.');
  if (d.version > DATENVERSION) throw new Error('Die Datei stammt aus einer neueren App-Version. Aktualisiere zuerst die App.');
  let n = 0;
  for (const [name, zeilen] of Object.entries(d.tabellen)) {
    if (!TABELLEN.includes(name)) throw new Error(`Unbekannte Tabelle: ${name}`);
    if (!Array.isArray(zeilen)) throw new Error(`Tabelle ${name} ist beschädigt.`);
    for (const z of zeilen) {
      if (!z || typeof z.id !== 'string' || typeof z.geaendert_am !== 'string') throw new Error(`Beschädigter Eintrag in ${name}.`);
      n++;
    }
  }
  return n;
}

// ---------- Plan bearbeiten ----------
const ganz = (n, von, bis) => Number.isInteger(n) && n >= von && n <= bis;

/** Prüft die Werte eines Plan-Eintrags. Wirft mit einem Satz, der sagt, was zu ändern ist. */
export function pruefeEintrag(e, u) {
  if (!ganz(e.saetze, 1, 10)) throw new Error('Trage 1 bis 10 Sätze ein.');
  if (istZeit(u)) { if (!ganz(e.wdh_von, 5, 600) || !ganz(e.wdh_bis, 5, 600)) throw new Error('Trage ganze Sekunden zwischen 5 und 600 ein.'); }
  else if (!ganz(e.wdh_von, 1, 100) || !ganz(e.wdh_bis, 1, 100)) throw new Error('Trage ganze Wiederholungen zwischen 1 und 100 ein.');
  if (e.wdh_bis < e.wdh_von) throw new Error('„Bis“ darf nicht kleiner sein als „von“.');
  if (!ganz(e.pause_sek, 0, 600)) throw new Error('Trage eine Pause zwischen 0 und 600 Sekunden ein.');
  if (e.startgewicht != null && !(e.startgewicht >= 0 && e.startgewicht <= 500)) throw new Error('Trage ein Startgewicht zwischen 0 und 500 kg ein oder lass das Feld leer.');
  return e;
}

/** Nummeriert lückenlos ab 1. Rückgabe: nur die Einträge, deren Platz sich ändert. */
export function ordne(liste) {
  return [...liste].sort((a, b) => a.reihenfolge - b.reihenfolge).map((e, i) => (e.reihenfolge === i + 1 ? null : { ...e, reihenfolge: i + 1 })).filter(Boolean);
}

/** Schiebt einen Eintrag um einen Platz (richtung -1 nach oben, 1 nach unten). Rückgabe: nur die geänderten Einträge. */
export function verschiebe(liste, id, richtung) {
  const l = [...liste].sort((a, b) => a.reihenfolge - b.reihenfolge), i = l.findIndex((e) => e.id === id), j = i + richtung;
  if (i < 0 || j < 0 || j >= l.length) return [];
  [l[i], l[j]] = [l[j], l[i]];
  return l.map((e, n) => (e.reihenfolge === n + 1 ? null : { ...e, reihenfolge: n + 1 })).filter(Boolean);
}

/** Satzzahl im laufenden Training: mindestens 1, nie weniger als schon gespeichert, höchstens 10. */
export const satzzahl = (wunsch, erledigt) => Math.min(10, Math.max(1, erledigt, wunsch));

export const pauseText = (sek) => `${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')}`;
