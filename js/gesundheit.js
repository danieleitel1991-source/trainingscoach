// Bereich "Gesundheit": Tagescheck, Laborwerte, Schübe, Medikamente, Zeitachse und Arztbericht. Rechnen tut gesund.js.
import * as db from './db.js';
import * as L from './logik.js';
import * as G from './gesund.js';
import { h, D, knopf, melde, dialog, zu, chips, lebt, zeige, frage, steller, gehZu } from './app.js';
import { svg, symbol } from './aktiv.js';
import { kurve } from './fortschritt.js';

const TEILE = ['Heute', 'Labor', 'Verlauf', 'Bericht'];
let teil = 'Heute', tage = 28, wahlTag = null, monate = 6;
const merke = (x) => db.speichere('einstellungen', x);
const loesche = (x, titel, text) => frage(titel, text, 'Löschen', async () => { await merke({ ...x, geloescht: true }); await zeige(); });

/** Karte auf der Startseite. */
export function gesundKarte() {
  const da = G.checkVon(D, L.isoTag()), p = G.laufendePhase(D);
  return h('section', { class: 'karte vorher', 'data-pos': 4 }, h('h2', {}, 'Gesundheit'),
    G.themen(D) && h('button', { type: 'button', class: da ? 'vzeile fertig' : 'vzeile', onclick: () => tagescheck() }, symbol(da ? 'haken' : 'beschwerden'), h('span', {}, h('strong', {}, 'Tagescheck'), h('small', {}, da ? 'Heute eingetragen' : 'Dauert etwa 10 Sekunden'))),
    p && h('p', { class: 'klein leise' }, `Schub ${G.spanne(p)}. Die App schlägt keine Steigerung vor.`),
    knopf([symbol('fortschritt'), h('span', {}, h('strong', {}, G.themen(D) ? 'Labor, Verlauf und Bericht' : 'Einrichten'), h('small', {}, G.themen(D) ? 'Alles zu deiner Gesundheit' : 'Tagescheck, Laborwerte und Bericht für die Arztpraxis'))], () => gehZu('gesundheit'), 'vzeile'));
}
export function gesundSeite() {
  const zurueck = knopf('Zurück zu Heute', () => gehZu('heute'), 'schlicht zurueck');
  if (!G.themen(D)) return h('div', { 'data-pos': 4 }, zurueck, h('h1', {}, 'Gesundheit'), h('p', {}, 'Hier sammelst du Befinden, Laborwerte, Schübe und Medikamente und siehst sie zusammen mit deinem Training. Die App stellt keine Diagnose.'),
    h('p', { class: 'leise' }, 'Gespeichert wird auf dem Handy und, wenn das Backup verbunden ist, in deinem Google Sheet. Der Coach bekommt diese Daten nicht.'), knopf('Einrichten', themenWaehlen, 'haupt'));
  const wahl = chips(TEILE, () => teil, (w) => { teil = w || teil; zeige(false); }, 'Ansicht'); wahl.classList.add('reiter');
  return h('div', { 'data-pos': 4 }, zurueck, h('h1', {}, 'Gesundheit'), wahl, { Heute: heute, Labor: labor, Verlauf: verlauf, Bericht: berichtSeite }[teil]());
}
function themenWaehlen() {
  const x = new Set(G.themen(D) || []);
  dialog(h('h1', {}, 'Worauf möchtest du achten?'), h('p', { class: 'leise' }, 'Befinden und Fieber fragt der Tagescheck immer ab. Wähle dazu, was für dich wichtig ist.'),
    Object.entries(G.THEMEN).map(([n, f]) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: x.has(n), onchange: (ev) => { if (ev.target.checked) x.add(n); else x.delete(n); } }), h('span', {}, h('strong', {}, n), h('small', { class: 'leise block' }, f.map((y) => y.name).join(', '))))),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => { await merke({ id: 'gesund:themen', art: 'gesundthemen', themen: [...x], wert: [...x].join(', ') }); zu(); await zeige(); melde('Gespeichert.'); }, 'ton')));
}

// ---------- Heute ----------
function heute() {
  const da = G.checkVon(D, L.isoTag()), warn = da && G.warnung(da.werte), p = G.laufendePhase(D), alt = G.phasen(D), med = G.medikamente(D), letzte = G.checks(D).reverse().slice(0, 7);
  const spanneZeile = (x, text, f) => h('li', {}, h('button', { type: 'button', class: 'eintrag', onclick: f }, h('strong', {}, text), h('small', { class: 'leise block' }, [G.spanne(x), x.notiz].filter(Boolean).join(', '))));
  return [warn && h('div', { class: 'meldung stopp' }, h('p', {}, warn.text)),
    h('section', { class: 'karte' }, h('h2', {}, 'Tagescheck'), h('p', {}, da ? G.checkText(da.werte) : 'Für heute noch nichts eingetragen.'), knopf(da ? 'Ändern' : 'Jetzt eintragen', () => tagescheck(), da ? 'breit' : 'ton breit'),
      letzte.length > 0 && h('details', {}, h('summary', {}, 'Letzte Einträge'), h('ul', { class: 'liste' }, letzte.map((c) => h('li', {}, h('button', { type: 'button', class: 'eintrag', onclick: () => tagescheck(c.datum) }, h('strong', {}, G.tagText(c.datum)), h('small', { class: 'leise block' }, G.checkText(c.werte))))))),
      h('div', { class: 'zeile' }, knopf('Anderen Tag nachtragen', () => tagescheck(G.tagMinus(L.isoTag(), 1)), 'schlicht'), knopf('Fragen ändern', themenWaehlen, 'schlicht'))),
    h('section', { class: 'karte' }, h('h2', {}, 'Schübe'), p ? h('p', {}, `Läuft ${G.spanne(p)}. Die App schlägt keine Steigerung vor. Ob und wie du trainierst, klärst du mit deiner Arztpraxis.`) : h('p', { class: 'leise' }, 'Während eines Schubs schlägt die App keine Steigerung vor.'),
      p ? knopf('Schub ist vorbei', async () => { await merke({ ...p, bis: L.isoTag(), wert: `Schub ${G.spanne({ ...p, bis: L.isoTag() })}` }); await zeige(); melde('Eingetragen. Steig vorsichtig wieder ein.'); }, 'ton breit') : knopf('Schub eintragen', () => phase(), 'breit'),
      alt.length > 0 && h('ul', { class: 'liste' }, alt.map((x) => spanneZeile(x, 'Schub', () => phase(x))))),
    h('section', { class: 'karte' }, h('h2', {}, 'Medikamente'), h('p', { class: 'leise klein' }, 'Nur zum Merken und für den Bericht. Die App prüft keine Dosis und keine Wechselwirkungen.'),
      med.length > 0 && h('ul', { class: 'liste' }, med.map((m) => spanneZeile(m, `${m.name}${m.dosis ? `, ${m.dosis}` : ''}`, () => medikament(m)))), knopf('Medikament eintragen', () => medikament(), 'breit'))];
}
export function tagescheck(tag = L.isoTag()) {
  if (!G.themen(D)) return gehZu('gesundheit');
  const alt = G.checkVon(D, tag), x = { stuhl: null, ...alt?.werte }, frueher = G.checks(D).filter((c) => c.datum < tag && c.werte.stuhl != null).at(-1);
  const datum = h('input', { id: 'c-tag', type: 'date', value: tag, max: L.isoTag(), onchange: (ev) => { if (ev.target.value && ev.target.value <= L.isoTag()) tagescheck(ev.target.value); } }), notiz = h('input', { id: 'c-notiz', maxlength: 300, autocomplete: 'off', value: alt?.notiz || '' });
  dialog(h('div', { 'data-pos': 4 }, h('h1', {}, 'Tagescheck'), h('label', { for: 'c-tag' }, 'Tag'), datum,
    G.felder(D).map((f) => (f.zahl ? [steller(f.name, x, f.feld, 1, { id: `c-${f.feld}`, ganz: true, klein: true }), frueher && x[f.feld] == null && h('p', { class: 'leise klein' }, `Zuletzt ${frueher.werte[f.feld]}`)]
      : [h('label', {}, f.name), chips(f.stufen, () => f.stufen[x[f.feld]] ?? null, (w) => { x[f.feld] = w == null ? null : f.stufen.indexOf(w); }, f.name)])),
    h('label', { for: 'c-notiz' }, 'Notiz (freiwillig)'), notiz,
    alt && knopf('Eintrag löschen', () => loesche(alt, 'Tagescheck löschen?', G.tagText(tag)), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      const werte = Object.fromEntries(Object.entries(x).filter(([, w]) => w != null)); if (!Object.keys(werte).length) throw new Error('Tippe mindestens eine Antwort an.');
      if (werte.stuhl != null && !(Number.isInteger(werte.stuhl) && werte.stuhl <= 50)) throw new Error('Trage die Stuhlgänge als ganze Zahl ein.');
      await merke({ id: `gesund:${tag}`, art: 'tagescheck', datum: tag, werte, notiz: notiz.value.trim(), wert: G.checkText(werte) }); zu(); await zeige();
      const w = tag >= G.tagMinus(L.isoTag(), 1) && G.warnung(werte); if (w) return dialog(h('h1', {}, w.stufe === 'notfall' ? 'Lass das heute abklären' : 'Bitte nicht abwarten'), h('p', {}, w.text), h('div', { class: 'zeile' }, knopf('Verstanden', zu, 'ton')));
      melde(tag === L.isoTag() && G.bremse(D) ? 'Eingetragen. Die App schlägt heute keine Steigerung vor.' : 'Eingetragen.');
    }, 'ton'))));
}
const spanneFelder = (x) => [h('input', { id: 'g-von', type: 'date', max: L.isoTag(), value: x?.von || L.isoTag() }), h('input', { id: 'g-bis', type: 'date', max: L.isoTag(), value: x?.bis || '' })];
function phase(x) {
  const [von, bis] = spanneFelder(x), notiz = h('input', { id: 'g-notiz', maxlength: 300, autocomplete: 'off', value: x?.notiz || '', placeholder: 'z. B. Behandlung, möglicher Auslöser' });
  dialog(h('h1', {}, x ? 'Schub ändern' : 'Schub eintragen'), h('label', { for: 'g-von' }, 'Beginn'), von, h('label', { for: 'g-bis' }, 'Ende, leer heißt läuft noch'), bis, h('label', { for: 'g-notiz' }, 'Notiz (freiwillig)'), notiz,
    x && knopf('Löschen', () => loesche(x, 'Schub löschen?', G.spanne(x)), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => { G.pruefeSpanne(von.value, bis.value); const n = { ...(x || {}), art: 'phase', von: von.value, bis: bis.value || null, notiz: notiz.value.trim() }; await merke({ ...n, wert: `Schub ${G.spanne(n)}` }); zu(); await zeige(); melde('Gespeichert.'); }, 'ton')));
}
function medikament(x) {
  const [von, bis] = spanneFelder(x), name = h('input', { id: 'g-name', maxlength: 80, autocomplete: 'off', value: x?.name || '' }), dosis = h('input', { id: 'g-dosis', maxlength: 80, autocomplete: 'off', value: x?.dosis || '', placeholder: 'wie auf deinem Plan' }), notiz = h('input', { id: 'g-notiz', maxlength: 300, autocomplete: 'off', value: x?.notiz || '' });
  dialog(h('h1', {}, x ? 'Medikament ändern' : 'Medikament eintragen'), h('label', { for: 'g-name' }, 'Name'), name, h('label', { for: 'g-dosis' }, 'Dosis (freiwillig)'), dosis, h('label', { for: 'g-von' }, 'Beginn'), von, h('label', { for: 'g-bis' }, 'Ende, leer heißt läuft noch'), bis, h('label', { for: 'g-notiz' }, 'Notiz (freiwillig)'), notiz,
    h('p', { class: 'leise klein' }, 'Ändert sich die Dosis, beende den alten Eintrag und lege einen neuen an. Dann stimmt der Verlauf.'),
    x && knopf('Löschen', () => loesche(x, 'Medikament löschen?', x.name), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => { if (!name.value.trim()) throw new Error('Trage den Namen ein.'); G.pruefeSpanne(von.value, bis.value); const n = { ...(x || {}), art: 'medikament', name: name.value.trim(), dosis: dosis.value.trim(), von: von.value, bis: bis.value || null, notiz: notiz.value.trim() }; await merke({ ...n, wert: `${n.name}${n.dosis ? `, ${n.dosis}` : ''}, ${G.spanne(n)}` }); zu(); await zeige(); melde('Gespeichert.'); }, 'ton')));
}

// ---------- Labor ----------
const lageMarke = (w) => { const l = G.lage(w); return l && h('small', { class: `lage ${l === 'im' ? 'gut' : 'auffaellig'}` }, G.LAGE[l]); };
function labor() {
  const l = G.laborVerlauf(D);
  return [h('div', { class: 'zeile' }, knopf('Wert eintragen', () => laborwert(), 'ton'), knopf('Liste einfügen', einfuegen)),
    !l.length && h('p', { class: 'leise' }, 'Trage deine Werte aus dem Laborbericht ein. Ab zwei Werten entsteht eine Kurve. Dazu siehst du, ob du in den 7 Tagen davor trainiert hast.'),
    l.length > 0 && h('ul', { class: 'liste' }, l.map((x) => h('li', {}, h('button', { type: 'button', class: 'eintrag', onclick: () => einzeln(x.name) }, h('span', { class: 'reihe' }, h('strong', {}, x.name), h('span', { class: 'wert' }, G.messText(x.werte[0]))), h('span', { class: 'reihe klein leise' }, h('span', {}, `${G.tagText(x.werte[0].datum)}${x.werte.length > 1 ? `, ${x.werte.length} Werte` : ''}`), lageMarke(x.werte[0])))))),
    l.length > 0 && h('p', { class: 'leise klein' }, 'Verglichen wird nur mit dem Bereich aus deinem Laborbericht. Was ein Wert bedeutet, bespricht deine Arztpraxis mit dir.')];
}
function einzeln(name) {
  const w = G.laborVerlauf(D).find((x) => x.name === name)?.werte; if (!w) return zu();
  const einheit = w[0].einheit, gleich = w.filter((x) => x.einheit === einheit), p = [...gleich].reverse().map((x) => ({ t: +new Date(`${x.datum}T12:00`), y: x.zahl, text: G.messText(x) }));
  dialog(h('div', { 'data-pos': 4 }, h('h1', {}, name), p.length > 1 && kurve(p, `${name}, ${p.length} Werte`), gleich.length < w.length && h('p', { class: 'leise klein' }, `Die Kurve zeigt nur Werte in ${einheit || 'derselben Einheit'}.`),
    h('ul', { class: 'liste' }, w.map((x) => { const b = G.belastungVor(D, x.datum), m = G.muskelHinweis(x, b);
      return h('li', {}, h('div', { class: 'reihe' }, h('span', {}, G.tagText(x.datum)), h('strong', { class: 'wert' }, G.messText(x))), h('div', { class: 'reihe klein leise' }, h('span', {}, G.refText(x) ? `Laborbereich ${G.refText(x)}` : 'Kein Laborbereich eingetragen'), lageMarke(x)),
        h('p', { class: 'klein' }, b.length ? `Training davor: ${b.slice(0, 3).map((y) => `${y.name} ${G.vorText(y.vor)}`).join(', ')}.` : G.belastungBekannt(D, x.datum) ? 'In den 7 Tagen davor kein Training in der App.' : 'Training davor nicht erfasst.'), m && h('p', { class: 'klein muskelhinweis' }, m), x.notiz && h('p', { class: 'klein leise' }, x.notiz), knopf('Ändern', () => laborwert(x), 'schlicht')); })),
    h('div', { class: 'zeile unten' }, knopf('Schließen', zu))));
}
function laborwert(x, vorher) {
  const f = (id, wert, mehr = {}) => h('input', { id: `w-${id}`, autocomplete: 'off', value: wert ?? '', ...mehr }), datum = f('datum', x?.datum || vorher || L.isoTag(), { type: 'date', max: L.isoTag() }), name = f('name', x?.name, { list: 'w-namen', maxlength: 60, placeholder: 'z. B. CRP' }), wert = f('wert', x ? `${x.vergleich || ''}${L.kg(x.zahl)}` : '', { placeholder: 'z. B. 3,2 oder <0,6' }), einheit = f('einheit', x?.einheit, { placeholder: 'z. B. mg/l' }), von = f('von', x?.von == null ? '' : L.kg(x.von), { inputmode: 'decimal' }), bis = f('bis', x?.bis == null ? '' : L.kg(x.bis), { inputmode: 'decimal' }), notiz = f('notiz', x?.notiz);
  if (!x) name.addEventListener('change', () => { const alt = G.laborVerlauf(D).find((y) => y.name === G.einName(name.value))?.werte[0]; if (alt) { einheit.value ||= alt.einheit; if (!von.value && alt.von != null) von.value = L.kg(alt.von); if (!bis.value && alt.bis != null) bis.value = L.kg(alt.bis); } });
  const speichere = async () => { const e = G.laborEintrag({ datum: datum.value, name: name.value, wert: wert.value, einheit: einheit.value, von: von.value, bis: bis.value, notiz: notiz.value }), da = lebt(D.einstellungen).find((y) => y.id === e.id);
    if (da && da.id !== x?.id && da.wert !== e.wert) throw new Error(`${e.name} steht für diesen Tag schon mit ${G.messText(da)} da. Ändere den vorhandenen Eintrag.`);
    await db.speichereAlle([...(x && x.id !== e.id ? [['einstellungen', { ...x, geloescht: true }]] : []), ['einstellungen', e]]); await zeige(); return e; };
  dialog(h('div', { 'data-pos': 4 }, h('h1', {}, x ? 'Laborwert ändern' : 'Laborwert eintragen'), h('label', { for: 'w-datum' }, 'Tag der Blutabnahme oder Probe'), datum, h('label', { for: 'w-name' }, 'Wert'), name, h('datalist', { id: 'w-namen' }, [...new Set([...G.VORSCHLAEGE, ...G.laborVerlauf(D).map((y) => y.name)])].map((n) => h('option', { value: n }))),
    h('div', { class: 'paar' }, h('div', {}, h('label', { for: 'w-wert' }, 'Ergebnis'), wert), h('div', {}, h('label', { for: 'w-einheit' }, 'Einheit'), einheit)), h('div', { class: 'paar' }, h('div', {}, h('label', { for: 'w-von' }, 'Laborbereich von'), von), h('div', {}, h('label', { for: 'w-bis' }, 'bis'), bis)), h('label', { for: 'w-notiz' }, 'Notiz (freiwillig)'), notiz,
    x && knopf('Löschen', () => loesche(x, 'Laborwert löschen?', `${x.name} vom ${G.tagText(x.datum)}`), 'gefahr breit'),
    !x && knopf('Speichern und nächster Wert', async () => { const e = await speichere(); laborwert(null, e.datum); melde(`${e.name} gespeichert.`, null, 2000); }, 'breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => { await speichere(); zu(); melde('Gespeichert.'); }, 'ton'))));
}
const BITTE = 'Gib mir alle Laborwerte aus diesem Chat als einfache Liste, eine Zeile je Wert, in genau diesem Format:\nDatum (TT.MM.JJJJ); Name; Wert; Einheit; Untergrenze; Obergrenze\nÜbernimm nur Werte, die in meinen Berichten standen. Schätze und ergänze nichts. Fehlt eine Grenze oder Einheit, lass das Feld leer. Schreib Zahlen mit Komma und ohne Tausenderpunkt. Fehlt das genaue Datum, schreib statt des Datums ein Fragezeichen.';
async function kopiere(text, danach) { try { await navigator.clipboard.writeText(text); } catch { throw new Error('Kopieren hat nicht geklappt.'); } melde(danach); }
function einfuegen(text = '') {
  const feld = h('textarea', { id: 'w-liste', rows: 8, 'aria-label': 'Liste der Laborwerte', placeholder: '03.02.2025; CRP; 3,2; mg/l; ; 5' }); feld.value = typeof text === 'string' ? text : '';
  dialog(h('div', { 'data-pos': 4 }, h('h1', {}, 'Laborwerte einfügen'), h('p', {}, 'Stehen deine Werte in einem Chat mit einer KI? Kopiere diese Bitte, schick sie dort ab und füge die Antwort hier ein.'), knopf('Bitte an die KI kopieren', () => kopiere(BITTE, 'Kopiert. Füge sie im anderen Chat ein.'), 'breit'),
    h('label', { for: 'w-liste' }, 'Eine Zeile je Wert: Datum; Name; Wert; Einheit; von; bis'), feld, h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Prüfen', () => pruefen(feld.value), 'ton'))));
}
function pruefen(text) {
  const { eintraege: l, fehler } = G.leseLabor(text); if (!l.length && !fehler.length) throw new Error('Füge zuerst eine Liste ein.');
  const alt = new Map(lebt(D.einstellungen).map((x) => [x.id, x])), neu = l.filter((e) => alt.get(e.id)?.wert !== e.wert), wahl = new Set(neu.filter((e) => !alt.has(e.id)).map((e) => e.id));
  dialog(h('div', { 'data-pos': 4 }, h('h1', {}, 'Stimmt das?'), h('p', {}, 'Vergleiche jede Zeile mit deinem Laborbericht. Eine KI kann Zahlen verwechseln.'), l.length > neu.length && h('p', { class: 'leise klein' }, `${l.length - neu.length} Werte sind schon vorhanden.`),
    neu.map((e) => h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: wahl.has(e.id), onchange: (ev) => { if (ev.target.checked) wahl.add(e.id); else wahl.delete(e.id); } }), h('span', {}, `${G.tagText(e.datum)} ${e.wert}`, alt.has(e.id) && h('small', { class: 'block muskelhinweis' }, `Ersetzt ${G.messText(alt.get(e.id))}`)))),
    fehler.length > 0 && [h('h2', {}, 'Nicht übernommen'), h('ul', { class: 'liste' }, fehler.map((f) => h('li', {}, h('div', { class: 'klein' }, f.zeile), h('div', { class: 'klein muskelhinweis' }, f.text))))],
    h('div', { class: 'zeile unten' }, knopf('Zurück', () => einfuegen(text)), neu.length > 0 && knopf('Übernehmen', async () => { const n = neu.filter((e) => wahl.has(e.id)); if (!n.length) throw new Error('Wähle mindestens einen Wert.'); await db.speichereAlle(n.map((e) => ['einstellungen', e])); zu(); await zeige(); melde(`${n.length} Laborwerte übernommen.`); }, 'ton'))));
}

// ---------- Verlauf ----------
function verlauf() {
  const l = G.zeitachse(D, tage), balken = (G.themen(D) || []).includes('Verdauung') ? 'stuhl' : 'befinden', namen = { 28: '4 Wochen', 84: '12 Wochen', 365: '1 Jahr' }, m = G.muster(D);
  const wahl = chips(Object.values(namen), () => namen[tage], (w) => { if (w) { tage = Number(Object.keys(namen).find((k) => namen[k] === w)); wahlTag = null; zeige(false); } }, 'Zeitraum');
  const B = 350, X = (i) => 4 + (i / tage) * (B - 8), b = Math.max(0.8, (B - 8) / tage - (tage > 100 ? 0 : 1)), hoch = Math.max(balken === 'stuhl' ? 6 : 2, ...l.map((x) => x.check?.[balken] ?? 0)), mitte = (i) => X(i) + b / 2, r = tage > 100 ? 2 : 4;
  const bild = svg(`<svg class="kurve achse" viewBox="0 0 ${B} 190" role="img">${l.map((x, i) => [x.phase && `<rect class="schub" x="${X(i)}" y="0" width="${(B - 8) / tage + 0.4}" height="172"/>`, x.kraft.length && `<circle class="a-kraft" cx="${mitte(i)}" cy="14" r="${r}"/>`,
    x.check?.[balken] != null && `<rect class="a-balken" x="${X(i)}" y="${112 - (x.check[balken] / hoch) * 76 - 2}" width="${b}" height="${(x.check[balken] / hoch) * 76 + 2}"/>`, x.check?.blut > 0 && `<circle class="a-blut" cx="${mitte(i)}" cy="128" r="${r}"/>`, x.check?.bauch > 0 && `<rect class="a-schmerz" x="${X(i)}" y="${152 - x.check.bauch * 4}" width="${b}" height="${x.check.bauch * 4}"/>`, x.labor.length && `<path class="a-labor" d="M${mitte(i)} 158l5 9h-10z"/>`].filter(Boolean).join('')).join('')}<line class="lot" y1="0" y2="172"/><text x="4" y="186">${G.tagText(l[0].tag)}</text><text x="${B - 4}" y="186" text-anchor="end">heute</text></svg>`);
  bild.setAttribute('aria-label', `Zeitachse über ${namen[tage]} mit Training, Tagescheck, Schüben und Laborwerten`);
  const info = h('div', { class: 'taginfo', 'aria-live': 'polite' }), zeigeTag = (i) => { const x = l[i], lot = bild.querySelector('.lot'); wahlTag = x.tag; lot.setAttribute('x1', mitte(i)); lot.setAttribute('x2', mitte(i));
    info.replaceChildren(h('strong', {}, `${G.tagText(x.tag)}${x.phase ? ', Schub' : ''}`), h('p', { class: 'klein' }, [x.kraft.length && `Krafttraining: ${x.kraft.join(', ')}`, x.aktiv.length && `Aktivität: ${x.aktiv.join(', ')}`, x.check ? G.checkText(x.check) : 'Kein Tagescheck', ...x.labor.map((w) => w.wert)].filter(Boolean).join('. '))); };
  bild.addEventListener('pointerdown', (ev) => { const k = bild.getBoundingClientRect(); zeigeTag(Math.max(0, Math.min(tage - 1, Math.floor((((ev.clientX - k.left) / k.width) * B - 4) / ((B - 8) / tage))))); });
  zeigeTag(Math.max(0, wahlTag ? l.findIndex((x) => x.tag === wahlTag) : tage - 1));
  const zahl = (z, w) => (z.anteil ? `${Math.round(w * 100)} %` : w.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  return [wahl, h('section', { class: 'karte' }, bild, h('p', { class: 'leise klein legende achslegende' }, [['a-kraft', 'Krafttraining'], ['a-balken', balken === 'stuhl' ? 'Stuhlgänge' : 'Befinden'], balken === 'stuhl' && ['a-blut', 'Blut'], balken === 'stuhl' && ['a-schmerz', 'Bauchschmerz'], ['a-labor', 'Laborwert'], ['schub', 'Schub']].filter(Boolean).map(([k, n]) => h('span', {}, h('i', { class: k }), n))), info),
    h('section', { class: 'karte' }, h('h2', {}, 'Tag nach dem Krafttraining'), m.zeilen.length ? [h('p', { class: 'leise klein' }, `Vergleich über 6 Monate, ohne Schubtage: ${m.nach} Tage nach Training, ${m.tage - m.nach} andere.`), h('ul', { class: 'liste' }, m.zeilen.map((z) => h('li', {}, h('strong', {}, z.name), h('div', { class: 'reihe' }, h('span', {}, 'Nach Training'), h('span', { class: 'wert' }, zahl(z, z.nach))), h('div', { class: 'reihe' }, h('span', {}, 'Sonst'), h('span', { class: 'wert' }, zahl(z, z.sonst)))))), h('p', { class: 'leise klein' }, 'Ein Unterschied ist ein Hinweis, kein Beweis. An schlechten Tagen trainierst du vermutlich seltener, auch das verschiebt die Zahlen.')]
      : h('p', { class: 'leise' }, `Dafür braucht die App mindestens ${G.MIN_TAGE} Tageschecks nach Trainingstagen und ${G.MIN_TAGE} von anderen Tagen. Bisher sind es ${m.nach} und ${m.tage - m.nach}.`))];
}

// ---------- Bericht ----------
function berichtSeite() {
  const namen = { 3: '3 Monate', 6: '6 Monate', 12: '12 Monate' }, b = G.bericht(D, monate), tabelle = (kopf, zeilen) => h('div', { class: 'tabelle' }, h('table', {}, h('thead', {}, h('tr', {}, kopf.map((k) => h('th', {}, k)))), h('tbody', {}, zeilen.map((z) => h('tr', {}, z.map((x) => h('td', {}, String(x ?? '–'))))))));
  return [h('div', { class: 'nichtdrucken' }, chips(Object.values(namen), () => namen[monate], (w) => { if (w) { monate = Number(Object.keys(namen).find((k) => namen[k] === w)); zeige(false); } }, 'Zeitraum'),
      h('div', { class: 'zeile' }, knopf('Drucken oder als PDF', () => print(), 'ton'), knopf('Text teilen', async () => { const text = G.berichtText(b); if (!navigator.share) return kopiere(text, 'Bericht kopiert.'); try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') await kopiere(text, 'Bericht kopiert.'); } })), h('p', { class: 'leise klein' }, 'Der Bericht enthält Gesundheitsdaten. Gib ihn nur weiter, wem du ihn zeigen willst.')),
    h('article', { class: 'bericht' }, h('h2', {}, 'Gesundheitsverlauf'), h('p', {}, `${G.tagText(b.von)} bis ${G.tagText(b.bis)}, selbst erfasst`),
      h('h3', {}, 'Schübe'), b.phasen.length ? h('ul', {}, b.phasen.map((p) => h('li', {}, `${G.spanne(p)}${p.notiz ? `: ${p.notiz}` : ''}`))) : h('p', {}, 'Keine eingetragen'), h('h3', {}, 'Medikamente'), b.medikamente.length ? h('ul', {}, b.medikamente.map((m) => h('li', {}, `${m.name}${m.dosis ? `, ${m.dosis}` : ''}, ${G.spanne(m)}${m.notiz ? `, ${m.notiz}` : ''}`))) : h('p', {}, 'Keine eingetragen'),
      b.monate.length > 0 && [h('h3', {}, 'Tagescheck je Monat'), tabelle(['Monat', 'Tage erfasst', ...(b.verdauung ? ['Stuhlgänge Schnitt', 'höchstens', 'Tage mit Blut', 'Tage Bauchschmerz ab mittel'] : []), 'Tage Fieber', 'Tage schlecht'], b.monate.map((m) => [m.monat, m.tage, ...(b.verdauung ? [m.stuhl == null ? null : L.kg(m.stuhl), m.stuhlMax, m.blut, m.schmerz] : []), m.fieber, m.schlecht]))],
      b.labor.length > 0 && [h('h3', {}, 'Laborwerte'), tabelle(['Datum', 'Wert', 'Ergebnis', 'Laborbereich', 'Lage', 'Training davor'], b.labor.flatMap((x) => x.werte.map((w) => [G.tagText(w.datum), x.name, G.messText(w), G.refText(w) || null, { über: 'darüber', unter: 'darunter', im: 'im Bereich' }[G.lage(w)], w.belastung[0] ? G.vorText(w.belastung[0].vor) : w.bekannt ? 'keins in 7 Tagen' : 'nicht erfasst'])))],
      h('h3', {}, 'Training'), h('p', {}, `${b.trainings} Krafttrainings, im Schnitt ${L.kg(b.jeWoche)} je Woche`), b.beschwerden.length > 0 && [h('h3', {}, 'Schmerzen am Bewegungsapparat'), h('ul', {}, b.beschwerden.slice(0, 30).map((x) => h('li', {}, x)))])];
}
