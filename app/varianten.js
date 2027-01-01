'use strict';
/* Baukasten: eine Spielidee mit Varianten nach Spielerzahl, Anspielern und Torart. Im Training steht die Variante als Titel des Teils,
   darum bleibt sie auch in alten Trainings, Vorlagen und Kopien erhalten. Ein eigener Titel heisst: keine Variante gewählt. */
const varianteVon = (u, titel) => titel ? (u?.varianten || []).find(v => v.titel === titel) || null : null;
/* Die Übung mit Skizzen, Video und Gruppengrösse der Variante. Nur zum Anzeigen, nie speichern. */
const mitVariante = (u, v) => !v ? u : { ...u, titel: v.titel, aufstellung: v.a >= 3 ? 'spiel' : 'gegen', gruppe_a: v.a, gruppe_b: v.b, skizzen: v.skizzen?.length ? [...u.skizzen.filter(istBewegt), ...v.skizzen] : u.skizzen,
  ...(v.video ? { video: v.video, video_ab: v.video_ab ?? null, video_bis: v.video_bis ?? null, video_extern: !!v.video_extern } : {}) };
const uebungImTeil = x => { const u = uebungVon(x); return mitVariante(u, varianteVon(u, x.titel)); };
/* «3 plus 1 gegen 3» zählt als «3 gegen 3». */
const groessen = text => [...text.matchAll(/(\d+)(?:\s*(?:plus|\+)\s*(?:\d+|TW))*\s*(?:gegen|vs?\.?|:)\s*(\d+)/gi)].map(m => `${m[1]} gegen ${m[2]}`);
const spielerzahlen = u => new Set(groessen([u.titel, ...(u.varianten || []).map(v => v.spieler)].join(' | ')));

/* Welche Spielerzahl geht für so viele Personen am besten auf? Die Torart bleibt, wenn es geht. */
function passendeVariante(u, personen, bisher) {
  if (!personen || !u?.varianten?.length) return null;
  const kosten = v => { const A = aufteilen({ art: 'spiel', a: v.a, b: v.b }, personen); return A.rest * 2 + (A.knapp ? 40 : 0) + (bisher && v.tore !== bisher.tore ? 1 : 0) + Math.abs(v.a - 3) * .1 + Math.abs(v.a - v.b) * .2; };
  return u.varianten.reduce((a, v) => kosten(v) < kosten(a) ? v : a);
}
const ersteVariante = (u, personen) => !u.varianten?.length ? null : (filter.spieler && u.varianten.find(v => groessen(v.spieler).includes(filter.spieler)))
  || passendeVariante(u, personen) || u.varianten.find(v => v.video && v.spieler.startsWith('3')) || u.varianten.find(v => v.skizzen?.length && v.spieler.startsWith('3')) || u.varianten[0];

/* Je eine Reihe zum Antippen. Gibt es eine Kombination nicht, wechseln die anderen Reihen mit. */
const MERKMALE = [['spieler', 'Spielerzahl'], ['anspieler', 'Anspieler'], ['tore', 'Tore']];
function variantenFeld(u, v, setze) {
  if (!u?.varianten?.length) return null;
  const naechste = (feld, w) => { const gleich = x => MERKMALE.filter(([f]) => x[f] === v?.[f]).length; return u.varianten.filter(x => x[feld] === w).reduce((a, x) => gleich(x) > gleich(a) ? x : a); };
  return el('div', { class: 'varianten' }, ...MERKMALE.map(([feld, name]) => {
    const werte = [...new Set(u.varianten.map(x => x[feld]).filter(Boolean))]; if (werte.length < 2) return null;
    return el('div', { role: 'group', 'aria-label': name }, el('p', { class: 'leise' }, name), el('div', { class: 'vorschlaege' }, ...werte.map(w => el('button', { type: 'button', class: 'chip', 'data-v': `${feld}:${w}`, 'aria-pressed': String(v?.[feld] === w),
      onclick: () => { setze(naechste(feld, w)); document.querySelector(`[data-v="${feld}:${w}"]`)?.focus({ preventScroll: true }); } }, w))));
  }));
}
/* Nicht jede Variante hat ein eigenes Video. Dann steht dabei, welche das Video zeigt. */
function videoZeigt(u, v) {
  const q = v.video ? null : u.varianten.find(x => x.video && x.video === u.video);
  return q ? el('p', { class: 'leise' }, `Das Video zeigt: ${q.titel}.`) : null;
}
