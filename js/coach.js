// Bereich "Coach": Chat mit der KI und Übernahme ihrer Vorschläge.
import * as db from './db.js';
import * as backup from './backup.js';
import * as K from './ki.js';
import { h, D, knopf, melde, dialog, zu, zeige, notfall } from './app.js';

let sendet = false, eingabe = '';
const merke = (l) => db.setzeMeta('coach', l.slice(-30));
const unten = () => scrollTo(0, document.body.scrollHeight);

export function coach() {
  const verlauf = D.coach || [];
  if (!D.backup) return [h('h1', {}, 'Coach'), h('p', {}, 'Der Coach läuft über dein Google-Skript. Verbinde zuerst unter „Mehr“ das Backup.')];
  const feld = h('textarea', { id: 'frage', rows: 2, 'aria-label': 'Nachricht an den Coach', placeholder: 'Schreib, was du ändern oder wissen willst', oninput: (e) => { eingabe = e.target.value; } });
  feld.value = eingabe;
  const vorschlaege = ['Ersetze eine Übung in Training A durch eine Maschine.', 'Erstelle ein Kurzprogramm für zuhause: 10 Übungen in 10 Minuten, Dehnen und Mobilität.', 'Wie sieht mein Training bisher aus?', 'Passt mein Plan zu meinen Beschwerden?'];
  const faellig = K.wocheFaellig(D, D.wochenfeedback);
  return [h('div', { class: 'reihe' }, h('h1', {}, 'Coach'), verlauf.length > 0 && knopf('Neu beginnen', async () => { await merke([]); await zeige(); }, 'schlicht')),
    knopf([h('strong', {}, 'Wochen-Feedback holen'), h('small', {}, faellig ? `Bereit für ${K.wochenDaten(D).zeitraum}` : D.wochenfeedback ? 'Zuletzt geholt: ' + new Date(D.wochenfeedback).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' }) : 'Rückblick auf die letzten 7 Tage mit Vorschlägen')], wochenFeedback, faellig ? 'wknopf ton' : 'wknopf', { disabled: sendet }),
    !verlauf.length && [h('p', {}, 'Beschreibe in eigenen Worten, was sich am Plan ändern soll. Du siehst jede Änderung, bevor sie gilt.'),
      h('div', { class: 'wahl' }, vorschlaege.map((v) => knopf(v, () => { eingabe = v; feld.value = v; feld.focus(); })))],
    h('div', { class: 'chat', 'aria-live': 'polite' }, verlauf.map((m, i) => blase(m, i, verlauf)), sendet && h('div', { class: 'blase ki wartet' }, 'Der Coach denkt nach …')),
    h('div', { class: 'schreiben' }, feld, knopf('Senden', senden, 'ton', { disabled: sendet })),
    h('p', { class: 'leise klein' }, 'Nachricht, Plan, Trainingswerte, Aktivitäten, Beschwerden und Notizen gehen an Google Gemini, dein Körpergewicht und der Bereich Gesundheit nicht. Die KI kann sich irren und ersetzt keinen ärztlichen Rat.')];
}

function blase(m, i, verlauf) {
  if (m.rolle === 'ich') return h('div', { class: 'blase ich' }, m.text);
  const abschnitt = (titel, l) => l?.length > 0 && [h('h2', {}, titel), h('ul', {}, l.map((x) => h('li', {}, x)))];
  const setze = async (neu) => { const l = [...verlauf]; l[i] = { ...m, ...neu }; await merke(l); await zeige(); };
  let karte = null;
  if (m.aenderungen?.length) {
    const p = m.status === 'offen' ? K.pruefe(m.aenderungen, D) : { zeilen: m.zeilen || [], schreiben: [] };
    karte = h('div', { class: 'vorschlag' }, h('ul', { class: 'liste' }, p.zeilen.map((z) => h('li', { 'data-pos': z.plan, class: z.hinweis ? 'leise' : z.ok ? 'streifen' : 'abgelehnt' }, z.ok || z.hinweis ? z.text : `Nicht möglich: ${z.text}`))),
      m.status === 'offen' && p.schreiben.length > 0 && h('p', { class: 'leise klein' }, 'Noch nicht übernommen. Dein Plan ist unverändert.'),
      m.status === 'offen' && p.schreiben.length > 0 && h('div', { class: 'zeile' },
        knopf('Verwerfen', () => setze({ status: 'verworfen', zeilen: p.zeilen })),
        knopf('Übernehmen', async () => {
          const frisch = K.pruefe(m.aenderungen, D); await db.speichereAlle(frisch.schreiben);
          await setze({ status: 'uebernommen', zeilen: frisch.zeilen, zurueck: frisch.zurueck }); melde('Plan geändert. Gilt ab dem nächsten Training.');
        }, 'ton')),
      m.status === 'uebernommen' && h('div', { class: 'reihe' }, h('strong', {}, 'Übernommen'), i === verlauf.findLastIndex((x) => x.status === 'uebernommen') && knopf('Rückgängig', async () => { await db.speichereAlle(m.zurueck); await setze({ status: 'zurueck' }); melde('Plan ist wieder wie vorher.'); }, 'schlicht')),
      m.status === 'verworfen' && h('p', { class: 'leise' }, 'Verworfen'), m.status === 'zurueck' && h('p', { class: 'leise' }, 'Rückgängig gemacht'));
  }
  if (m.punkte) return h('div', { class: 'blase ki wfeed' }, h('p', { class: 'leise klein' }, `Deine Woche, ${m.woche}`), h('p', { class: 'kurz' }, m.kurz),
    abschnitt('Das lief gut', m.punkte.gut), abschnitt('Darauf achten', m.punkte.achten), abschnitt('Für die nächste Woche', m.punkte.naechste_woche), karte);
  return h('div', { class: 'blase ki' }, h('p', {}, m.text), karte);
}

async function senden(geprueft) {
  const text = eingabe.trim(); if (!text || sendet) return;
  if (text.length > 2000) throw new Error('Kürze die Nachricht auf höchstens 2000 Zeichen.');
  if (K.istWarnzeichen(text)) return notfall();
  if (geprueft !== true && K.istUnklar(text)) return dialog(h('h1', {}, 'Eine Frage zuerst'), h('p', {}, 'Ist der Kontrollverlust neu, oder hast du dazu Taubheit im Schritt, Schwäche in den Beinen, Probleme beim Wasserlassen oder starke Rückenschmerzen?'),
    h('div', { class: 'zeile' }, knopf('Ja', notfall), knopf('Nein, kenne ich', async () => { zu(); await senden(true); }, 'ton')));
  const vorher = D.coach || [];
  sendet = true; eingabe = ''; D.coach = [...vorher, { rolle: 'ich', text }]; await zeige(false); unten();
  try {
    const a = K.leseAntwort(await backup.frageKi(K.anfrage(D, vorher, text)));
    await merke([...vorher, { rolle: 'ich', text }, { rolle: 'ki', ...a, status: a.aenderungen.length ? 'offen' : '' }]);
  } catch (e) { eingabe = text; throw e; } finally { sendet = false; await zeige(); if (document.getElementById('frage')) unten(); }
}

/** Rückblick auf die letzten 7 Tage. Erscheint im Chat, Planänderungen wie immer nur nach Bestätigung. */
export async function wochenFeedback() {
  if (sendet) return;
  if (!D.backup) throw new Error('Der Coach läuft über dein Google-Skript. Verbinde zuerst unter „Mehr“ das Backup.');
  const w = K.wochenDaten(D), vorher = D.coach || [], frage = { rolle: 'ich', text: `Wochen-Feedback für ${w.zeitraum}` };
  if (!w.trainings) throw new Error('In den letzten 7 Tagen gibt es kein abgeschlossenes Training. Hol dir das Feedback nach deinem nächsten.');
  sendet = true; D.coach = [...vorher, frage]; await zeige(false); unten();
  try {
    const a = K.leseWoche(await backup.frageKi(K.wochenAnfrage(D)));
    await merke([...vorher, frage, { rolle: 'ki', ...a, woche: w.zeitraum, status: a.aenderungen.length ? 'offen' : '' }]);
    await db.setzeMeta('wochenfeedback', new Date().toISOString());
  } finally { sendet = false; await zeige(); if (document.getElementById('frage')) unten(); }
}
