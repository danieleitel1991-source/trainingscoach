// Pausenuhr mit Ton und Vibration, dazu das Anlassen des Bildschirms während des Trainings.
const STANDARD = { ton: true, vibration: true, wach: true, aufwaermen: true };
let an = STANDARD, bis = 0, dauer = 1, gemeldet = true, ctx = null, geplant = [], sperre = null, ruheUhr;

export const einstellen = (e) => { an = { ...STANDARD, ...e }; };
export const einstellung = () => an;
export const rest = () => (bis ? Math.ceil((bis - Date.now()) / 1000) : null);

function stille() { for (const o of geplant) try { o.stop(); } catch { /* schon vorbei */ } geplant = []; }
/** sek: ein Zeitpunkt oder mehrere. Der Ton wird vorab eingeplant. So hängt er nicht davon ab, ob die Seite gerade gezeichnet wird. */
function planeTon(sek) {
  const wann = [sek].flat().filter((s) => s >= 0); stille(); if (!an.ton || !wann.length) return;
  try {
    ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => {});
    for (const start of wann) for (const [d, hz, lang] of [[0, 784, 0.16], [0.24, 784, 0.16], [0.48, 1175, 0.42]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + start + d;
      o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.015); g.gain.setValueAtTime(0.6, t + lang - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + lang);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + lang + 0.02); geplant.push(o);
    }
  } catch (e) { console.error(e); }
}
export const ruettle = () => { if (an.vibration) navigator.vibrate?.([220, 120, 220, 120, 500]); };

/** ende: Zeitpunkt in Millisekunden. */
export function starte(sek, ende = Date.now() + sek * 1000) {
  if (ende <= Date.now()) return stopp();
  dauer = sek; bis = ende; gemeldet = false; planeTon((bis - Date.now()) / 1000); male();
}
/** Nur der Ton nach sek Sekunden (auch mehrere), ohne Pausenuhr. Für Kurzprogramme und die Stoppuhr. */
export function signal(sek) { bis = 0; gemeldet = true; planeTon(sek); }
export function stopp() { bis = 0; gemeldet = true; stille(); male(); }
function schiebe(sek) { const neu = Math.max(Date.now(), bis + sek * 1000); if (neu <= Date.now()) return stopp(); dauer = Math.max(5, dauer + sek); bis = neu; gemeldet = false; planeTon((bis - Date.now()) / 1000); male(); }
export function probe() { if (!an.ton && !an.vibration) throw new Error('Ton und Vibration sind beide ausgeschaltet.'); planeTon(0); ruettle(); }

const UMFANG = 2 * Math.PI * 52;
export function uhr(h) {
  const kreis = h('div', { class: 'zeitring' }); // innerHTML, weil h() keine SVG-Elemente anlegt
  kreis.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="spur0" cx="60" cy="60" r="52"/><circle class="bogen" cx="60" cy="60" r="52" stroke-dasharray="${UMFANG.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>`;
  kreis.append(h('strong', { role: 'timer', 'aria-label': 'Pause' }));
  return h('div', { class: 'uhr', id: 'uhr', hidden: true }, kreis, h('div', { class: 'steuer' }, h('button', { type: 'button', onclick: () => schiebe(-15), 'aria-label': 'Pause um 15 Sekunden kürzen' }, '−15 s'), h('button', { type: 'button', onclick: () => schiebe(15), 'aria-label': 'Pause um 15 Sekunden verlängern' }, '+15 s'), h('button', { type: 'button', class: 'weiter', onclick: stopp, 'aria-label': 'Pause überspringen' }, 'Weiter')));
}
export function male() {
  const r = rest();
  if (!gemeldet && r != null && r <= 0) { gemeldet = true; if (r > -3) ruettle(); }
  const f = document.getElementById('uhr'); if (!f) return;
  f.hidden = r == null || r < -30; if (f.hidden) return;
  f.classList.toggle('vorbei', r <= 0);
  f.querySelector('strong').textContent = r > 0 ? `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}` : 'Los';
  f.querySelector('.bogen').setAttribute('stroke-dashoffset', (UMFANG * (1 - Math.max(0, Math.min(1, (bis - Date.now()) / 1000 / dauer)))).toFixed(1));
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
