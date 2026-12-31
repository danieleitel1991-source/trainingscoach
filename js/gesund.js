// Regeln für den Bereich Gesundheit. Ohne Bildschirm und Speicher, dadurch testbar. Keine Diagnosen, nur Ordnen und Vergleichen.
// Alles liegt in der Tabelle "einstellungen" (art: labor, tagescheck, phase, medikament, gesundthemen). So sichert das Google-Skript es ohne Änderung mit.
// Der Coach bekommt nichts davon: ki.js liest die Tabelle "einstellungen" nicht.
import { tageSeit, isoTag, kg } from './logik.js';

const lebt = (l) => (l || []).filter((x) => !x.geloescht);
const mittags = (tag) => new Date(`${tag}T12:00`);
const nach = (D, art) => lebt(D.einstellungen).filter((x) => x.art === art);
export const tagText = (tag) => mittags(tag).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
/** Abstand zweier Tage JJJJ-MM-TT, positiv wenn b später ist. */
export const abstand = (a, b) => tageSeit(mittags(a), mittags(b));
export const tagMinus = (tag, n) => { const d = mittags(tag); d.setDate(d.getDate() - n); return isoTag(d); };

// ---------- Tagescheck ----------
const STARK = ['Kein', 'Leicht', 'Mittel', 'Stark'];
export const THEMEN = {
  Verdauung: [{ feld: 'stuhl', name: 'Stuhlgänge', zahl: true }, { feld: 'blut', name: 'Blut im Stuhl', stufen: ['Kein', 'Etwas', 'Viel'] }, { feld: 'bauch', name: 'Bauchschmerz', stufen: STARK }, { feld: 'drang', name: 'Stuhldrang', stufen: STARK }],
  Gelenke: [{ feld: 'gelenke', name: 'Gelenkschmerz', stufen: STARK }],
  Kopf: [{ feld: 'kopf', name: 'Kopfschmerz', stufen: STARK }],
  Haut: [{ feld: 'haut', name: 'Hautbeschwerden', stufen: STARK }],
};
export const IMMER = [{ feld: 'befinden', name: 'Wie geht es dir?', stufen: ['Schlecht', 'Mittel', 'Gut'] }, { feld: 'fieber', name: 'Fieber', stufen: ['Nein', 'Ja'] }];
export const themen = (D) => nach(D, 'gesundthemen')[0]?.themen || null;
export const felder = (D) => [IMMER[0], ...(themen(D) || []).flatMap((t) => THEMEN[t] || []), IMMER[1]];
export const checks = (D) => nach(D, 'tagescheck').sort((a, b) => a.datum.localeCompare(b.datum));
export const checkVon = (D, tag) => checks(D).find((c) => c.datum === tag) || null;
const ALLEFELDER = [...IMMER, ...Object.values(THEMEN).flat()];
export const checkText = (werte) => ALLEFELDER.filter((f) => werte[f.feld] != null).map((f) => `${f.name.replace('Wie geht es dir?', 'Befinden')}: ${f.zahl ? werte[f.feld] : f.stufen[werte[f.feld]]}`).join(', ');

/** Zeichen, mit denen man nicht warten sollte. stufe 'notfall' oder 'praxis'. Vorsichtige Schwellen, keine Diagnose. */
export function warnung(w) {
  const vieleBlutige = w.stuhl >= 6 && w.blut > 0;
  if (w.fieber && (vieleBlutige || w.blut === 2 || w.bauch === 3)) return { stufe: 'notfall', text: 'Diese Kombination kann ein Notfall sein. Geh heute in eine Notaufnahme. Bei Kreislaufproblemen, Ohnmacht oder sehr starken Schmerzen ruf die 112 an.' };
  if (vieleBlutige || w.blut === 2 || w.bauch === 3) return { stufe: 'praxis', text: 'Ruf heute noch deine Arztpraxis an, außerhalb der Zeiten den Bereitschaftsdienst 116117. Kommen Fieber, Herzrasen, Schwindel oder starke Schwäche dazu, geh in eine Notaufnahme.' };
  if (w.fieber) return { stufe: 'praxis', text: 'Mit Fieber nicht trainieren. Nimmst du Medikamente, die das Immunsystem dämpfen, ruf heute deine Arztpraxis an.' };
  return null;
}

// ---------- Schübe und Medikamente ----------
export const phasen = (D) => nach(D, 'phase').sort((a, b) => b.von.localeCompare(a.von));
export const laufendePhase = (D, tag = isoTag()) => phasen(D).find((p) => p.von <= tag && (!p.bis || p.bis >= tag)) || null;
export const medikamente = (D) => nach(D, 'medikament').sort((a, b) => (a.bis ? 1 : 0) - (b.bis ? 1 : 0) || b.von.localeCompare(a.von));
export const spanne = (x) => (x.bis ? `${tagText(x.von)} bis ${tagText(x.bis)}` : `seit ${tagText(x.von)}`);
export function pruefeSpanne(von, bis, heute = isoTag()) {
  if (!von || von > heute) throw new Error('Wähle als Beginn heute oder einen früheren Tag.');
  if (bis && bis < von) throw new Error('Das Ende darf nicht vor dem Beginn liegen.');
  if (bis && bis > heute) throw new Error('Wähle als Ende heute oder einen früheren Tag, oder lass das Feld leer.');
}

/** Grund, heute nicht zu steigern, oder null. */
export function bremse(D, jetzt = new Date()) {
  const heute = isoTag(jetzt);
  if (laufendePhase(D, heute)) return 'Du hast einen laufenden Schub eingetragen.';
  for (const [tag, wann] of [[heute, 'Heute'], [tagMinus(heute, 1), 'Gestern']]) {
    const w = checkVon(D, tag)?.werte; if (!w) continue;
    const g = w.fieber ? 'Fieber' : w.blut > 0 ? 'Blut im Stuhl' : w.bauch >= 2 ? 'Bauchschmerz' : w.gelenke >= 2 ? 'Gelenkschmerz' : w.befinden === 0 ? 'schlechtes Befinden' : null;
    if (g) return `${wann} im Tagescheck: ${g}.`;
  }
  return null;
}

// ---------- Laborwerte ----------
const NAMEN = [['CRP', /^(hs-?)?crp\b|c-reaktives/i], ['Calprotectin (Stuhl)', /calprotectin|calprotektin/i], ['Hämoglobin', /^(hb|hgb)$|^h(ä|ae)moglobin$/i], ['ALT (GPT)', /\b(alt|alat|gpt)\b/i], ['AST (GOT)', /\b(ast|asat|got)\b/i], ['GGT', /\b(ggt|gamma-?gt|γ-?gt)\b/i],
  ['CK', /^ck\b(?!.?mb)|^(creatinkinase|kreatinkinase)$/i], ['LDH', /^ldh?\b/i], ['Leukozyten', /^leuko/i], ['Thrombozyten', /^thrombo(zyten)?$/i], ['Ferritin', /^ferritin/i], ['Kreatinin', /^(kreatinin|creatinin)(\s*\(?(serum|blut|im serum)\)?)?$/i], ['Albumin', /^albumin$/i], ['Vitamin D', /^vit(amin|\.)? ?d|25-oh/i], ['Vitamin B12', /^vit(amin|\.)? ?b ?12/i], ['BSG', /^bsg\b|blutsenkung/i]];
export const VORSCHLAEGE = NAMEN.map((x) => x[0]);
/** Gleiche Werte unter einem Namen, damit eine Kurve entsteht. Unbekanntes bleibt, wie es ist. */
export const einName = (n) => { const t = String(n).trim().replace(/\s+/g, ' ').slice(0, 60); return NAMEN.find(([, r]) => r.test(t))?.[0] || t; };
/** Diese Werte stammen auch aus dem Muskel und können nach Krafttraining mindestens 7 Tage erhöht sein (Pettersson u. a. 2008). */
const AUS_MUSKEL = ['ALT (GPT)', 'AST (GOT)', 'CK', 'LDH'];
export const vomMuskel = (name) => AUS_MUSKEL.includes(name);

/** Zahl aus einem Laborbericht. "1.250" ist nicht eindeutig (1250 oder 1,25) und wird deshalb abgelehnt. */
export function laborZahl(text) {
  const t = String(text ?? '').trim().replace(/\s/g, ''), m = /^([<>])?=?(\d+(?:[.,]\d+)?)$/.exec(t); if (!m) return null;
  if (/^\d{1,3}\.\d{3}$/.test(m[2]) && !m[2].startsWith('0')) throw new Error(`„${t}“ ist nicht eindeutig. Schreib ${m[2].replace('.', '')} oder ${m[2].replace('.', ',')}.`);
  return { vergleich: m[1] || '', zahl: Number(m[2].replace(',', '.')) };
}
export function leseDatum(t) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t) || (/^(\d{4})-(\d{2})-(\d{2})$/.exec(t) || []).slice().reverse(); const [j, mo, d] = m.length && /^\d{1,2}\./.test(t) ? [m[3], m[2], m[1]] : [m[2], m[1], m[0]];
  if (!j) return null; const iso = `${j}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, x = mittags(iso);
  return !Number.isNaN(+x) && isoTag(x) === iso ? iso : null;
}
export const messText = (w) => `${w.vergleich || ''}${kg(w.zahl)}${w.einheit ? ` ${w.einheit}` : ''}`;
export const refText = (w) => (w.von != null && w.bis != null ? `${kg(w.von)} bis ${kg(w.bis)}` : w.bis != null ? `bis ${kg(w.bis)}` : w.von != null ? `ab ${kg(w.von)}` : '');

/** Baut einen geprüften Laborwert. Gleicher Tag und gleicher Name ergeben denselben Eintrag, deshalb entsteht nichts doppelt. */
export function laborEintrag({ datum, name, wert, einheit = '', von = '', bis = '', notiz = '' }, heute = isoTag()) {
  if (!datum || datum > heute || datum < '1950-01-01') throw new Error('Das Datum fehlt oder liegt in der Zukunft.');
  if (!String(name || '').trim()) throw new Error('Der Name des Werts fehlt.');
  const w = laborZahl(wert); if (!w) throw new Error(`„${String(wert ?? '').trim() || 'leer'}“ ist keine Zahl.`);
  const grenze = (t) => { if (!String(t ?? '').trim()) return null; const g = laborZahl(t); if (!g) throw new Error(`Die Grenze „${t}“ ist keine Zahl.`); return g.zahl; };
  const n = einName(name), x = { art: 'labor', datum, name: n, ...w, einheit: String(einheit).trim().slice(0, 30), von: grenze(von), bis: grenze(bis), notiz: String(notiz).trim().slice(0, 300) };
  if (x.von != null && x.bis != null && x.von > x.bis) throw new Error('Die Untergrenze ist größer als die Obergrenze.');
  return { id: `labor:${datum}:${n.toLowerCase()}`, ...x, wert: `${n}: ${messText(x)}${refText(x) ? ` (Bereich ${refText(x)})` : ''}` };
}
/** Liest eine Liste, eine Zeile je Wert: Datum; Name; Wert; Einheit; Untergrenze; Obergrenze. Auch Tabellen mit | oder Tabulator. */
export function leseLabor(text, heute = isoTag()) {
  const gut = new Map(), fehler = [];
  for (const roh of String(text).split('\n')) {
    const z = roh.trim().replace(/^\|/, '').replace(/\|$/, ''); if (!z || /^[\s|:;-]+$/.test(z) || /^```/.test(z)) continue;
    const t = z.split(z.includes(';') ? ';' : z.includes('\t') ? '\t' : '|').map((x) => x.trim().replace(/^[-–]$/, '')); if (/^datum/i.test(t[0])) continue;
    try {
      if (t.length < 3) throw new Error('Es fehlen Angaben.');
      const datum = leseDatum(t[0]); if (!datum) throw new Error(`„${t[0]}“ ist kein vollständiges Datum.`);
      const e = laborEintrag({ datum, name: t[1], wert: t[2], einheit: t[3], von: t[4], bis: t[5] }, heute), da = gut.get(e.id);
      if (da && da.wert !== e.wert) throw new Error('Für diesen Tag steht der Wert schon mit einer anderen Zahl in der Liste.');
      gut.set(e.id, e);
    } catch (f) { fehler.push({ zeile: z.slice(0, 90), text: f.message }); }
  }
  return { eintraege: [...gut.values()], fehler };
}
/** Vergleich nur mit dem Bereich, den das Labor angegeben hat. */
export function lage(w) {
  if (w.von == null && w.bis == null) return null;
  if (w.bis != null && (w.zahl > w.bis || (w.vergleich === '>' && w.zahl >= w.bis))) return 'über';
  if (w.von != null && (w.zahl < w.von || (w.vergleich === '<' && w.zahl <= w.von))) return 'unter';
  return 'im';
}
export const LAGE = { über: 'über dem Laborbereich', unter: 'unter dem Laborbereich', im: 'im Laborbereich' };
/** Alle Werte je Name, neueste zuerst. */
export function laborVerlauf(D) {
  const m = new Map(); for (const w of nach(D, 'labor').sort((a, b) => b.datum.localeCompare(a.datum))) m.set(w.name, [...(m.get(w.name) || []), w]);
  const platz = (n) => { const i = VORSCHLAEGE.indexOf(n); return i < 0 ? 99 : i; };
  return [...m].map(([name, werte]) => ({ name, werte })).sort((a, b) => platz(a.name) - platz(b.name) || a.name.localeCompare(b.name, 'de'));
}
/** Krafttraining und harte Aktivitäten vom Tag der Blutabnahme bis 7 Tage davor, jüngste zuerst. */
export function belastungVor(D, datum, tage = 7) {
  const l = []; for (const t of lebt(D.trainings)) if (t.status === 'abgeschlossen') l.push({ tag: isoTag(new Date(t.beginn)), name: t.plan_name, saetze: lebt(D.saetze).filter((s) => s.training === t.id).length });
  for (const a of lebt(D.aktivitaeten)) if (a.anstrengung === 'Hart') l.push({ tag: a.datum, name: `${a.art} (hart)`, saetze: 0 });
  return l.map((x) => ({ ...x, vor: abstand(x.tag, datum) })).filter((x) => x.vor >= 0 && x.vor <= tage).sort((a, b) => a.vor - b.vor);
}
/** Vor dem ersten Eintrag in der App weiß sie nichts über Training. Dann darf nirgends "kein Training" stehen. */
export function erfasstAb(D) {
  const l = [...lebt(D.trainings).filter((t) => t.status === 'abgeschlossen').map((t) => isoTag(new Date(t.beginn))), ...lebt(D.aktivitaeten).map((a) => a.datum)].sort(); return l[0] || null;
}
export const belastungBekannt = (D, datum) => { const ab = erfasstAb(D); return !!ab && tagMinus(datum, 7) >= ab; };
export const vorText = (n) => (n === 0 ? 'am selben Tag' : n === 1 ? 'am Tag davor' : `${n} Tage davor`);
/** Hinweis zu einem Wert mit Belastung davor, sonst null. */
export function muskelHinweis(w, belastung) {
  return vomMuskel(w.name) && belastung.length ? 'Dieser Wert kann nach Krafttraining mindestens 7 Tage erhöht sein. Sag bei der Besprechung, dass du davor trainiert hast.' : null;
}

// ---------- Zeitachse und Muster ----------
export function zeitachse(D, tage, jetzt = new Date()) {
  const heute = isoTag(jetzt), l = Array.from({ length: tage }, (_, i) => ({ tag: tagMinus(heute, tage - 1 - i), check: null, kraft: [], aktiv: [], phase: null, labor: [] })), wo = new Map(l.map((x) => [x.tag, x]));
  for (const c of checks(D)) { const x = wo.get(c.datum); if (x) x.check = c.werte; }
  for (const t of lebt(D.trainings)) if (t.status === 'abgeschlossen') wo.get(isoTag(new Date(t.beginn)))?.kraft.push(t.plan_name);
  for (const a of lebt(D.aktivitaeten)) wo.get(a.datum)?.aktiv.push(a.art);
  for (const w of nach(D, 'labor')) wo.get(w.datum)?.labor.push(w);
  for (const x of l) x.phase = laufendePhase(D, x.tag);
  return l;
}
export const MIN_TAGE = 10;
/** Vergleicht Tage nach Krafttraining mit allen anderen. Schubtage zählen nicht mit. Erst ab je 10 Tagen, und nie als Beweis. */
export function muster(D, jetzt = new Date()) {
  const l = zeitachse(D, 180, jetzt), paare = l.map((x, i) => ({ x, danach: i > 0 && l[i - 1].kraft.length > 0 })).slice(1).filter(({ x }) => x.check && !x.phase);
  const mittel = (a) => a.reduce((n, v) => n + v, 0) / a.length, r = [];
  for (const f of felder(D).filter((y) => y.feld !== 'fieber')) {
    const w = (ja) => paare.filter((p) => p.danach === ja && p.x.check[f.feld] != null).map((p) => p.x.check[f.feld]), a = w(true), b = w(false);
    if (a.length < MIN_TAGE || b.length < MIN_TAGE) continue;
    const wert = f.zahl ? mittel : (y) => y.filter((v) => (f.feld === 'befinden' ? v === 0 : v > 0)).length / y.length;
    r.push({ feld: f.feld, name: f.feld === 'befinden' ? 'Tage mit schlechtem Befinden' : f.zahl ? `${f.name} am Tag` : `Tage mit ${f.name}`, anteil: !f.zahl, nach: wert(a), sonst: wert(b), nNach: a.length, nSonst: b.length });
  }
  return { tage: paare.length, nach: paare.filter((p) => p.danach).length, zeilen: r };
}

// ---------- Arztbericht ----------
export function bericht(D, monate, jetzt = new Date()) {
  const bis = isoTag(jetzt), a = mittags(bis); a.setMonth(a.getMonth() - monate); const von = isoTag(a), drin = (t) => t >= von && t <= bis, ueberlappt = (x) => x.von <= bis && (!x.bis || x.bis >= von);
  const c = checks(D).filter((x) => drin(x.datum)), je = new Map(); for (const x of c) je.set(x.datum.slice(0, 7), [...(je.get(x.datum.slice(0, 7)) || []), x.werte]);
  const verdauung = c.some((x) => x.werte.stuhl != null || x.werte.blut != null), zaehl = (l, f) => l.filter(f).length;
  const tr = lebt(D.trainings).filter((t) => t.status === 'abgeschlossen' && drin(isoTag(new Date(t.beginn))));
  return { von, bis, verdauung, phasen: phasen(D).filter(ueberlappt), medikamente: medikamente(D).filter(ueberlappt),
    monate: [...je].map(([m, l]) => { const s = l.map((w) => w.stuhl).filter((n) => n != null); return { monat: mittags(`${m}-01`).toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }), tage: l.length, stuhl: s.length ? Math.round((s.reduce((n, v) => n + v, 0) / s.length) * 10) / 10 : null, stuhlMax: s.length ? Math.max(...s) : null, blut: zaehl(l, (w) => w.blut > 0), schmerz: zaehl(l, (w) => w.bauch >= 2), fieber: zaehl(l, (w) => w.fieber > 0), schlecht: zaehl(l, (w) => w.befinden === 0) }; }),
    labor: laborVerlauf(D).map((x) => ({ ...x, werte: x.werte.filter((w) => drin(w.datum)).map((w) => ({ ...w, belastung: belastungVor(D, w.datum), bekannt: belastungBekannt(D, w.datum) })) })).filter((x) => x.werte.length),
    trainings: tr.length, jeWoche: Math.round((tr.length / Math.max(1, abstand(von, bis) / 7)) * 10) / 10,
    beschwerden: lebt(D.beschwerden).filter((b) => b.art !== 'Muskelkater' && drin(isoTag(new Date(b.zeitpunkt)))).sort((x, y) => y.zeitpunkt.localeCompare(x.zeitpunkt)).map((b) => `${tagText(isoTag(new Date(b.zeitpunkt)))}: ${b.region} ${b.staerke}/10`) };
}
export function berichtText(b) {
  const l = [`Gesundheitsverlauf ${tagText(b.von)} bis ${tagText(b.bis)} (selbst erfasst)`]; const teil = (t, z) => { if (z.length) l.push('', t, ...z); };
  teil('Schübe', b.phasen.map((p) => `${spanne(p)}${p.notiz ? `: ${p.notiz}` : ''}`)); teil('Medikamente', b.medikamente.map((m) => `${m.name}${m.dosis ? `, ${m.dosis}` : ''}, ${spanne(m)}`));
  teil('Tagescheck je Monat', b.monate.map((m) => `${m.monat}: ${m.tage} Tage erfasst${b.verdauung ? `, Stuhlgänge im Schnitt ${m.stuhl == null ? '–' : kg(m.stuhl)} (höchstens ${m.stuhlMax ?? '–'}), Blut an ${m.blut} Tagen, mittlerer oder starker Bauchschmerz an ${m.schmerz} Tagen` : ''}, Fieber an ${m.fieber} Tagen, schlechtes Befinden an ${m.schlecht} Tagen`));
  teil('Laborwerte', b.labor.flatMap((x) => x.werte.map((w) => `${tagText(w.datum)} ${x.name}: ${messText(w)}${refText(w) ? ` (Bereich ${refText(w)}, ${LAGE[lage(w)]})` : ''}${w.belastung[0] ? `, Training ${vorText(w.belastung[0].vor)}` : ''}`)));
  teil('Training', [`${b.trainings} Krafttrainings, im Schnitt ${kg(b.jeWoche)} je Woche`]); teil('Schmerzen am Bewegungsapparat', b.beschwerden);
  return l.join('\n');
}
