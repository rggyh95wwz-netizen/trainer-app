'use strict';
/* Auf dem Platz: ein Block nach dem anderen, mit Uhr. Läuft das Training gerade, folgt die Anzeige der Uhrzeit. */
let live = null;   // { id, i, folgen, rest, ende, uhr, ton, gemeldet, sperre }
const minSek = s => `${zwei(Math.floor(s / 60))}:${zwei(Math.floor(s % 60))}`;
const schritte = id => { const g = []; for (const x of teileVon(id)) if (x.minuten || !g.length) g.push([x]); else g.at(-1).push(x); return g; };
const dauer = g => g.reduce((s, x) => s + x.minuten, 0) * 60;

/* Wo steht das Training nach Uhrzeit? null = heute nicht oder ohne Beginn. */
function nachUhr(t, g) {
  if (t.datum !== tagText(new Date()) || beginnMinuten(t) === null) return null;
  const jetzt = new Date(); let s = jetzt.getHours() * 3600 + jetzt.getMinutes() * 60 + jetzt.getSeconds() - beginnMinuten(t) * 60;
  if (s < 0) return s > -7200 ? { vorher: -s } : null;
  for (let i = 0; i < g.length; i++) { if (s < dauer(g[i])) return { i, rest: dauer(g[i]) - s }; s -= dauer(g[i]); }
  return s < 1800 ? { fertig: true } : null;
}
function signal() {
  try {
    const a = live.ton; if (!a) return; a.resume();
    for (const ab of [0, .35, .7]) { const o = a.createOscillator(), g = a.createGain(), z = a.currentTime + ab; o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.3, z); g.gain.exponentialRampToValueAtTime(.001, z + .3); o.start(z); o.stop(z + .3); }
  } catch { /* ohne Ton */ }
  navigator.vibrate?.([300, 150, 300]);
}
/* Der Browser erlaubt Ton erst nach einem Tippen. */
addEventListener('pointerdown', () => { if (live && !live.ton) try { live.ton = new AudioContext(); } catch { /* ohne Ton */ } });
const wachBleiben = async () => { try { if (live && !live.sperre && document.visibilityState === 'visible') { const s = await navigator.wakeLock.request('screen'); if (!live) return s.release(); live.sperre = s; s.addEventListener('release', () => { if (live) live.sperre = null; }); } } catch { /* nicht unterstützt */ } };
document.addEventListener('visibilitychange', wachBleiben);
function platzEnde() { if (!live) return; clearInterval(live.uhr); live.sperre?.release(); live.ton?.close(); live = null; }

function platz(id) {
  const t = trainingVon(id), g = t ? schritte(id) : [];
  if (!g.length) return zeige(kopf('Auf dem Platz', '#', 'Trainings'), el('p', {}, 'Dieses Training hat noch keine Teile.'));
  if (live?.id !== id) { platzEnde(); const p = nachUhr(t, g); live = { id, i: p?.i ?? 0, folgen: !!p, rest: null, ende: null }; }
  if (live.i >= g.length) live.i = 0;
  const l = live, block = g[l.i], letzter = l.i === g.length - 1;
  l.rest ??= dauer(block);
  const anzeige = el('div', { class: 'uhr', role: 'timer' }), hinweis = el('p', { class: 'leise', role: 'status' });
  const gehe = i => { l.i = i; l.folgen = false; l.rest = dauer(g[i]); l.ende = null; l.gemeldet = false; platz(id); scrollTo(0, 0); };
  /* Ein Knopf für alles: starten, anhalten, weiterlaufen. Folgt die Anzeige der Uhrzeit, hält er sie an. */
  const los = el('button', { type: 'button', class: 'riesig', onclick: () => {
    if (l.folgen) { const p = nachUhr(t, g); l.folgen = false; if (p?.i === l.i) l.rest = p.rest; else if (p?.vorher) { l.rest = dauer(block); l.ende = Date.now() + l.rest * 1000; } return platz(id); }
    if (l.ende) { l.rest = (l.ende - Date.now()) / 1000; l.ende = null; } else l.ende = Date.now() + l.rest * 1000; tick();
  } });
  const G = gruppenPlan(id), zugleich = gleichzeitig(G, l.i), auch = zugleich ? g[zugleich.mit].filter(x => x.block !== 'go') : [], dabei = [...block, ...auch];
  const inhalte = dabei.map(x => teilInhalt(x, true)), naechster = g[l.i + 1], folgenMoeglich = nachUhr(t, g), schluss = letzter && !t.vorlage && meins(t);
  const paar = t.platz?.gruppen && gruppenPaar(id), j = paar ? paar.indexOf(block[0]) : -1, gruppen = zugleich ? el('ul', { class: 'wer' }, ...G.gruppen.map(q => { const { inhalt, trainer } = q.halb[zugleich.h]; return el('li', {}, el('strong', {}, `Gruppe ${q.name}: `), `Trainer ${trainer}, ${nennen(g[G.halb[inhalt][zugleich.k]][0])}`); })) : j < 0 ? null : el('p', {}, el('strong', {}, j ? 'Gruppen wechseln. ' : 'Zwei Gruppen. '), `Gruppe ${j ? 2 : 1} ist hier, Gruppe ${j ? 1 : 2} bei «${nennen(paar[1 - j])}».`);
  const segmente = el('div', { class: 'segmente', 'aria-hidden': 'true' }, ...g.map((s, i) => { const e = el('span', { class: i < l.i ? 'war' : i === l.i ? 'jetzt' : '' }); e.style.flexGrow = Math.max(1, dauer(s)); return e; }));

  zeige(el('header', { class: 'platzkopf' }, el('a', { class: 'rund', href: t.vorlage ? `#training/${id}` : '#', 'aria-label': 'Platzansicht schliessen' }, icon('zu')), el('strong', {}, `Teil ${l.i + 1} von ${g.length}`), themaKnopf()), segmente,
    el('div', { class: 'platz' }, el('div', { class: 'platzuhr' }, anzeige, hinweis,
      !l.folgen && folgenMoeglich && !folgenMoeglich.fertig ? el('button', { type: 'button', class: 'text', onclick: () => { const p = nachUhr(t, g); l.folgen = true; l.ende = null; l.gemeldet = false; l.i = p?.i ?? 0; l.rest = null; platz(id); } }, 'Der Uhrzeit folgen') : null),
    el('div', { class: 'platzinhalt' }, el('p', { class: 'leise' }, blockName(block[0])), el('h1', { tabindex: '-1' }, teilTitel(block[0]) || blockName(block[0])), gruppen,
      ...inhalte.flatMap((x, i) => [i ? el('h2', { class: 'dazu' }, `${i < block.length ? 'Dazu' : i === block.length ? 'Gleichzeitig' : 'Auch dazu'}: ${nennen(dabei[i])}`) : null, x.leer ? null : x.feld]))),
    el('div', { class: 'fuss' }, el('p', { class: 'leise danach' }, naechster ? `Danach: ${teilTitel(naechster[0]) || blockName(naechster[0])}` : 'Letzter Teil'),
      el('div', { class: 'reihe' }, el('button', { type: 'button', class: 'viereck gross', 'aria-label': 'Vorheriger Teil', disabled: l.i === 0, onclick: () => gehe(l.i - 1) }, icon('links')), los,
        schluss ? el('a', { class: 'viereck gross', href: `#rueckblick/${id}`, 'aria-label': 'Zum Rückblick' }, icon('haken')) : el('button', { type: 'button', class: 'viereck gross', 'aria-label': 'Nächster Teil', disabled: letzter, onclick: () => gehe(l.i + 1) }, icon('rechts')))));
  skizzenZeigen(inhalte.flatMap(x => x.bilder));

  function tick() {
    if (live !== l) return;
    if (l.folgen) {
      const p = nachUhr(t, g);
      if (!p) { l.folgen = false; return platz(id); }
      los.textContent = p.vorher ? 'Jetzt starten' : 'Pause'; los.hidden = !!p.fertig;
      if (p.vorher) { anzeige.textContent = p.vorher >= 3600 ? `${Math.floor(p.vorher / 3600)}:${minSek(p.vorher % 3600)}` : minSek(p.vorher); hinweis.textContent = `Beginn um ${uhr(beginnMinuten(t))} Uhr`; return; }
      if (p.fertig) { if (!l.gemeldet) { l.gemeldet = true; signal(); } anzeige.textContent = '00:00'; hinweis.textContent = 'Das Training ist zu Ende.'; return; }
      if (p.i !== l.i) { l.i = p.i; l.rest = null; signal(); platz(id); return scrollTo(0, 0); }
      anzeige.textContent = minSek(p.rest); hinweis.textContent = 'Folgt der Uhrzeit, mit Ton beim Wechsel.'; return;
    }
    const rest = l.ende ? (l.ende - Date.now()) / 1000 : l.rest;
    anzeige.textContent = rest < 0 ? `+${minSek(-rest)}` : minSek(Math.ceil(rest)); anzeige.classList.toggle('meldung', rest < 0);
    los.textContent = l.ende ? 'Pause' : l.rest < dauer(block) ? 'Weiterlaufen' : 'Zeit starten'; hinweis.textContent = '';
    if (rest <= 0 && l.ende && !l.gemeldet) { l.gemeldet = true; signal(); }
  }
  clearInterval(l.uhr); l.uhr = setInterval(tick, 500); tick(); wachBleiben();
}
