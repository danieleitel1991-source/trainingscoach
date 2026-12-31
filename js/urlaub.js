// Zwei Ganzkörpertrainings ohne Geräte für unterwegs. Sie stehen neben der Reihenfolge A, B, C und verschieben sie nie.
import * as db from './db.js';
import * as L from './logik.js';
import { h, D, knopf, melde, lebt, starte } from './app.js';
import { symbol } from './aktiv.js';
import { VORRAT, umstellen } from './zeit.js';

// [Übung, Sätze, von, bis, Pause]. Bei Übungen auf Zeit sind von und bis Sekunden.
export const VORLAGEN = [
  { id: 'urlaub:1', name: 'Urlaub 1', position: 201, uebungen: [['Liegestütze', 3, 8, 20, 60], ['Ausfallschritt rückwärts', 3, 8, 12, 60], ['Handtuchrudern halten', 3, 20, 40, 45], ['Glute Bridge', 3, 12, 20, 45], ['Seitstütz', 2, 20, 40, 45], ['Käfer', 2, 8, 12, 45]] },
  { id: 'urlaub:2', name: 'Urlaub 2', position: 202, uebungen: [['Schulter-Liegestütze', 3, 6, 12, 60], ['Wandsitz', 3, 30, 60, 60], ['W-Heben in Bauchlage', 3, 10, 15, 45], ['Enge Liegestütze', 2, 8, 15, 60], ['Schulterbrücke halten', 2, 30, 60, 45], ['Wadenheben im Stehen', 2, 15, 25, 45], ['Plank', 2, 30, 60, 45]] },
];
const STAND = '2026-12-31T00:00:00.000Z'; // festes altes Datum: Ein Backup mit deinen Änderungen gewinnt immer
const gleich = (name) => (u) => (name === 'Plank' ? /^(planks?|planke|unterarmstütz)$/i.test(u.name.trim()) : u.name.toLowerCase() === name.toLowerCase());

/** Datensätze, die noch fehlen. Gelöschte Trainings kommen nicht wieder. */
export function fehlende(D) {
  if (!D.plaene.length) return null; // App ist noch leer
  const t = { uebungen: [], plaene: [], plan_uebungen: [] }, z = { erstellt_am: STAND, geaendert_am: STAND, geloescht: false };
  for (const v of VORLAGEN) {
    if (D.plaene.some((p) => p.id === v.id)) continue;
    t.plaene.push({ ...z, id: v.id, name: v.name, art: 'urlaub', aktiv: false, position: v.position });
    v.uebungen.forEach(([name, saetze, wdh_von, wdh_bis, pause_sek], i) => {
      let u = [...lebt(D.uebungen), ...t.uebungen].find(gleich(name));
      if (u?.status === 'gesperrt') return;
      if (!u) { const w = VORRAT.find((x) => x.name === name); u = { ...z, id: `urlaub-uebung:${name}`, geraet: 'Körpergewicht', gewichtsart: 'koerpergewicht', schritt: 2.5, alternativen: [], status: 'aktiv', einseitig: false, ...(w || { name, muskelgruppe: name === 'Liegestütze' ? 'Brust' : 'Gesäß', hinweis: '' }) }; t.uebungen.push(u); }
      t.plan_uebungen.push({ ...z, id: `${v.id}:${i + 1}`, plan: v.id, uebung: u.id, reihenfolge: i + 1, saetze, wdh_von, wdh_bis, pause_sek, startgewicht: null, zielgewicht: null, vorgabe: null });
    });
  }
  return t.plaene.length ? t : null;
}
export async function einrichten() { const t = fehlende(D); return t ? db.uebernehme({ format: L.FORMAT, version: L.DATENVERSION, tabellen: t }, true) : 0; }

export const urlaubsPlaene = () => lebt(D.plaene).filter((p) => p.art === 'urlaub').sort((a, b) => a.position - b.position);
const eintraege = (p) => lebt(D.plan_uebungen).filter((e) => e.plan === p.id), uebung = (id) => D.uebungen.find((u) => u.id === id);
export const dauer = (p) => L.dauerSchaetzung(eintraege(p).map((e) => ({ ...e, u: uebung(e.uebung) })));

async function los(p) {
  if (lebt(D.trainings).some((t) => t.status === 'laeuft')) throw new Error('Es läuft schon ein Training.');
  // Eine schon vorhandene Plank kann noch Wiederholungen zählen. Dann zuerst umstellen, sonst passt das Ziel nicht.
  const alt = eintraege(p).map((e) => uebung(e.uebung)).find((u) => u && gleich('Plank')(u) && !L.istZeit(u));
  if (alt) { umstellen(alt); return melde(`${alt.name} zählt noch Wiederholungen. Stelle sie um und starte dann.`, null, 7000); }
  await starte(p);
}
/** Karte auf der Startseite. */
export function urlaubsKarte() {
  const l = urlaubsPlaene(); if (!l.length) return null;
  return h('section', { class: 'karte vorher', 'data-pos': 4 }, h('h2', {}, 'Im Urlaub'),
    l.map((p) => h('div', {}, knopf([symbol('start'), h('span', {}, h('strong', {}, p.name), h('small', {}, `Ganzer Körper, ${eintraege(p).length} Übungen, etwa ${dauer(p)} min`))], () => los(p), 'vzeile start'))));
}
