'use strict';
/* Abläufe: aus welchen Teilen ein Training besteht. Welcher Ablauf gilt, erkennt die App an den Teilen, er wird nicht eigens gespeichert.
   «Kinder in Gruppen»: Zwei Hälften mit je zwei Teilen am Stück beim gleichen Trainer. Bis zu fünf Gruppen üben gleichzeitig, immer zwei tauschen nach der ersten Hälfte. */
const ABLAEUFE = {
  gruppen: { name: 'Kinder in Gruppen', text: 'Spielen lernen und Spiel im Wechsel, mit 1 bis 5 Gruppen und Goalietraining. Beginnt 10 Minuten früher mit freiem Spiel.', kinder: true, vor: 10,
    teile: [['fv', 10], ['fs', 10], ['eb', 10], ['we', 2, 'Wechsel in die Gruppen'], ['sl', 15], ['sp', 15], ['we', 2, 'Gruppen tauschen'], ['sl', 15], ['sp', 15], ['we', 1, 'Zusammenkommen'], ['au', 5]] },
  winterthurE: { name: 'Winterthur E', text: 'Spielen und Lernen wechseln sich ab.', kinder: true, teile: [['fs', 10], ['ei', 10], ['sl', 15], ['sp', 15], ['vi', 15], ['sp', 15], ['au', 10]] },
  winterthurF: { name: 'Winterthur F', text: 'Wie E, mit kürzeren Teilen und einem Spiel mehr.', kinder: true, teile: [['fs', 10], ['ei', 10], ['sp', 10], ['sl', 15], ['sp', 10], ['vi', 15], ['sp', 10], ['au', 10]] },
  kinder: { name: 'SFV Kinderfussball', text: 'Ablauf aus Kickstart, mit dem Match am Schluss.', kinder: true, teile: [['ei', 15], ['sp', 15], ['sl', 15], ['vi', 15], ['sp', 20], ['au', 10]] },
  baden: { name: 'Südbaden, E-Jugend', text: 'Vier gleich lange Teile, zusammen 80 Minuten.', kinder: true, teile: [['p1', 20], ['zb', 20], ['sb', 20], ['sp', 20]] },
  jugend: { name: 'SFV Jugend', text: 'Mit Big 4 und Explosivität, der bisherige Ablauf.', teile: [['p1', 12], ['p2', 8], ['p3', 10], ['h1', 15], ['h2', 15], ['sp', 20], ['au', 5]] },
  dfb: { name: 'DFB', text: 'F- bis A-Jugend. 60 von 90 Minuten sind kleine Spiele.', teile: [['p1', 15], ['sb', 30], ['zb', 15], ['sb', 30]] } };
const TEXTFEST = { fv: 'Freiwillig, Kinder kommen dazu', fs: 'Alle sind da' }, GOALIES = ['Goalies Gruppe 1', 'Goalies Gruppe 2'];
const vonSelbst = new Set([...Object.values(TEXTFEST), ...GOALIES, ...Object.values(ABLAEUFE).flatMap(a => a.teile.map(x => x[2]))].filter(Boolean));
const ablaufVon = id => { const folge = schritte(id).map(s => s[0].block).join(); return Object.keys(ABLAEUFE).find(k => ABLAEUFE[k].teile.map(x => x[0]).join() === folge) || null; };
const vorVon = id => ABLAEUFE[ablaufVon(id)]?.vor || 0;
const spaeter = (beginn, um) => { if (!beginn || !um) return beginn; const m = +beginn.slice(0, 2) * 60 + +beginn.slice(3, 5) + um; return m < 0 || m >= 1440 ? beginn : `${uhr(m)}:00`; };
const kinderTeam = team_id => { const n = +(bib.roh.teams.find(x => x.id === team_id)?.name.match(/\d+/)?.[0] ?? 99); return n >= 5 && n <= 11; };
/* Ein neues Training übernimmt den Ablauf vom letzten Training desselben Teams. */
const ablaufFuerTeam = team_id => { const t = bib.roh.trainings.filter(x => !x.vorlage && meins(x) && x.team_id === team_id && ablaufVon(x.id)).sort((a, b) => b.datum.localeCompare(a.datum))[0]; return t ? ablaufVon(t.id) : 'jugend'; };
/* Die leeren Teile eines Ablaufs, mit den Goalies neben beiden Hälften. */
function ablaufTeile(id, key) {
  let g = 0; const { teile } = ABLAEUFE[key];
  return teile.map(([block, minuten, titel], i) => [leererTeil(id, 0, block, { minuten, titel: titel || TEXTFEST[block] || '' }), ...(key === 'gruppen' && teile[i - 1]?.[0] === 'we' && teile[i + 1]?.[0] === 'sp' ? [leererTeil(id, 0, 'go', { titel: GOALIES[g++] })] : [])]);
}

/* Die zwei Hälften: [[Schritt, Schritt], [Schritt, Schritt]] als Nummern in schritte(id). Gibt es nur, wenn dazwischen ein Wechsel steht. */
function haelften(id) {
  const g = schritte(id).map(s => s[0].block), i = g.findIndex((b, n) => b === 'we' && g[n + 3] === 'we' && g[n + 6] === 'we');
  const halb = i < 0 ? [] : [[i + 1, i + 2], [i + 4, i + 5]]; return halb.length && halb.flat().every(n => BLOECKE[g[n]]?.bereich === 'Hauptteil') ? halb : null;
}
const MINKINDER = 6, MAXGRUPPEN = 5;
/* Wer wann bei welchem Trainer ist. Immer zwei Gruppen tauschen. Bleibt eine übrig, behält sie ihren Trainer, und er macht beide Inhalte. */
function gruppenPlan(id) {
  const halb = haelften(id); if (!halb) return null;
  const t = trainingVon(id), personen = anzahlFuer(t), stab = Math.min(8, t.platz?.stab || anmeldungZu(t)?.staff || 2), vorschlag = Math.max(1, Math.min(MAXGRUPPEN, stab, Math.floor(personen / MINKINDER))), n = Math.min(MAXGRUPPEN, t.platz?.gruppenzahl || vorschlag);
  const gruppen = Array.from({ length: n }, (_, i) => ({ name: 'ABCDE'[i], personen: Math.floor(personen / n) + (i < personen % n ? 1 : 0), halb: [0, 1].map(h => ({ inhalt: (i + h) % 2, trainer: h && !(i === n - 1 && n % 2) ? (i ^ 1) + 1 : i + 1 })) }));
  return { halb, personen, stab, vorschlag, n, gruppen };
}
/* Der Schritt, der gleichzeitig läuft: { h Hälfte, k Teil der Hälfte, mit Schritt der anderen Hälfte }. */
function gleichzeitig(G, i) { if (!G || G.n < 2) return null; const h = G.halb.findIndex(x => x.includes(i)), k = h < 0 ? -1 : G.halb[h].indexOf(i); return h < 0 ? null : { h, k, mit: G.halb[1 - h][k] }; }

/* Das Bild mit den Gruppen nebeneinander. */
function gruppenBild(id) {
  const G = gruppenPlan(id); if (!G) return null;
  const t = trainingVon(id), g = schritte(id), b = beginnMinuten(t), z = zeiten(g.map(s => ({ minuten: dauer(s) / 60 }))), wann = i => b === null ? `${z[i].von}′` : uhr(b + z[i].von), lang = i => dauer(g[i]) / 60;
  const kasten = (x, min, klasse, text) => { const e = el('div', { class: `gteil ${klasse || ''}` }, el('strong', {}, min ? `${min}′ ` : '', blockName(x)), ...[text].flat().filter(Boolean).map(s => el('span', {}, s))); e.style.minHeight = `${Math.max(min < 4 ? 24 : 40, min * 4)}px`; return e; };
  const klasse = x => x.block === 'we' ? 'wechsel' : x.block === 'fv' ? 'frei' : ['vi', 'sl', 'sp', 'fs'].includes(x.block) ? x.block : ['ei', 'eb'].includes(x.block) ? 'ei' : bereichKlasse(x);
  const zeilen = [];
  for (let i = 0; i < g.length; i++) {
    const h = G.halb.findIndex(x => x[0] === i), [x] = g[i];
    if (h < 0) { zeilen.push(el('div', { class: 'gzeile' }, el('span', { class: 'von' }, wann(i)), kasten(x, lang(i), klasse(x), x.block === 'we' ? teilTitel(x) : teilTitel(x) || 'Noch offen'))); continue; }
    const goalies = [...g[i], ...g[i + 1]].filter(y => y.block === 'go');
    zeilen.push(el('div', { class: 'gzeile' }, el('span', { class: 'von' }, wann(i)), el('div', { class: 'gspalten' }, ...G.gruppen.map(q => { const { inhalt, trainer } = q.halb[h]; return el('div', { class: 'gspalte' }, ...[0, 1].map(k => { const y = g[G.halb[inhalt][k]][0]; return kasten(y, lang(G.halb[h][k]), klasse(y), [k ? '' : `${G.n > 1 ? `Gruppe ${q.name}, ${q.personen} Kinder` : `Alle ${q.personen} Kinder`}`, k ? '' : `Trainer ${trainer}`, teilTitel(y) || 'Noch offen']); })); }),
      ...(goalies.length ? [el('div', { class: 'goalies' }, el('span', {}, goalies.map(teilTitel).join(', ') || 'Goalies'))] : []))));
    i++;
  }
  const bild = el('div', { class: 'gbild', tabindex: '0', role: 'group', 'aria-label': 'Ablauf mit Gruppen' }, ...zeilen); bild.style.setProperty('--n', G.n); return bild;
}
/* Anzahl Trainer und Gruppen wählen. «neu» zeichnet die Seite neu und setzt den Fokus wieder. */
function gruppenWahl(id, neu) {
  const G = gruppenPlan(id), t = trainingVon(id); if (!G) return null;
  const setze = (felder, fokus) => { aendere('trainings', t, { platz: { ...t.platz, ...felder } }); neu(fokus); };
  const stab = d => el('button', { type: 'button', class: 'viereck', id: `g-stab${d}`, 'aria-label': d < 0 ? 'Ein Trainer weniger' : 'Ein Trainer mehr', disabled: G.stab + d < 1 || G.stab + d > 8, onclick: () => setze({ stab: G.stab + d, gruppenzahl: null }, `#g-stab${d}`) }, icon(d < 0 ? 'minus' : 'plus'));
  const hinweis = G.n > G.stab ? `Für ${G.n} Gruppen ${G.n - G.stab === 1 ? 'fehlt ein' : `fehlen ${G.n - G.stab}`} Trainer. Vorschlag: ${G.vorschlag}.` : G.personen / G.n < 4 ? `Weniger als 4 Kinder in einer Gruppe. Vorschlag: ${G.vorschlag}.` : G.n === G.vorschlag ? `Vorschlag für ${G.personen} Kinder: höchstens eine Gruppe pro Trainer, mindestens ${MINKINDER} Kinder pro Gruppe.` : `Selber gewählt. Vorschlag: ${G.vorschlag}.`;
  return el('div', { class: 'stapel' }, el('div', { class: 'zeile' }, el('span', { class: 'beschriftung' }, 'Trainer, ohne Goalietrainer'), el('div', { class: 'reihe' }, stab(-1), el('strong', { class: 'stab' }, String(G.stab)), stab(1))),
    el('div', {}, el('span', { class: 'beschriftung' }, 'Gruppen'), el('div', { class: 'fuenfe', role: 'group', 'aria-label': 'Gruppen' }, ...[1, 2, 3, 4, 5].map(n => el('button', { type: 'button', class: 'wahl', id: `g-${n}`, 'aria-pressed': String(n === G.n), onclick: () => setze({ gruppenzahl: n }, `#g-${n}`) }, String(n))))),
    el('p', { class: 'leise', role: 'status' }, hinweis));
}

/* Ablauf wechseln. Geplante Übungen wandern in den passenden Teil. Was keinen Platz hat, steht in «verloren». */
const AUCH = { eb: ['ei', 'p1', 'vi', 'p2', 'p3'], ei: ['eb', 'p1', 'p2'], p1: ['eb', 'ei', 'p2'], p2: ['ei', 'eb', 'fs'], p3: ['vi'], vi: ['p3', 'eb'], sl: ['h1', 'h2', 'zb', 'sb'], h1: ['sl', 'sb', 'zb'], h2: ['zb', 'sp', 'sb', 'sl', 'vi'], sb: ['h1', 'h2', 'sp', 'sl'], zb: ['h2', 'sl', 'p3', 'vi'], sp: ['sb', 'sp', 'h2', 'h1', 'p2'] };
const hatInhalt = x => !!(x.uebung_id || x.titel && !vonSelbst.has(x.titel) || x.notiz || x.material || x.organisation !== null || x.beschreibung !== null || x.coaching !== null || x.variationen !== null);
function ablaufPlan(id, key) {
  const alt = schritte(id).map(s => s.filter(hatInhalt)).filter(s => s.length), frei = new Set(alt), neu = ablaufTeile(id, key), nimmt = new Map();
  const passend = (s, block) => s[0].block === block;
  /* Gleiche Teile zuerst und von hinten: Das letzte Spiel bleibt das letzte Spiel. */
  for (const s of [...neu].reverse()) { const a = [...alt].reverse().find(a => frei.has(a) && passend(a, s[0].block)); if (a) { frei.delete(a); nimmt.set(s, a); } }
  /* Dann das Ähnlichste: zuerst überall die erste Wahl, danach die zweite. */
  for (let wahl = 0; wahl < 5; wahl++) for (const s of neu) { const block = !nimmt.has(s) && AUCH[s[0].block]?.[wahl], a = block && alt.find(a => frei.has(a) && passend(a, block)); if (a) { frei.delete(a); nimmt.set(s, a); } }
  return { neu, nimmt, verloren: [...frei].flat().filter(x => x.uebung_id || x.titel || x.notiz), behalten: new Set([...nimmt.values()].flat()) };
}
async function ablaufWechseln(id, key) {
  const t = trainingVon(id), vorher = vorVon(id), { neu, nimmt, behalten } = ablaufPlan(id, key), dazu = [], liste = [], alte = teileVon(id).filter(x => !behalten.has(x));
  for (const s of neu) { const a = nimmt.get(s) || [], rest = s.slice(1); a.forEach((x, i) => liste.push([x, { block: x.block === 'go' ? 'go' : s[0].block, minuten: i ? 0 : s[0].minuten }])); for (const x of a.length ? rest : s) { liste.push([x, {}]); dazu.push(x); } }
  liste.forEach(([x, f], i) => { f.pos = i + 1; if (dazu.includes(x)) x.pos = i + 1; });
  if (dazu.length) { const { error } = await db.from('training_teile').insert(dazu); if (error) return fehlertext(error); }
  if (alte.length) {
    alte.forEach(x => offen.delete(`training_teile/${x.id}`)); const { error } = await db.from('training_teile').delete().in('id', alte.map(x => x.id));
    if (error) { if (dazu.length) await db.from('training_teile').delete().in('id', dazu.map(x => x.id)); return fehlertext(error); }
  }
  bib.roh.teile = [...bib.roh.teile.filter(x => !alte.includes(x)), ...dazu];
  for (const [x, f] of liste) { const anders = Object.fromEntries(Object.entries(f).filter(([k, v]) => x[k] !== v)); if (Object.keys(anders).length) aendere('training_teile', x, anders); }
  const um = (ABLAEUFE[key].vor || 0) - vorher; if (um) aendere('trainings', t, { minuten: t.minuten + um, ...(t.beginn ? { beginn: spaeter(t.beginn, -um) } : {}) });
  merken(); return '';
}

/* Auswahl beim Planen: alle Abläufe mit Zeitbalken, dazu die Gruppen. */
function ablaufFeld(id, neu) {
  const t = trainingVon(id), jetzt = ablaufVon(id), b = bauFuer(id), kinder = kinderTeam(t.team_id), status = el('p', { role: 'status', class: 'meldung' }), frage = el('div');
  const balken = key => el('span', { class: 'ablauf klein', 'aria-hidden': 'true' }, ...ABLAEUFE[key].teile.map(([block, min]) => { const e = el('span', { class: bereichKlasse({ block }) + (block === 'fv' ? ' frei' : '') }, min < 5 ? '' : String(min)); e.style.flexGrow = min; return e; }));
  const tun = async key => { frage.replaceChildren(); wahl.querySelectorAll('button').forEach(k => { k.disabled = true; }); const fehler = await ablaufWechseln(id, key); if (fehler) { wahl.querySelectorAll('button').forEach(k => { k.disabled = false; }); status.textContent = fehler; return; }
    b.an = null; b.alt = []; b.neu = new Set(); b.ablaufOffen = false; b.text = `Neuer Ablauf: ${ABLAEUFE[key].name}.`; neu('#p-ablauf summary'); };
  const waehle = key => {
    if (key === jetzt) return; const { verloren } = ablaufPlan(id, key); if (!verloren.length) return tun(key);
    const ja = el('button', { type: 'button', onclick: () => tun(key) }, 'Trotzdem wechseln');
    frage.replaceChildren(el('section', { class: 'kasten', 'aria-label': 'Ablauf wechseln' }, el('p', {}, `Im Ablauf «${ABLAEUFE[key].name}» ist dafür kein Platz: ${verloren.map(x => `«${nennen(x)}»`).join(', ')}. ${verloren.length === 1 ? 'Dieser Teil fällt' : 'Diese Teile fallen'} weg.`), el('div', { class: 'paar' }, ja, el('button', { type: 'button', class: 'zweit', onclick: () => { frage.replaceChildren(); $(`#ablauf-${key}`)?.focus(); } }, 'Abbrechen')))); ja.focus();
  };
  const reihe = ab => Object.keys(ABLAEUFE).filter(k => !!ABLAEUFE[k].kinder === ab).map(k => el('button', { type: 'button', class: 'ablaufwahl', id: `ablauf-${k}`, 'aria-pressed': String(k === jetzt), onclick: () => waehle(k) }, el('strong', {}, ABLAEUFE[k].name), el('span', { class: 'leise' }, ABLAEUFE[k].text), balken(k)));
  const teil = ab => [el('h3', {}, ab ? 'Kinderfussball' : 'Jugend'), ...reihe(ab)], wahl = el('div', { class: 'stapel' }, ...teil(kinder), ...teil(!kinder));
  const gruppen = gruppenWahl(id, neu);
  return el('div', {}, el('details', { class: 'kasten angaben', id: 'p-ablauf', open: !!b.ablaufOffen, ontoggle: e => { b.ablaufOffen = e.target.open; } }, el('summary', {}, `Ablauf: ${jetzt ? ABLAEUFE[jetzt].name : 'eigener'}`), wahl, frage, status),
    gruppen ? el('details', { class: 'kasten angaben', open: b.gruppenOffen !== false, ontoggle: e => { b.gruppenOffen = e.target.open; } }, el('summary', {}, 'Gruppen und Trainer'), gruppen, gruppenBild(id)) : null);
}
