'use strict';
/* Abläufe: aus welchen Teilen ein Training besteht. Welcher Ablauf gilt, erkennt die App an den Teilen, er wird nicht eigens gespeichert.
   «FCF Kinderfussball Pool»: Spiel in Gruppen, Trinkpause, zwei Runden Spielen lernen, Schlussspiel. Beim Lernen tauschen je zwei Gruppen das Feld, eine übrige bleibt bei ihrem Trainer.
   Ein Teil mit 0 Minuten läuft gleichzeitig mit dem Teil davor. */
const ABLAEUFE = {
  gruppen: { name: 'FCF Kinderfussball Pool', text: 'Mit 1 bis 5 Gruppen, einer Übung pro Trainer und Goalietraining. Beginnt 15 Minuten früher mit freiwilligem Spiel.', kinder: true, vor: 15,
    teile: [['fv', 15], ['fs', 5], ['eb', 10], ['go', 0, 'Goalies Gruppe 1'], ['sp', 15], ['tr', 5], ['sl', 15], ['go', 0, 'Goalies Gruppe 2'], ['sl', 15], ['sp', 20], ['au', 5]] },
  winterthurE: { name: 'Winterthur E', text: 'Spielen und Lernen wechseln sich ab.', kinder: true, teile: [['fs', 10], ['ei', 10], ['sl', 15], ['sp', 15], ['vi', 15], ['sp', 15], ['au', 10]] },
  winterthurF: { name: 'Winterthur F', text: 'Wie E, mit kürzeren Teilen und einem Spiel mehr.', kinder: true, teile: [['fs', 10], ['ei', 10], ['sp', 10], ['sl', 15], ['sp', 10], ['vi', 15], ['sp', 10], ['au', 10]] },
  kinder: { name: 'SFV Kinderfussball', text: 'Ablauf aus Kickstart, mit dem Match am Schluss.', kinder: true, teile: [['ei', 15], ['sp', 15], ['sl', 15], ['vi', 15], ['sp', 20], ['au', 10]] },
  baden: { name: 'Südbaden, E-Jugend', text: 'Vier gleich lange Teile, zusammen 80 Minuten.', kinder: true, teile: [['p1', 20], ['zb', 20], ['sb', 20], ['sp', 20]] },
  jugend: { name: 'SFV Jugend', text: 'Mit Big 4 und Explosivität, der bisherige Ablauf.', teile: [['p1', 12], ['p2', 8], ['p3', 10], ['h1', 15], ['h2', 15], ['sp', 20], ['au', 5]] },
  dfb: { name: 'DFB', text: 'F- bis A-Jugend. 60 von 90 Minuten sind kleine Spiele.', teile: [['p1', 15], ['sb', 30], ['zb', 15], ['sb', 30]] } };
const START = { box: ['Battlebox', 'Battlebox, Kinder kommen dazu'], skills: ['Ballhandling/Skills', 'Ballhandling/Skills, Kinder kommen dazu'] };
const TEXTFEST = { fv: START.box[1], fs: 'Alle sind da', tr: 'Wer fertig ist: Ballhandling/Skills' };
const vonSelbst = new Set([...Object.values(TEXTFEST), START.skills[1], 'Freiwillig, Kinder kommen dazu', 'Wechsel in die Gruppen', 'Gruppen tauschen', 'Zusammenkommen', ...Object.values(ABLAEUFE).flatMap(a => a.teile.map(x => x[2]))].filter(Boolean));
const ablaufVon = id => { const folge = schritte(id).map(s => s[0].block).join(); return Object.keys(ABLAEUFE).find(k => ABLAEUFE[k].teile.filter(x => x[1]).map(x => x[0]).join() === folge) || null; };
const vorVon = id => ABLAEUFE[ablaufVon(id)]?.vor || 0;
const spaeter = (beginn, um) => { if (!beginn || !um) return beginn; const m = +beginn.slice(0, 2) * 60 + +beginn.slice(3, 5) + um; return m < 0 || m >= 1440 ? beginn : `${uhr(m)}:00`; };
const kinderTeam = team_id => { const n = +(bib.roh.teams.find(x => x.id === team_id)?.name.match(/\d+/)?.[0] ?? 99); return n >= 5 && n <= 11; };
/* Ein neues Training übernimmt den Ablauf vom letzten Training desselben Teams. */
const ablaufFuerTeam = team_id => { const t = bib.roh.trainings.filter(x => !x.vorlage && meins(x) && x.team_id === team_id && ablaufVon(x.id)).sort((a, b) => b.datum.localeCompare(a.datum))[0]; return t ? ablaufVon(t.id) : 'jugend'; };
/* Skills sind Übungen der Gruppe «Ballhandling/Skills». Vorgeschlagen werden die, die am längsten nicht dran waren, möglichst aus verschiedenen Gruppen (Finten, Jonglieren, Ballkontrolle). */
const istSkill = u => !!u && /^Ballhandling\/Skills/.test(u.gruppe || ''), SKILLS = 3;
function skillVorschlag(ohne = new Set()) {
  const datum = new Map(bib.roh.trainings.filter(t => !t.vorlage && meins(t)).map(t => [t.id, t.datum])), zuletzt = new Map();
  for (const x of bib.roh.teile) { const d = datum.get(x.training_id); if (d && x.uebung_id && d > (zuletzt.get(x.uebung_id) || '')) zuletzt.set(x.uebung_id, d); }
  const liste = bib.uebungen.filter(u => istSkill(u) && !ohne.has(u.id)).sort((a, b) => (zuletzt.get(a.id) || '').localeCompare(zuletzt.get(b.id) || '') || a.id.localeCompare(b.id, 'de', { numeric: true })), gruppen = new Set(), erste = liste.filter(u => !gruppen.has(u.gruppe) && gruppen.add(u.gruppe));
  return [...new Set([...erste.slice(0, SKILLS), ...liste])].slice(0, SKILLS).map(u => u.id);
}
/* Die Skills eines Teils gegen die nächsten tauschen, oder mit «nur weg» entfernen. */
async function skillsSetzen(id, block, weg) {
  const s = schritte(id).find(s => s[0].block === block); if (!s) return '';
  const alt = s.slice(1).filter(x => istSkill(uebungVon(x))), ids = weg ? [] : skillVorschlag(new Set(teileVon(id).map(x => x.uebung_id))), neu = ids.map((uebung_id, i) => leererTeil(id, s[0].pos + 1 + i, block, { uebung_id, minuten: 0 }));
  if (!weg && !neu.length) return alt.length ? 'Es gibt keine weiteren Skills in der Sammlung.' : 'In der Sammlung sind noch keine Übungen «Ballhandling/Skills».';
  if (neu.length) { const { error } = await db.from('training_teile').insert(neu); if (error) return fehlertext(error); }
  if (alt.length) { alt.forEach(x => offen.delete(`training_teile/${x.id}`)); const { error } = await db.from('training_teile').delete().in('id', alt.map(x => x.id)); if (error) { if (neu.length) await db.from('training_teile').delete().in('id', neu.map(x => x.id)); return fehlertext(error); } }
  const rest = teileVon(id).filter(x => !alt.includes(x)), ab = rest.indexOf(s[0]) + 1, folge = [...rest.slice(0, ab), ...neu, ...rest.slice(ab)];
  bib.roh.teile = [...bib.roh.teile.filter(x => !alt.includes(x)), ...neu]; folge.forEach((x, i) => { if (x.pos !== i + 1) aendere('training_teile', x, { pos: i + 1 }); });
  merken(); return '';
}
/* Die leeren Teile eines Ablaufs, in Schritten: Teile mit 0 Minuten gehören zum Teil davor. */
function ablaufTeile(id, key) {
  const g = []; for (const [block, minuten, titel] of ABLAEUFE[key].teile) { const x = leererTeil(id, 0, block, { minuten, titel: titel || TEXTFEST[block] || '' }); if (minuten) g.push([x]); else g.at(-1).push(x); if (block === 'tr') g.at(-1).push(...skillVorschlag().map(uebung_id => leererTeil(id, 0, 'tr', { uebung_id, minuten: 0 }))); } return g;
}

const MINKINDER = 6, MAXGRUPPEN = 5, FELDMAX = 12;
/* Schlussspiel: höchstens 6 gegen 6. Der Rest spielt auf dem nächsten Feld, dort sind es mindestens 4. */
const schlussFelder = k => { const f = []; while (k > FELDMAX) { f.push(FELDMAX); k -= FELDMAX; } if (f.length && k < 4) { f[f.length - 1] -= 4 - k; k = 4; } f.push(k); return f; };
/* Wer wann wo ist, oder null, wenn das Training keinen Ablauf in Gruppen hat. Zahlen sind Nummern in schritte(id).
   Je zwei Gruppen tauschen nach der ersten Lernrunde: Die Kinder wechseln das Feld, der Trainer macht seine Übung zweimal. Übung 1 gehört zu Trainer 1.
   Ist die Zahl ungerade, bleibt die letzte Gruppe bei ihrem Trainer. Er macht zwei Übungen nacheinander und stellt dazwischen um. */
function gruppenPlan(id) {
  const g = schritte(id), folge = g.map(s => s[0].block), spiel = folge.findIndex((_, i) => folge.slice(i, i + 5).join() === 'sp,tr,sl,sl,sp'); if (spiel < 0) return null;
  const t = trainingVon(id), personen = anzahlFuer(t), stab = Math.min(8, t.platz?.stab || anmeldungZu(t)?.staff || 2), vorschlag = Math.max(1, Math.min(MAXGRUPPEN, stab, Math.floor(personen / MINKINDER))), n = Math.min(MAXGRUPPEN, t.platz?.gruppenzahl || vorschlag);
  const lernen = [spiel + 2, spiel + 3], [a, b] = lernen.map(i => g[i].filter(x => x.block !== 'go')), uebungen = [a[0], b[0], ...a.slice(1), ...b.slice(1)], felder = schlussFelder(personen);
  const gruppen = Array.from({ length: n }, (_, i) => ({ name: 'ABCDE'[i], personen: Math.floor(personen / n) + (i < personen % n ? 1 : 0), bleibt: n % 2 === 1 && i === n - 1, trainer: [i, i, n % 2 && i === n - 1 ? i : i ^ 1].map(x => x + 1) }));
  return { spiel, pause: spiel + 1, lernen, schluss: spiel + 4, uebungen, personen, stab, vorschlag, n, soviel: n + n % 2, gruppen, felder: felder.map((p, i) => ({ p, trainer: gruppen.map((_, j) => j + 1).filter(j => (j - 1) % felder.length === i) })) };
}
const uebungNr = (G, q, runde) => q.trainer[runde + 1] + (q.bleibt ? runde : 0);
const tauschText = G => { const fest = G.gruppen.find(q => q.bleibt), paare = G.gruppen.filter((q, i) => !q.bleibt && i % 2 === 0).map(q => `${q.name} und ${G.gruppen[G.gruppen.indexOf(q) + 1].name}`); return `${paare.join(', ')} tauschen das Feld.${fest ? ` ${fest.name} bleibt, Trainer ${fest.trainer[2]} stellt die Übung um.` : ''}`; };
const gegen = p => `${Math.ceil(p / 2)} gegen ${Math.floor(p / 2)}`, trainerText = l => l.length ? `Trainer ${l.join(' und ')}` : 'ohne eigenen Trainer';
/* Das Goalietraining dauert bis zur nächsten Goaliegruppe oder bis zum Schlussspiel: [{ x, von, bis }]. */
function goalieZeiten(id, G) { const l = schritte(id).slice(0, G.schluss).flatMap((s, i) => s.filter(x => x.block === 'go').slice(0, 1).map(x => ({ x, von: i }))); l.forEach((q, i) => { q.bis = l[i + 1]?.von ?? G.schluss; }); return l; }
/* Was in einem Schritt für Gruppen, Felder und Goalies gilt: { titel, liste, teile }. «teile» sind die Übungen, die gleichzeitig laufen, mit Überschrift. */
function gruppenSchritt(id, i) {
  const G = gruppenPlan(id); if (!G) return null;
  const s = schritte(id)[i], runde = G.lernen.indexOf(i), liste = [], ohne = s.filter(x => x.block !== 'go'); let teile = ohne.map((x, n) => ({ x, kopf: n ? `Dazu: ${nennen(x)}` : '' })), titel = '';
  const name = q => G.n > 1 ? `Gruppe ${q.name}, ${q.personen} Kinder` : 'Alle zusammen';
  if (i === G.spiel) for (const q of G.gruppen) liste.push([name(q), `Trainer ${q.trainer[0]}`]);
  if (runde >= 0) {
    if (runde && G.n > 1) liste.push(['Wechsel', tauschText(G)]);
    for (const q of G.gruppen) { const nr = uebungNr(G, q, runde), x = G.uebungen[nr - 1]; liste.push([name(q), `Trainer ${q.trainer[runde + 1]}, ${x ? `Übung ${nr}${teilTitel(x) ? `: ${teilTitel(x)}` : ''}` : `Übung ${nr} fehlt noch`}`]); }
    if (G.n > 1) { titel = `Spielen lernen, Runde ${runde + 1}`; const jetzt = new Map(G.gruppen.map(q => [uebungNr(G, q, runde) - 1, q.trainer[runde + 1]])); teile = G.uebungen.map((x, n) => ({ x, kopf: jetzt.has(n) ? `Übung ${n + 1}, Trainer ${jetzt.get(n)}: ${teilTitel(x) || 'noch offen'}` : `Dazu: ${nennen(x)}` })).filter((q, n) => jetzt.has(n) || n >= G.soviel && ohne.includes(q.x)); }
  }
  if (i === G.schluss) G.felder.forEach((f, n) => liste.push([G.felder.length > 1 ? `Feld ${n + 1}` : 'Ein Feld', `${gegen(f.p)}, ${trainerText(f.trainer)}`]));
  const go = goalieZeiten(id, G).find(q => q.von <= i && i < q.bis); if (go) { liste.push([teilTitel(go.x) || 'Goalies', 'beim Goalietrainer']); if (go.von === i && hatInhalt(go.x)) teile.push({ x: go.x, kopf: nennen(go.x) }); }
  return { titel, liste, teile };
}
/* Jeder Trainer braucht beim Lernen eine Übung, der mit der übrigen Gruppe zwei: fehlende als offene Teile anlegen, leere überzählige entfernen. */
async function uebungenAngleichen(id) {
  const G = gruppenPlan(id); if (!G) return '';
  const fehlt = G.soviel - G.uebungen.length, zuviel = G.uebungen.slice(G.soviel).filter(x => !x.minuten && !hatInhalt(x));
  if (fehlt > 0) {
    const letzter = schritte(id)[G.lernen[1]].at(-1), neu = Array.from({ length: fehlt }, (_, i) => leererTeil(id, letzter.pos + 1 + i, 'sl', { minuten: 0 })), { error } = await db.from('training_teile').insert(neu); if (error) return fehlertext(error);
    for (const x of teileVon(id).filter(x => x.pos > letzter.pos)) aendere('training_teile', x, { pos: x.pos + fehlt }); bib.roh.teile.push(...neu);
  } else if (zuviel.length) {
    zuviel.forEach(x => offen.delete(`training_teile/${x.id}`)); const { error } = await db.from('training_teile').delete().in('id', zuviel.map(x => x.id)); if (error) return fehlertext(error);
    bib.roh.teile = bib.roh.teile.filter(x => !zuviel.includes(x));
  }
  merken(); return '';
}

/* Das Bild mit den Gruppen nebeneinander und den Goalies als Balken daneben. */
function gruppenBild(id) {
  const G = gruppenPlan(id); if (!G) return null;
  const t = trainingVon(id), g = schritte(id), b = beginnMinuten(t), z = zeiten(g.map(s => ({ minuten: dauer(s) / 60 }))), lang = i => dauer(g[i]) / 60, go = goalieZeiten(id, G);
  const kasten = (kopf, min, klasse, ...text) => { const e = el('div', { class: `gteil ${klasse}` }, el('strong', {}, `${min}′ `, kopf), ...text.filter(Boolean).map(s => el('span', {}, s))); e.style.minHeight = `${Math.max(40, min * 4)}px`; return e; };
  const klasse = x => ({ fv: 'frei', tr: 'ei', eb: 'ei', ei: 'ei' })[x.block] || (['vi', 'sl', 'sp', 'fs'].includes(x.block) ? x.block : bereichKlasse(x)), name = q => G.n > 1 ? `Gruppe ${q.name}, ${q.personen} Kinder` : `Alle ${q.personen} Kinder`;
  const bild = el('div', { class: 'gbild', tabindex: '0', role: 'group', 'aria-label': 'Ablauf mit Gruppen' }, ...g.map(([x], i) => {
    const runde = G.lernen.indexOf(i), kopf = blockName(x), titel = teilTitel(x);
    const inhalt = i === G.spiel ? G.gruppen.map(q => kasten(kopf, lang(i), 'sp', name(q), `Trainer ${q.trainer[0]}`, titel || 'Noch offen'))
      : runde >= 0 ? G.gruppen.map(q => { const nr = uebungNr(G, q, runde), y = G.uebungen[nr - 1]; return kasten(kopf, lang(i), 'sl', name(q), `Trainer ${q.trainer[runde + 1]}, Übung ${nr}`, y && teilTitel(y) || 'Noch offen'); })
        : i === G.schluss ? G.felder.map((f, n) => { const e = kasten(`${kopf} ${gegen(f.p)}`, lang(i), 'sp', `${G.felder.length > 1 ? `Feld ${n + 1}, ` : ''}${f.p} Kinder mit Goalies`, trainerText(f.trainer), titel || 'Noch offen'); e.style.flexGrow = Math.max(f.p, 7); return e; })
          : [kasten(kopf, lang(i), klasse(x), titel || 'Noch offen')];
    const zeile = el('div', { class: 'gzeile' }, el('span', { class: 'von' }, b === null ? `${z[i].von}′` : uhr(b + z[i].von)), el('div', { class: 'gspalten' }, ...inhalt));
    zeile.style.gridRow = i + 1; if (!go.some(q => q.von <= i && i < q.bis)) zeile.style.gridColumn = '1 / -1'; return zeile;
  }), ...go.map(q => { const e = el('div', { class: 'goalies' }, el('span', {}, teilTitel(q.x) || 'Goalies')); e.style.gridRow = `${q.von + 1} / ${q.bis + 1}`; return e; }));
  bild.style.setProperty('--n', G.n); return bild;
}
/* Anzahl Trainer und Gruppen wählen. «neu» zeichnet die Seite neu und setzt den Fokus wieder. */
function gruppenWahl(id, neu) {
  const G = gruppenPlan(id), t = trainingVon(id); if (!G) return null;
  const fehler = el('p', { role: 'status', class: 'meldung' }), setze = async (felder, fokus) => { aendere('trainings', t, { platz: { ...t.platz, ...felder } }); const f = await uebungenAngleichen(id); if (f) fehler.textContent = f; else neu(fokus); };
  const stab = d => el('button', { type: 'button', class: 'viereck', id: `g-stab${d}`, 'aria-label': d < 0 ? 'Ein Trainer weniger' : 'Ein Trainer mehr', disabled: G.stab + d < 1 || G.stab + d > 8, onclick: () => setze({ stab: G.stab + d, gruppenzahl: null }, `#g-stab${d}`) }, icon(d < 0 ? 'minus' : 'plus'));
  const hinweis = G.n > G.stab ? `Für ${G.n} Gruppen ${G.n - G.stab === 1 ? 'fehlt ein' : `fehlen ${G.n - G.stab}`} Trainer. Vorschlag: ${G.vorschlag}.` : G.personen / G.n < 4 ? `Weniger als 4 Kinder in einer Gruppe. Vorschlag: ${G.vorschlag}.` : G.n === G.vorschlag ? `Vorschlag für ${G.personen} Kinder: höchstens eine Gruppe pro Trainer, mindestens ${MINKINDER} Kinder pro Gruppe.` : `Selber gewählt. Vorschlag: ${G.vorschlag}.`;
  /* Start und Trinkpause: Battlebox oder Ballhandling/Skills, dazu neue Skills vorschlagen. */
  const fv = teileVon(id).find(x => x.block === 'fv' && x.minuten), skills = bib.uebungen.some(istSkill), tun = async (was, fokus) => { const f = await was(); if (f) fehler.textContent = f; else neu(fokus); };
  const start = !fv ? null : el('div', {}, el('span', { class: 'beschriftung' }, 'Start, freiwillig'), el('div', { class: 'paar', role: 'group', 'aria-label': 'Start' }, ...Object.entries(START).map(([k, [name, titel]]) => el('button', { type: 'button', class: 'wahl', id: `g-start-${k}`, 'aria-pressed': String(fv.titel === titel), onclick: () => tun(async () => { const f = k === 'skills' && !skills ? '' : await skillsSetzen(id, 'fv', k !== 'skills'); if (!f) aendere('training_teile', fv, { titel }); return f; }, `#g-start-${k}`) }, name))));
  const andere = skills ? el('button', { type: 'button', class: 'zweit', id: 'g-skills', onclick: () => tun(() => skillsSetzen(id, 'tr'), '#g-skills') }, 'Andere Skills für die Trinkpause') : null;
  return el('div', { class: 'stapel' }, start, el('div', { class: 'zeile' }, el('span', { class: 'beschriftung' }, 'Trainer, ohne Goalietrainer'), el('div', { class: 'reihe' }, stab(-1), el('strong', { class: 'stab' }, String(G.stab)), stab(1))),
    el('div', {}, el('span', { class: 'beschriftung' }, 'Gruppen'), el('div', { class: 'fuenfe', role: 'group', 'aria-label': 'Gruppen' }, ...[1, 2, 3, 4, 5].map(n => el('button', { type: 'button', class: 'wahl', id: `g-${n}`, 'aria-pressed': String(n === G.n), onclick: () => setze({ gruppenzahl: n }, `#g-${n}`) }, String(n))))),
    el('p', { class: 'leise', role: 'status' }, hinweis), G.uebungen.length < G.soviel ? el('button', { type: 'button', class: 'zweit', id: 'g-uebungen', onclick: () => setze({}, '.fuenfe [aria-pressed=true]') }, 'Fehlende Übungen anlegen') : null, andere, fehler);
}

/* Ablauf wechseln. Geplante Übungen wandern in den passenden Teil. Was keinen Platz hat, steht in «verloren». */
const AUCH = { eb: ['ei', 'p1', 'vi', 'p2', 'p3'], ei: ['eb', 'p1', 'p2'], p1: ['eb', 'ei', 'p2'], p2: ['ei', 'eb', 'fs'], p3: ['vi'], vi: ['p3', 'eb'], sl: ['h1', 'h2', 'zb', 'sb'], h1: ['sl', 'sb', 'zb'], h2: ['zb', 'sp', 'sb', 'sl', 'vi'], sb: ['h1', 'h2', 'sp', 'sl'], zb: ['h2', 'sl', 'p3', 'vi'], sp: ['sb', 'sp', 'h2', 'h1', 'p2'] };
const hatInhalt = x => !!(x.uebung_id || x.titel && !vonSelbst.has(x.titel) || x.notiz || x.material || x.organisation !== null || x.beschreibung !== null || x.coaching !== null || x.variationen !== null);
function ablaufPlan(id, key) {
  const alt = schritte(id).map(s => s.filter(x => hatInhalt(x) && !(['tr', 'fv'].includes(x.block) && istSkill(uebungVon(x))))).filter(s => s.length), frei = new Set(alt), neu = ablaufTeile(id, key), nimmt = new Map();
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
  merken(); return uebungenAngleichen(id);
}

/* Auswahl beim Planen: alle Abläufe mit Zeitbalken, dazu die Gruppen. */
function ablaufFeld(id, neu) {
  const t = trainingVon(id), jetzt = ablaufVon(id), b = bauFuer(id), kinder = kinderTeam(t.team_id), status = el('p', { role: 'status', class: 'meldung' }), frage = el('div');
  const balken = key => el('span', { class: 'ablauf klein', 'aria-hidden': 'true' }, ...ABLAEUFE[key].teile.filter(x => x[1]).map(([block, min]) => { const e = el('span', { class: bereichKlasse({ block }) + (block === 'fv' ? ' frei' : '') }, min < 5 ? '' : String(min)); e.style.flexGrow = min; return e; }));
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
