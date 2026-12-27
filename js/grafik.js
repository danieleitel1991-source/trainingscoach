// Zeichnungen: Fortschrittsring, Muskelkarte, Wochenbalken, Kalender, Konfetti. Rechnen tut auswertung.js.
import { h } from './app.js';
import { svg } from './aktiv.js';

/** Ring, der sich bis zum Anteil (0 bis 1) füllt. In der Mitte eine große Zahl mit Unterzeile. */
export function ring(anteil, gross, klein) {
  const R = 52, U = 2 * Math.PI * R, a = Math.max(0, Math.min(1, anteil || 0));
  const bild = svg(`<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="spur0" cx="60" cy="60" r="${R}"/><circle class="bogen${a >= 1 ? ' voll' : ''}" cx="60" cy="60" r="${R}" stroke-dasharray="${U.toFixed(1)}" stroke-dashoffset="${(U * (1 - a)).toFixed(1)}" transform="rotate(-90 60 60)"/></svg>`);
  bild.style.setProperty('--u', U.toFixed(1));
  return h('div', { class: 'ring', role: 'img', 'aria-label': `${gross} ${klein}` }, bild, h('div', { class: 'mitte' }, h('strong', {}, gross), h('span', {}, klein)));
}

// Halbe Figur, rechte Seite. Die linke entsteht gespiegelt. [Muskel oder null, Form]
const R = (x, y, b, hh, r) => `<rect x="${x}" y="${y}" width="${b}" height="${hh}" rx="${r}"/>`, P = (d) => `<path d="${d}"/>`;
const KOPF = '<ellipse cx="0" cy="19" rx="11" ry="13"/><path d="M-5 31H5V41H-5Z"/>';
const ARM = [[null, P('M35 112H44L43 146H38Z')], [null, '<circle cx="40.5" cy="153" r="5"/>']];
const BEIN = [[null, '<ellipse cx="18" cy="214" rx="6" ry="5.5"/>'], [null, P('M13 270H23Q28 278 22 279H13Z')]];
const VORN = [
  [null, P('M6 39L22 46H6Z')], ['Schulter', P('M24 53Q24 48 33 48V72Q24 72 24 67Z')], ['Seitliche Schulter', P('M36 48Q46 50 46 61Q46 70 36 72Z')],
  ['Brust', P('M2 51H19Q22 51 22 55V71Q22 80 12 80H6Q2 80 2 76Z')], ['Bizeps', P('M34 76Q46 76 45 90L43 108H36L33 90Z')],
  ['Bauch', R(2, 85, 12, 11, 3.5)], ['Bauch', R(2, 99, 12, 11, 3.5)], ['Bauch', R(2, 113, 11, 12, 3.5)], [null, P('M17 85H25L21 125H17Z')], [null, P('M2 130H21L26 141H2Z')],
  ['Quadrizeps', P('M10 145H27Q30 160 28 175L25 205H13Q8 180 10 145Z')], ['Adduktoren', P('M1 145H6V180L1 168Z')], ['Waden', P('M11 223H25L22 266H15Z')], ...ARM, ...BEIN];
const HINTEN = [
  ['Hintere Schulter', P('M25 51Q46 48 46 61Q46 71 36 72H25Z')], ['Latissimus', P('M11 82L23 77L25 96L18 114H3V98Z')], ['Trizeps', P('M34 76Q46 76 45 90L43 108H36L33 90Z')],
  ['Seitliches Gesäß', P('M2 132H21L25 141H2Z')], ['Gesäß', P('M2 145H26Q30 160 26 172Q14 178 2 172Z')], ['Beinbeuger', P('M11 180H27L25 207H13Z')],
  ['Waden', P('M10 223Q18 218 26 223Q28 240 22 264H15Q8 240 10 223Z')], ...ARM, ...BEIN];
const MITTE_HINTEN = [['Rücken', P('M0 41L7 44L22 50L9 76L0 96L-9 76L-22 50L-7 44Z')], ['Unterer Rücken', P('M-17 118H17L14 129H-14Z')]];
const stufe = (n) => (!n ? 0 : n < 4 ? 1 : n < 8 ? 2 : 3);

/** Körper von vorn und hinten. stand: { Muskel: Sätze }. beiTipp(muskel, saetze) bei Antippen. */
export function muskelkarte(stand, beiTipp) {
  const form = ([m, f]) => (m ? `<g class="m s${stufe(stand[m])}" data-m="${m}">${f}</g>` : `<g class="k">${f}</g>`);
  const figur = (x, seite, mitte = []) => `<g transform="translate(${x} 0)"><g class="k">${KOPF}</g>${mitte.map(form).join('')}<g>${seite.map(form).join('')}</g><g transform="scale(-1 1)">${seite.map(form).join('')}</g></g>`;
  const bild = svg(`<svg class="muskelkarte" viewBox="0 0 220 284" role="img">${figur(56, VORN)}${figur(164, HINTEN, MITTE_HINTEN)}</svg>`);
  const namen = Object.entries(stand).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${n}`);
  bild.setAttribute('aria-label', namen.length ? `Trainierte Muskeln, Sätze: ${namen.join(', ')}` : 'Noch keine Muskeln trainiert');
  if (beiTipp) bild.addEventListener('click', (ev) => { const g = ev.target.closest('[data-m]'); if (g) beiTipp(g.dataset.m, stand[g.dataset.m] || 0); });
  return bild;
}

/** Balken je Woche. wochen: [{ kg, einheiten, zurueck }] */
export function wochenBalken(wochen, text) {
  const max = Math.max(1, ...wochen.map((w) => w.kg));
  return h('ol', { class: 'balkenreihe', role: 'img', 'aria-label': text }, wochen.map((w) => h('li', { class: w.zurueck === 0 && 'jetzt' },
    h('i', { style: `height:${Math.max(w.kg ? 4 : 0, (w.kg / max) * 100)}%` }), h('span', {}, w.zurueck === 0 ? 'jetzt' : `−${w.zurueck}`))));
}

/** Kästchen je Tag, eine Spalte je Woche. */
export function kalenderBild(wochen, text) {
  return h('div', { class: 'kalender', role: 'img', 'aria-label': text }, wochen.map((w) => h('div', {}, w.map((t) => h('i', { class: [t.zurueck < 0 && 'kommt', t.kraft > 0 && 'kraft', !t.kraft && t.aktiv > 0 && 'aktiv', t.zurueck === 0 && 'heute'].filter(Boolean).join(' ') })))));
}

const BUNT = ['#f6c021', '#36cf95', '#74a4ff', '#ff6f73', '#fff'];
/** Bunte Schnipsel, die einmal aus der Mitte fliegen. Rein dekorativ. */
export function konfetti(n = 18) {
  return h('div', { class: 'konfetti', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => { const w = (i / n) * 2 * Math.PI + (i % 3) * 0.4, weit = 70 + (i * 37) % 80;
    return h('i', { style: `--x:${Math.round(Math.cos(w) * weit)}px;--y:${Math.round(Math.sin(w) * weit * 0.7 - 30)}px;--d:${(i * 53) % 360}deg;background:${BUNT[i % BUNT.length]};animation-delay:${(i % 5) * 25}ms` }); }));
}

export const tonnen = (kg) => (kg < 1000 ? `${Math.round(kg)} kg` : `${(kg / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`);
