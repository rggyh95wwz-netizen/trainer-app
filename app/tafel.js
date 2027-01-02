'use strict';
/* Aufstellen (im Code «Tafel»): teilt die Personen auf Felder auf, zeichnet sie und zählt das Material. Rechnet ohne Netz und ohne KI. */
const AUFSTELLUNG = { spiel: 'Spiel auf Tore', gegen: 'Gegeneinander, kleines Feld', ring: 'Aussen und innen (Rondo)', gruppe: 'Kleine Gruppen', lauf: 'Bahnen hintereinander', kreis: 'Alle zusammen' };
const tafelWahl = new Map();   // Angaben zu Übungen, die man nicht selbst ändern darf. Gelten, solange die App offen ist.

/* «4 gegen 2», «3 plus TW gegen 3 plus TW» oder «4 + 1 vs 4 + 1» im Titel reicht für eine Schätzung. */
function ausTitel(u) {
  const mehr = '((?:\\s*(?:plus|\\+)\\s*(?:\\d+|TW))*)', m = u.titel.match(new RegExp(`(\\d+)${mehr}\\s*(?:gegen|vs?\\.?|:)\\s*(\\d+)${mehr}`, 'i'));
  if (!m) return null;
  const dazu = t => (t.match(/\d+|TW/gi) || []).reduce((s, x) => s + (/tw/i.test(x) ? 1 : +x), 0), a = +m[1] + dazu(m[2]), b = +m[3] + dazu(m[4]);
  if (!a || !b || a > 15 || b > 15) return null;
  const [gross, klein] = a >= b ? [a, b] : [b, a];
  return { art: gross - klein >= 2 && klein <= 2 && !/\btor/i.test(u.titel) || /rondo/i.test(u.titel) ? 'ring' : gross >= 3 ? 'spiel' : 'gegen', a: gross, b: klein, geschaetzt: true };
}
function tafelAngabe(u) {
  if (!u) return null;
  if (u.aufstellung === 'kreis') return { art: 'kreis', a: 1, b: 0 };
  if (u.gruppe_a) return { art: u.aufstellung || (u.gruppe_b ? 'gegen' : 'gruppe'), a: u.gruppe_a, b: ['gruppe', 'lauf'].includes(u.aufstellung) ? 0 : u.gruppe_b || 0 };
  return tafelWahl.get(u.id) || ausTitel(u);
}
/* Ganze Felder zuerst. Wer übrig bleibt, kommt in kleinen Gruppen dazu, sonst wechselt er ab. */
function aufteilen(angabe, p) {
  if (!angabe || !p) return null;
  const { art, a, b } = angabe, g = a + b;
  if (art === 'kreis') return { art, felder: [[p, 0]], rest: 0 };
  if (p < g) return { art, felder: [!b ? [p, 0] : art === 'ring' ? [Math.max(1, p - b), Math.min(b, p - 1)] : [Math.ceil(p / 2), Math.floor(p / 2)]], rest: 0, knapp: true };
  const n = Math.floor(p / g), felder = Array.from({ length: n }, () => [a, b]); let rest = p - n * g;
  if (!b) { for (let i = 0; rest; i++, rest--) felder[i % n][0]++; }
  else if (art === 'ring' && rest >= 4) { felder.push([rest - 1, 1]); rest = 0; }
  return { art, felder, rest };
}
const felderText = (A, feld) => !A ? '' : A.art === 'kreis' ? 'Alle zusammen' : `${A.felder.length === 1 ? '1 Feld' : `${A.felder.length} ${A.art === 'lauf' ? 'Bahnen' : A.art === 'gruppe' ? 'Gruppen' : 'Felder'}`}${feld ? `${A.felder.length === 1 ? ', ' : ', je '}${feld}` : ''}${A.rest ? `, ${A.rest} ${A.rest === 1 ? 'wechselt' : 'wechseln'} ab` : A.knapp ? ', weniger als vorgesehen' : ', niemand steht draussen'}`;

/* «4 Hütchen» mal drei Felder sind «12 Hütchen». Ohne Zahl zählt ein Stück Text einmal. */
function materialFuer(text, felder) {
  return materialStuecke(text || '').map(s => { const m = s.match(/^(\d+)\s*(?:x|×)?\s*(.+)$/i); return m ? [m[2], m[1] * felder] : [s, 0]; });
}
/* Für das ganze Training: pro Sache der grösste Bedarf aller Teile. Leibchen für alle im zweiten Team. */
function tafelMaterial(teile, p) {
  const bedarf = new Map(); let leibchen = 0;
  for (const x of teile) {
    const u = uebungImTeil(x), A = aufteilen(tafelAngabe(u), p); if (!u) continue;
    for (const [name, n] of materialFuer(u.material, A?.felder.length || 1)) { const k = name.toLowerCase(), da = bedarf.get(k); if (!da || n > da[1]) bedarf.set(k, [name, n]); }
    if (A) leibchen = Math.max(leibchen, A.felder.reduce((s, f) => s + f[1], 0));
  }
  if (leibchen && ![...bedarf.keys()].some(k => k.includes('leibchen'))) bedarf.set('leibchen', ['Leibchen', leibchen]);
  return [...bedarf.values()].map(([name, n]) => n ? `${n} ${name}` : name);
}

function form(name, attribute, ...kinder) { const e = document.createElementNS('http://www.w3.org/2000/svg', name); for (const [k, v] of Object.entries(attribute)) e.setAttribute(k, typeof v === 'number' ? Math.round(v * 10) / 10 : v); e.append(...kinder); return e; }
/* Schema, nicht massstäblich: orange spielt gegen blau. */
function tafelBild(A, text) {
  const n = A.felder.length, { art } = A, bild = form('svg', { viewBox: '0 0 360 330', class: 'tafel', role: 'img', 'aria-label': `Aufbau: ${text}` }), dazu = (...e) => bild.append(form(...e));
  const spalten = art === 'lauf' ? Math.min(n, 8) : n === 1 || art === 'spiel' && n <= 3 ? 1 : n > 12 ? 4 : n > 6 ? 3 : 2, zeilen = Math.ceil(n / spalten), L = 12;
  const fw = art === 'kreis' ? 300 : Math.min(art === 'lauf' ? 70 : art === 'spiel' ? 320 : 250, (344 - L * (spalten - 1)) / spalten), fh = art === 'kreis' ? 300 : Math.min(art === 'lauf' ? 300 : 190, (314 - L * (zeilen - 1)) / zeilen), oben = (330 - zeilen * fh - (zeilen - 1) * L) / 2;
  A.felder.forEach(([a, b], i) => {
    const r = Math.floor(i / spalten), inReihe = Math.min(spalten, n - r * spalten), x = 180 - (inReihe * fw + (inReihe - 1) * L) / 2 + i % spalten * (fw + L), y = oben + r * (fh + L), mx = x + fw / 2, my = y + fh / 2;
    const viele = Math.max(a, b), k = Math.max(4, Math.min(11, fh / 8, fw / 8, art === 'kreis' ? 11 : art === 'lauf' ? fh / (a * 2.4 + 8) : art === 'gegen' || art === 'spiel' ? fh / (Math.ceil(viele / 2) * 2.6) : 11));
    const person = (px, py, team) => dazu('circle', { cx: px, cy: py, r: k, class: team });
    const huetchen = (px, py) => dazu('path', { d: `M${Math.round(px)} ${Math.round(py - 6)}l6 11h-12z`, class: 'huetchen' });
    const ring = (zahl, w, h, team, ab = -Math.PI / 2) => { for (let j = 0; j < zahl; j++) person(mx + w * Math.cos(ab + j * 2 * Math.PI / zahl), my + h * Math.sin(ab + j * 2 * Math.PI / zahl), team); };
    if (art !== 'kreis') dazu('rect', { x, y, width: fw, height: fh, rx: 6, class: 'spielfeld' });
    if (art === 'kreis') ring(a, 125, 125, 'a');
    else if (art === 'ring') { ring(a, fw / 2 - k - 5, fh / 2 - k - 5, 'a'); if (b === 1) person(mx, my, 'b'); else ring(b, fw / 6, fh / 8, 'b', .4); }
    else if (art === 'gruppe') { ring(a, fw / 2 - k - 14, fh / 2 - k - 12, 'a'); for (const [ex, ey] of [[x + 10, y + 11], [x + fw - 10, y + 11], [x + 10, y + fh - 9], [x + fw - 10, y + fh - 9]]) huetchen(ex, ey); }
    else if (art === 'lauf') { const platz = fh - a * k * 2.4 - 24; for (let j = 0; j < 4; j++) huetchen(mx + (j % 2 ? -10 : 10), y + 16 + j * platz / 4); for (let j = 0; j < a; j++) person(mx, y + fh - k - 6 - j * k * 2.4, 'a'); }
    else {
      const seite = (zahl, team, w) => { const hinten = Math.ceil(zahl / 2); for (let j = 0; j < zahl; j++) { const h = j < hinten; person(mx + w * fw * (zahl === 1 ? .2 : h ? .34 : .13), y + fh * ((h ? j : j - hinten) + 1) / ((h ? hinten : zahl - hinten) + 1), team); } };
      dazu('path', { d: `M${Math.round(mx)} ${Math.round(y)}v${Math.round(fh)}`, class: 'spielfeld' });
      seite(a, 'a', -1); seite(b, 'b', 1); for (const tx of [x - 4, x + fw - 3]) dazu('rect', { x: tx, y: my - fh * .14, width: 7, height: fh * .28, rx: 2, class: 'tor' });
    }
  });
  return bild;
}

/* Letzte Anzahl aus anderen Trainings, wenn in diesem noch keine steht. */
const anzahlFuer = t => t.anzahl || bib.roh.trainings.filter(x => !x.vorlage && meins(x) && x.anzahl).sort((a, b) => b.datum.localeCompare(a.datum))[0]?.anzahl || 14;
let tafelLokal = null;   // Anzahl ohne Netz oder in fremden Vorlagen: { id, p }
function tafel(id, teilId) {
  const t = trainingVon(id), teile = t ? teileSichtbar(id) : [];
  if (!teile.length) return zeige(kopf('Aufstellen', '#', 'Trainings'), el('p', {}, 'Dieses Training hat noch keine Teile.'));
  const i = Math.max(0, teile.findIndex(x => x.id === teilId)), x = teile[i], u = uebungImTeil(x), aendern = darfAendern() && meins(t);
  const p = !aendern && tafelLokal?.id === id ? tafelLokal.p : anzahlFuer(t), angabe = tafelAngabe(u), A = aufteilen(angabe, p), text = felderText(A, u?.feld);
  const neu = fokus => { tafel(id, x.id); $(fokus)?.focus({ preventScroll: true }); };
  const setze = (n, fokus) => { n = Math.min(40, Math.max(2, n)); if (aendern) aendere('trainings', t, { anzahl: n }); else tafelLokal = { id, p: n }; neu(fokus); };
  const wahl = (art, a, b) => { if (darfUebung(u)) { aendere('uebungen', u, { aufstellung: art, gruppe_a: a || null, gruppe_b: b ?? null }); } else tafelWahl.set(u.id, { art, a, b: b || 0 }); neu('#tafel-text'); };
  const zu = (k, name, bild) => el(teile[k] ? 'a' : 'span', { class: 'viereck gross', href: teile[k] ? `#tafel/${id}/${teile[k].id}` : null, 'aria-label': teile[k] ? name : null, 'aria-hidden': teile[k] ? null : 'true' }, teile[k] ? icon(bild) : '');
  const material = u ? materialFuer(u.material, A?.felder.length || 1).map(([name, n]) => n ? `${n} ${name}` : name) : [];
  zeige(kopf(teilTitel(x) || blockName(x), '#', 'Trainings'),
    el('div', { class: 'personen', role: 'group', 'aria-label': 'Anzahl Personen' }, el('button', { type: 'button', class: 'viereck', id: 'p-weniger', 'aria-label': 'Eine Person weniger', onclick: () => setze(p - 1, '#p-weniger') }, icon('minus')),
      el('p', { role: 'status' }, el('strong', {}, String(p)), ' Personen'), el('button', { type: 'button', class: 'viereck', id: 'p-mehr', 'aria-label': 'Eine Person mehr', onclick: () => setze(p + 1, '#p-mehr') }, icon('plus'))),
    A ? el('p', { class: 'mittel', id: 'tafel-text', tabindex: '-1', role: 'status' }, text) : null, A ? tafelBild(A, text) : null,
    A && !x.minuten && i ? el('p', { class: 'leise' }, 'Dieser Teil läuft zusammen mit dem Teil davor. Die App rechnet hier trotzdem mit allen.') : null,
    material.length ? el('p', {}, el('strong', {}, 'Material: '), material.join(', ')) : null,
    A && angabe.geschaetzt ? el('p', { class: 'leise' }, 'Aus dem Titel geschätzt. ', darfUebung(u) ? el('a', { href: `#erfassen/${encodeURIComponent(u.id)}` }, 'Angaben ergänzen') : null) : null,
    !u ? el('p', {}, teilTitel(x) ? 'Dieser Teil hat keine Übung aus der Sammlung. Darum gibt es hier keinen Aufbau.' : 'Für diesen Teil ist noch keine Übung gewählt.') : null,
    u && !A ? el('section', { class: 'kasten' }, el('h2', {}, 'Wie viele spielen zusammen?'), el('p', { class: 'leise' }, 'Tippe an, was auf einem Feld passiert. Die App merkt es sich für diese Übung.'),
      el('div', { class: 'vorschlaege' }, ...[['1 gegen 1', 'gegen', 1, 1], ['2 gegen 2', 'gegen', 2, 2], ['3 gegen 3', 'spiel', 3, 3], ['4 gegen 4', 'spiel', 4, 4], ['4 gegen 2', 'ring', 4, 2], ['Zu zweit', 'gruppe', 2], ['Zu viert', 'gruppe', 4], ['Bahnen zu viert', 'lauf', 4], ['Alle zusammen', 'kreis']].map(([name, ...w]) => el('button', { type: 'button', class: 'chip', onclick: () => wahl(...w) }, name)))) : null,
    u?.skizzen.length && !A ? el('div', { class: 'skizzen' }, skizze(u.skizzen[0], `Skizze zu ${u.titel}`)) : null, speicherStatus(),
    el('div', { class: 'fuss' }, el('div', { class: 'reihe' }, zu(i - 1, 'Vorheriger Teil', 'links'), el('p', { class: 'mitte' }, `Teil ${i + 1} von ${teile.length}`), zu(i + 1, 'Nächster Teil', 'rechts'))));
  skizzenZeigen([...document.querySelectorAll('#ansicht .skizzen img')]);
}
/* Angaben auf der Seite «Übung ändern», mit Bild zur Kontrolle. */
function tafelFeld(u, setze) {
  const bild = el('div'), PROBE = 14;
  const malen = () => { const A = aufteilen(tafelAngabe(u), PROBE); bild.replaceChildren(...(A ? [el('p', { class: 'leise' }, `So sieht es mit ${PROBE} Personen aus: ${felderText(A, '')}.`), tafelBild(A, felderText(A, ''))] : [])); gruppen.hidden = u.aufstellung === 'kreis'; b.parentElement.hidden = ['gruppe', 'lauf'].includes(u.aufstellung); };
  const art = el('select', { onchange: () => { setze({ aufstellung: art.value || null }); malen(); } }, el('option', { value: '' }, 'Noch offen'), ...Object.entries(AUFSTELLUNG).map(([k, n]) => el('option', { value: k, selected: k === u.aufstellung }, n)));
  const zahlFeld = (feld, von) => { const f = el('input', { type: 'number', min: von, max: 30, inputmode: 'numeric', oninput: () => { setze({ [feld]: zahl(f, von, 30) }); malen(); } }); f.value = u[feld] ?? ''; return f; };
  const a = zahlFeld('gruppe_a', 1), b = zahlFeld('gruppe_b', 0), gruppen = el('div', { class: 'paar' }, beschriftet('e-gruppe_a', 'Gruppe oder Team A', a), beschriftet('e-gruppe_b', 'Team B oder innen', b));
  const material = el('input', { type: 'text', maxlength: 2000, autocomplete: 'off', placeholder: '4 Hütchen, 2 Minitore', oninput: () => setze({ material: material.value }) }); material.value = u.material || '';
  malen();
  return el('details', { class: 'kasten tafelfeld', open: !!(u.aufstellung || u.gruppe_a) }, el('summary', {}, 'Zum Aufstellen'), el('div', { class: 'felder' }, beschriftet('e-aufstellung', 'Aufstellung', art), gruppen, el('p', { class: 'leise' }, 'Personen auf einem Feld.'), beschriftet('e-material', 'Material pro Feld', material), bild));
}
