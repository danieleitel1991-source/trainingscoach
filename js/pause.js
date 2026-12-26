// Pausenuhr mit Ton und Vibration, dazu das Anlassen des Bildschirms während des Trainings.
const STANDARD = { ton: true, vibration: true, wach: true };
let an = STANDARD, bis = 0, dauer = 1, gemeldet = true, ctx = null, geplant = [], sperre = null, ruheUhr;

export const einstellen = (e) => { an = { ...STANDARD, ...e }; };
export const einstellung = () => an;
export const rest = () => (bis ? Math.ceil((bis - Date.now()) / 1000) : null);

function stille() { for (const o of geplant) try { o.stop(); } catch { /* schon vorbei */ } geplant = []; }
/** Der Ton wird vorab eingeplant. So hängt er nicht davon ab, ob die Seite gerade gezeichnet wird. */
function planeTon(sek) {
  stille(); if (!an.ton || sek < 0) return;
  try {
    ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => {});
    for (const [d, hz, lang] of [[0, 784, 0.16], [0.24, 784, 0.16], [0.48, 1175, 0.42]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + sek + d;
      o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.015); g.gain.setValueAtTime(0.6, t + lang - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + lang);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + lang + 0.02); geplant.push(o);
    }
  } catch (e) { console.error(e); }
}
const ruettle = () => { if (an.vibration) navigator.vibrate?.([220, 120, 220, 120, 500]); };

/** ende: Zeitpunkt in Millisekunden. */
export function starte(sek, ende = Date.now() + sek * 1000) {
  if (ende <= Date.now()) return stopp();
  dauer = sek; bis = ende; gemeldet = false; planeTon((bis - Date.now()) / 1000); male();
}
export function stopp() { bis = 0; gemeldet = true; stille(); male(); }
function schiebe(sek) { const neu = Math.max(Date.now(), bis + sek * 1000); if (neu <= Date.now()) return stopp(); dauer = Math.max(5, dauer + sek); bis = neu; gemeldet = false; planeTon((bis - Date.now()) / 1000); male(); }
export function probe() { if (!an.ton && !an.vibration) throw new Error('Ton und Vibration sind beide ausgeschaltet.'); planeTon(0); ruettle(); }

export function uhr(h) {
  return h('div', { class: 'uhr', id: 'uhr', hidden: true }, h('div', { class: 'steuer' }, h('strong', { role: 'timer', 'aria-label': 'Pause' }), h('button', { type: 'button', onclick: () => schiebe(-15), 'aria-label': 'Pause um 15 Sekunden kürzen' }, '−15 s'), h('button', { type: 'button', onclick: () => schiebe(15), 'aria-label': 'Pause um 15 Sekunden verlängern' }, '+15 s'), h('button', { type: 'button', onclick: stopp, 'aria-label': 'Pause überspringen' }, 'Weiter')), h('div', { class: 'balken' }, h('span')));
}
export function male() {
  const r = rest();
  if (!gemeldet && r != null && r <= 0) { gemeldet = true; if (r > -3) ruettle(); }
  const f = document.getElementById('uhr'); if (!f) return;
  f.hidden = r == null || r < -30; if (f.hidden) return;
  f.classList.toggle('vorbei', r <= 0);
  f.querySelector('strong').textContent = r > 0 ? `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}` : 'Pause vorbei';
  f.querySelector('.balken span').style.width = `${Math.max(0, Math.min(100, (r / dauer) * 100))}%`;
}
setInterval(male, 250);

// ---------- Bildschirm ----------
let soll = false;
const WARTE = 15 * 60000; // ohne Berührung darf der Bildschirm nach 15 Minuten wieder ausgehen
async function hole() {
  clearTimeout(ruheUhr); if (!soll || document.hidden) return;
  ruheUhr = setTimeout(lass, WARTE);
  if (!sperre) try { const s = await navigator.wakeLock?.request('screen'); if (!soll) return s?.release(); sperre = s || null; s?.addEventListener('release', () => { if (sperre === s) sperre = null; }); } catch { sperre = null; }
}
function lass() { clearTimeout(ruheUhr); sperre?.release().catch(() => {}); sperre = null; }
export function wach(ja) { const neu = ja && an.wach; if (neu === soll) return; soll = neu; if (soll) hole(); else lass(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { male(); hole(); } });
document.addEventListener('pointerdown', () => { if (soll) hole(); }, { passive: true });
