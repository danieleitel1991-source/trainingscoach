// Bereich "Plan": Einheiten umbenennen, Übungen hinzufügen, ändern, tauschen, verschieben und entfernen.
import * as db from './db.js';
import * as L from './logik.js';
import { h, D, knopf, melde, dialog, zu, chips, lebt, zeige, frage, steller, heute } from './app.js';
import { symbol, uebungWaehlen } from './aktiv.js';
import { partner } from './regeln.js';
import { umstellen, MESSARTEN } from './zeit.js';
import { urlaubsPlaene, dauer } from './urlaub.js';
import { kurzPlaene, neuesProgramm, programme } from './kurz.js';

const plaene = () => lebt(D.plaene).filter((p) => p.aktiv).sort((a, b) => a.position - b.position);
const eintraege = (planId) => lebt(D.plan_uebungen).filter((e) => e.plan === planId).sort((a, b) => a.reihenfolge - b.reihenfolge);
const uebung = (id) => D.uebungen.find((u) => u.id === id) || { name: 'Unbekannte Übung' };
const schreibe = (liste) => db.speichereAlle(liste.map((e) => ['plan_uebungen', e]));
const farbe = (p) => (p.art === 'urlaub' ? 4 : p.position);
const GILT = 'Gilt ab dem nächsten Training.';

export function planSeite() {
  const pl = plaene(); if (!pl.length) return heute();
  const gesperrt = lebt(D.uebungen).filter((u) => u.status === 'gesperrt');
  return [h('h1', {}, 'Dein Plan'), h('p', { class: 'leise' }, 'Tippe auf eine Übung, um Sätze, Wiederholungen oder Pause zu ändern.'),
    lebt(D.trainings).some((t) => t.status === 'laeuft') && h('div', { class: 'meldung' }, h('p', {}, 'Gerade läuft ein Training. Was du hier änderst, gilt erst ab dem nächsten.')),
    pl.map(karte), knopf([symbol('frei'), 'Neue Einheit'], neueEinheit, 'breit mitbild'), kurzPlaene(),
    urlaubsPlaene().length > 0 && [h('h2', {}, 'Urlaub'), h('p', { class: 'leise' }, 'Ganzer Körper ohne Geräte. Danach geht es zu Hause mit der Einheit weiter, die vorher dran war.'), urlaubsPlaene().map(karte)],
    gesperrt.length > 0 && [h('h2', {}, 'Gesperrte Übungen'), h('p', { class: 'leise' }, 'Werden nie als Alternative vorgeschlagen: ', gesperrt.map((u) => u.name).join(', '))]];
}

function karte(p) {
  const l = eintraege(p.id), saetze = l.reduce((n, e) => n + e.saetze, 0);
  return h('section', { class: 'plankarte', 'data-pos': farbe(p) },
    h('header', {}, h('div', {}, h('h2', {}, p.name), h('p', {}, `${l.length} ${l.length === 1 ? 'Übung' : 'Übungen'}, ${saetze} Sätze${p.art === 'urlaub' ? `, etwa ${dauer(p)} min` : ''}`)),
      knopf([symbol('stift'), 'Bearbeiten'], () => umbenennen(p), 'aufkopf', { 'aria-label': `${p.name} umbenennen oder löschen` })),
    h('ol', { class: 'planliste' }, l.map((e, i) => { const u = uebung(e.uebung);
      return h('li', {}, h('button', { type: 'button', onclick: () => bearbeiten(p, e) }, h('span', { class: 'nr' }, String(i + 1)),
        h('span', { class: 'name' }, h('strong', {}, u.name), u.muskelgruppe && h('small', {}, u.muskelgruppe), partner(l, i) >= 0 && h('small', { class: 'paarhinweis' }, `Supersatz mit ${uebung(l[partner(l, i)].uebung).name}`)), h('span', { class: 'wert' }, `${e.saetze} × ${e.wdh_von}–${e.wdh_bis}${L.istZeit(u) ? ' s' : ''}`))); })),
    knopf([symbol('frei'), 'Übung hinzufügen'], () => hinzufuegen(p), 'dazu'));
}

function umbenennen(p) {
  const ein = h('input', { id: 'p-name', maxlength: 30, autocomplete: 'off', value: p.name, onfocus: (ev) => ev.target.select() });
  dialog(h('h1', {}, 'Einheit bearbeiten'), h('label', { for: 'p-name' }, 'Name'), ein,
    h('p', { class: 'leise klein' }, 'Bereits erledigte Trainings behalten im Verlauf ihren alten Namen.'),
    (p.art === 'urlaub' || plaene().length > 1) && knopf('Einheit löschen', () => frage(`${p.name} löschen?`, 'Die Einheit fällt aus der Reihenfolge. Deine bisherigen Trainings und Werte bleiben erhalten.', 'Löschen', async () => {
      await db.speichere('plaene', { ...p, geloescht: true }); await zeige();
      setTimeout(() => melde(`${p.name} gelöscht.`, knopf('Rückgängig', async () => { await db.speichere('plaene', { ...p, geloescht: false }); await zeige(); melde('Wieder da.'); }), 8000));
    }), 'gefahr breit'),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      const name = ein.value.trim().replace(/\s+/g, ' ');
      if (!name) throw new Error('Gib der Einheit einen Namen.');
      if ([...plaene(), ...programme(), ...urlaubsPlaene()].some((x) => x.id !== p.id && x.name.toLowerCase() === name.toLowerCase())) throw new Error(`„${name}“ gibt es schon. Wähle einen anderen Namen.`);
      if (name !== p.name) await db.speichere('plaene', { ...p, name });
      zu(); await zeige(); melde('Umbenannt.');
    }, 'ton')));
  ein.focus();
}

/** Krafteinheiten kommen ans Ende der Reihenfolge. Gespeichert wird erst mit der ersten Übung, damit nie eine leere Einheit dran ist. */
function neueEinheit() {
  dialog(h('h1', {}, 'Was möchtest du anlegen?'), h('div', { class: 'wahl gross' },
    knopf([symbol('heute'), h('span', {}, h('strong', {}, 'Krafteinheit'), h('small', {}, 'Mit Gewichten, Sätzen und Vorschlägen. Kommt in der Reihenfolge ans Ende.'))], einheitName, 'mitbild'),
    knopf([symbol('check'), h('span', {}, h('strong', {}, 'Kurzprogramm'), h('small', {}, 'Dehnen oder Mobilität mit Timer, zum Beispiel 10 Übungen in 10 Minuten.'))], neuesProgramm, 'mitbild')),
    h('div', { class: 'zeile' }, knopf('Zurück', zu)));
}
function einheitName() {
  const ein = h('input', { id: 'p-neu', maxlength: 30, autocomplete: 'off', placeholder: 'z. B. Training D' });
  dialog(h('h1', {}, 'Neue Krafteinheit'), h('label', { for: 'p-neu' }, 'Name'), ein, h('div', { class: 'zeile unten' }, knopf('Zurück', neueEinheit), knopf('Weiter zur ersten Übung', () => {
    const name = ein.value.trim().replace(/\s+/g, ' '); if (!name) throw new Error('Gib der Einheit einen Namen.');
    if ([...plaene(), ...programme(), ...urlaubsPlaene()].some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Error(`„${name}“ gibt es schon. Wähle einen anderen Namen.`);
    uebungWaehlen(`Erste Übung in ${name}`, async (u) => {
      const id = crypto.randomUUID(), p = { id, name, position: Math.max(0, ...plaene().map((x) => x.position)) + 1, aktiv: true };
      await db.speichereAlle([['plaene', p], ['plan_uebungen', { plan: id, uebung: u.id, reihenfolge: 1, saetze: 3, ...L.bereich(u), pause_sek: 90, startgewicht: null, zielgewicht: null, vorgabe: null }]]);
      await zeige(); bearbeiten(p, eintraege(id)[0], null, true);
    });
  }, 'ton'))); ein.focus();
}

function hinzufuegen(p) {
  const l = eintraege(p.id);
  uebungWaehlen(`Neu in ${p.name}`, async (u) => {
    const n = await db.speichere('plan_uebungen', { plan: p.id, uebung: u.id, reihenfolge: (l[l.length - 1]?.reihenfolge || 0) + 1, saetze: 3, ...L.bereich(u), pause_sek: 90, startgewicht: null, zielgewicht: null, vorgabe: null });
    await zeige(); bearbeiten(p, n, null, true);
  }, new Set(l.map((e) => e.uebung)));
}

/** x: noch nicht gespeicherte Werte, damit sie beim Verschieben nicht verloren gehen. */
function bearbeiten(p, e, x, neu = false) {
  const u = uebung(e.uebung), l = eintraege(p.id), i = l.findIndex((y) => y.id === e.id);
  x ??= { saetze: e.saetze, wdh_von: e.wdh_von, wdh_bis: e.wdh_bis, pause_sek: e.pause_sek ?? 90, startgewicht: e.startgewicht ?? null };
  const hatWerte = lebt(D.saetze).some((s) => s.uebung === e.uebung);
  const wieder = () => bearbeiten(p, D.plan_uebungen.find((y) => y.id === e.id), x, neu);
  const schiebe = (d) => async () => { await schreibe(L.verschiebe(l, e.id, d)); await zeige(); wieder(); };
  const pause = h('p', { class: 'leise klein', 'aria-live': 'polite' });
  const zeigePause = () => { pause.textContent = Number.isInteger(x.pause_sek) && x.pause_sek >= 0 ? `Das sind ${L.pauseText(x.pause_sek)} Minuten.` : ''; }; zeigePause();
  dialog(h('div', { 'data-pos': farbe(p) },
    h('p', { class: 'leise klein' }, `${p.name}, Platz ${i + 1} von ${l.length}`), h('h1', {}, u.name),
    neu && h('p', { class: 'leise' }, 'Ist im Plan. Passe die Werte an, wenn du magst.'),
    steller('Sätze', x, 'saetze', 1, { id: 'p-saetze', ganz: true, min: 1 }),
    h('div', { class: 'paar' }, h('div', {}, steller(L.istZeit(u) ? 'Sekunden von' : 'Wiederholungen von', x, 'wdh_von', L.istZeit(u) ? 5 : 1, { id: 'p-von', ganz: true, min: 1, klein: true })), h('div', {}, steller('bis', x, 'wdh_bis', L.istZeit(u) ? 5 : 1, { id: 'p-bis', ganz: true, min: 1, klein: true }))),
    steller('Pause in Sekunden', x, 'pause_sek', 15, { id: 'p-pause', ganz: true, nach: zeigePause }), pause,
    !hatWerte && u.gewichtsart !== 'koerpergewicht' && [steller(u.gewichtsart === 'je_hantel' ? 'Startgewicht je Hantel in kg (freiwillig)' : 'Startgewicht in kg (freiwillig)', x, 'startgewicht', u.schritt || 2.5, { id: 'p-start' }),
      h('p', { class: 'leise klein' }, 'Damit ist dein erster Satz vorausgefüllt. Danach zählen deine letzten Werte.')],
    h('h2', {}, 'Reihenfolge'),
    h('div', { class: 'zeile' }, knopf([symbol('hoch'), 'Nach oben'], schiebe(-1), 'mitbild', { disabled: i === 0 }), knopf([symbol('runter'), 'Nach unten'], schiebe(1), 'mitbild', { disabled: i === l.length - 1 })),
    l.length > 1 && [h('h2', {}, 'Supersatz'), partner(l, i) >= 0
      ? h('div', { class: 'wahl' }, knopf([symbol('paar'), `Im Wechsel mit ${uebung(l[partner(l, i)].uebung).name}. Lösen`], async () => { const k = l[i].superset; await schreibe(l.filter((y) => y.superset === k).map((y) => ({ ...y, superset: null }))); await zeige(); wieder(); }, 'mitbild'))
      : h('div', { class: 'wahl' }, knopf([symbol('paar'), 'Mit einer anderen Übung abwechseln'], () => paaren(p, e, wieder), 'mitbild'))],
    h('h2', {}, 'Übung'),
    h('div', { class: 'wahl' },
      knopf([symbol('tausch'), 'Gegen eine andere Übung tauschen'], () => uebungWaehlen(`${u.name} tauschen`, async (n) => {
        await schreibe([{ ...D.plan_uebungen.find((y) => y.id === e.id), uebung: n.id, startgewicht: null, zielgewicht: null, vorgabe: null, ...L.bereichNachTausch(u, n) }]);
        await zeige(); melde(`${n.name} statt ${u.name}. ${GILT}`);
      }, new Set(l.map((y) => y.uebung))), 'mitbild'),
      u.id && knopf([symbol('stift'), 'Name, Muskel, Messart und Hinweis ändern'], () => uebungAendern(u, wieder), 'mitbild'),
      knopf([symbol('weg'), 'Aus dieser Einheit entfernen'], () => {
        if (l.length < 2) throw new Error(`${p.name} braucht mindestens eine Übung.`);
        frage(`${u.name} entfernen?`, `Die Übung verschwindet aus ${p.name}. Deine bisherigen Werte bleiben im Fortschritt.`, 'Entfernen', async () => {
          const weg = { ...D.plan_uebungen.find((y) => y.id === e.id), geloescht: true };
          await schreibe([weg, ...L.ordne(l.filter((y) => y.id !== e.id))]); await zeige();
          melde(`${u.name} entfernt.`, knopf('Rückgängig', async () => { await schreibe([{ ...weg, geloescht: false, reihenfolge: i + 0.5 }]); await zeige(); await schreibe(L.ordne(eintraege(p.id))); await zeige(); melde('Wieder im Plan.'); }), 7000);
        });
      }, 'mitbild gefahr')),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zu), knopf('Speichern', async () => {
      L.pruefeEintrag(x, u);
      await schreibe([{ ...D.plan_uebungen.find((y) => y.id === e.id), ...x }]);
      zu(); await zeige(); melde(`Gespeichert. ${GILT}`);
    }, 'ton'))));
}

function paaren(p, e, zurueck) {
  const l = eintraege(p.id), frei = l.filter((y, n) => y.id !== e.id && partner(l, n) < 0);
  dialog(h('h1', {}, 'Supersatz'), h('p', { class: 'leise' }, 'Zwei Übungen im Wechsel, Pause erst nach beiden. Das spart Zeit. Nimm am besten zwei Übungen für verschiedene Muskeln und Geräte, die nah beieinanderstehen.'),
    frei.length ? h('div', { class: 'wahl' }, frei.map((y) => knopf(`${uebung(y.uebung).name} (${uebung(y.uebung).muskelgruppe || 'Andere'})`, async () => { const k = crypto.randomUUID(); await schreibe([l.find((z) => z.id === e.id), y].map((z) => ({ ...z, superset: k }))); await zeige(); zurueck(); melde(`Gespeichert. ${GILT}`); }))) : h('p', {}, 'Alle anderen Übungen sind schon vergeben.'),
    h('div', { class: 'zeile' }, knopf('Zurück', zurueck)));
}

/** Ändert die Übung selbst. Das gilt überall, wo sie vorkommt. */
function uebungAendern(u, zurueck) {
  const name = h('input', { id: 'u-name', maxlength: 60, autocomplete: 'off', value: u.name });
  const gruppen = [...new Set([...lebt(D.uebungen).map((y) => y.muskelgruppe).filter(Boolean), 'Bauch', 'Unterer Rücken', 'Andere'])].sort((a, b) => a.localeCompare(b, 'de'));
  const muskel = h('select', { id: 'u-muskel' }, gruppen.map((m) => h('option', { value: m, selected: m === (u.muskelgruppe || 'Andere') }, m)));
  const hinweis = h('input', { id: 'u-hinweis', maxlength: 200, autocomplete: 'off', value: u.hinweis || '', placeholder: 'z. B. Sitz auf Stufe 4' });
  const seite = h('input', { type: 'checkbox', checked: !!u.einseitig }), art = { mess: MESSARTEN[L.istZeit(u) ? 1 : 0] };
  dialog(h('h1', {}, 'Übung ändern'), h('p', { class: 'leise' }, 'Gilt überall, wo die Übung vorkommt, auch im Fortschritt.'),
    h('label', { for: 'u-name' }, 'Name'), name, h('label', { for: 'u-muskel' }, 'Muskelgruppe'), muskel,
    h('label', { for: 'u-hinweis' }, 'Hinweis für dich (freiwillig)'), hinweis,
    h('label', {}, 'Was zählst du?'), chips(MESSARTEN, () => art.mess, (w) => { if (w) art.mess = w; }, 'Was zählst du?'),
    h('label', { class: 'haken' }, seite, h('span', {}, 'Jede Seite einzeln')),
    h('div', { class: 'zeile unten' }, knopf('Zurück', zurueck), knopf('Speichern', async () => {
      const n = name.value.trim().replace(/\s+/g, ' '); if (!n) throw new Error('Gib der Übung einen Namen.');
      const da = lebt(D.uebungen).find((y) => y.id !== u.id && y.name.toLowerCase() === n.toLowerCase());
      if (da) throw new Error(`${da.name} gibt es schon. Wähle einen anderen Namen.`);
      const neu = await db.speichere('uebungen', { ...u, name: n, muskelgruppe: muskel.value, hinweis: hinweis.value.trim(), einseitig: seite.checked });
      await zeige(); if ((art.mess === 'Zeit') !== L.istZeit(u)) return umstellen(neu);
      zurueck(); melde('Übung geändert.');
    }, 'ton')));
}
