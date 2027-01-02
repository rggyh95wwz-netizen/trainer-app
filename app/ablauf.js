'use strict';
/* Abläufe: aus welchen Teilen ein Training besteht. Welcher Ablauf gilt, erkennt die App an den Teilen, er wird nicht eigens gespeichert.
   «FCF Kinderfussball Pool»: Spiel in Gruppen, Trinkpause, zwei Runden Spielen lernen, Schlussspiel. Beim Lernen machen alle Übung 1 und 2: Je zwei Gruppen tauschen das Feld, eine übrige bleibt bei ihrem Trainer.
   Ein Teil mit 0 Minuten läuft gleichzeitig mit dem Teil davor. */
const ABLAEUFE = {
  gruppen: { name: 'FCF Kinderfussball Pool', text: 'Mit 1 bis 5 Gruppen, einer Übung pro Trainer und Goalietraining. Beginnt 15 Minuten früher mit freiwilligem Spiel.', kinder: true, vor: 15,
    teile: [['fv', 20], ['eb', 10], ['go', 0, 'Goalies Gruppe 1'], ['sp', 15], ['tr', 5], ['sl', 15], ['go', 0, 'Goalies Gruppe 2'], ['sl', 15], ['sp', 20], ['au', 5]] },
  winterthurE: { name: 'Winterthur E', text: 'Spielen und Lernen wechseln sich ab.', kinder: true, teile: [['fs', 10], ['ei', 10], ['sl', 15], ['sp', 15], ['vi', 15], ['sp', 15], ['au', 10]] },
  winterthurF: { name: 'Winterthur F', text: 'Wie E, mit kürzeren Teilen und einem Spiel mehr.', kinder: true, teile: [['fs', 10], ['ei', 10], ['sp', 10], ['sl', 15], ['sp', 10], ['vi', 15], ['sp', 10], ['au', 10]] },
  kinder: { name: 'SFV Kinderfussball', text: 'Ablauf aus Kickstart, mit dem Match am Schluss.', kinder: true, teile: [['ei', 15], ['sp', 15], ['sl', 15], ['vi', 15], ['sp', 20], ['au', 10]] },
  baden: { name: 'Südbaden, E-Jugend', text: 'Vier gleich lange Teile, zusammen 80 Minuten.', kinder: true, teile: [['p1', 20], ['zb', 20], ['sb', 20], ['sp', 20]] },
  jugend: { name: 'SFV Jugend', text: 'Mit Big 4 und Explosivität, der bisherige Ablauf.', teile: [['p1', 12], ['p2', 8], ['p3', 10], ['h1', 15], ['h2', 15], ['sp', 20], ['au', 5]] },
  dfb: { name: 'DFB', text: 'F- bis A-Jugend. 60 von 90 Minuten sind kleine Spiele.', teile: [['p1', 15], ['sb', 30], ['zb', 15], ['sb', 30]] } };
const START = { box: ['Battlebox', 'Battlebox, Kinder kommen dazu'], skills: ['Ballhandling/Skills', 'Ballhandling/Skills, Kinder kommen dazu'] };
const TEXTFEST = { fv: START.box[1], tr: 'Wer fertig ist: Ballhandling/Skills' };
const vonSelbst = new Set([...Object.values(TEXTFEST), 'Alle sind da', START.skills[1], 'Freiwillig, Kinder kommen dazu', 'Wechsel in die Gruppen', 'Gruppen tauschen', 'Zusammenkommen', ...Object.values(ABLAEUFE).flatMap(a => a.teile.map(x => x[2]))].filter(Boolean));
const ablaufVon = id => { const folge = schritte(id).map(s => s[0].block).join().replace(/^fv,fs,/, 'fv,'); return Object.keys(ABLAEUFE).find(k => ABLAEUFE[k].teile.filter(x => x[1]).map(x => x[0]).join() === folge) || null; };
const vorVon = id => ABLAEUFE[ablaufVon(id)]?.vor || 0;
const spaeter = (beginn, um) => { if (!beginn || !um) return beginn; const m = +beginn.slice(0, 2) * 60 + +beginn.slice(3, 5) + um; return m < 0 || m >= 1440 ? beginn : `${uhr(m)}:00`; };
const kinderTeam = team_id => { const n = +(bib.roh.teams.find(x => x.id === team_id)?.name.match(/\d+/)?.[0] ?? 99); return n >= 5 && n <= 11; };
/* Ein neues Training übernimmt den Ablauf vom letzten Training desselben Teams. */
const ablaufFuerTeam = team_id => { const t = bib.roh.trainings.filter(x => !x.vorlage && meins(x) && x.team_id === team_id && ablaufVon(x.id)).sort((a, b) => b.datum.localeCompare(a.datum))[0]; return t ? ablaufVon(t.id) : 'jugend'; };
/* Skills sind Übungen der Gruppe «Ballhandling/Skills». Im Training stehen keine fest: Beim Start mit Skills und in der Trinkpause schlägt die App auf dem Platz jede Minute einen anderen vor. */
const istSkill = u => !!u && /^Ballhandling\/Skills/.test(u.gruppe || ''), SKILLZEIT = 60;
const mitSkills = x => x.minuten > 0 && (x.block === 'tr' || x.block === 'fv' && x.titel === START.skills[1]) && bib.uebungen.some(istSkill);
/* Die Reihenfolge ist zufällig, aber für ein Training immer gleich. So sehen alle Geräte dasselbe. Die Gruppen (Finten, Jonglieren, Ballkontrolle) wechseln sich ab. */
function skillFolge(id) {
  const los = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return (h ^ h >>> 13) >>> 0; };
  const gruppen = new Map(); for (const u of bib.uebungen.filter(istSkill).sort((a, b) => los(id + a.id) - los(id + b.id) || a.id.localeCompare(b.id))) gruppen.set(u.gruppe, [...gruppen.get(u.gruppe) || [], u]);
  const folge = [], reihen = [...gruppen.values()]; for (let i = 0; reihen.some(r => r[i]); i++) folge.push(...reihen.map(r => r[i]).filter(Boolean)); return folge;
}
/* Die Trinkpause macht dort weiter, wo der Start aufgehört hat. */
const skillBeginn = (id, x) => teileVon(id).filter(y => y.pos < x.pos && mitSkills(y)).reduce((s, y) => s + y.minuten, 0);
/* Freiwillig sind die 15 Minuten vor der Trainingszeit. Der Rest vom ersten Teil gehört schon zum Training. */
const FREIWILLIG = 15, freiAnteil = (e, minuten) => { e.style.setProperty('--frei', `${Math.min(100, Math.round(FREIWILLIG / minuten * 100))}%`); return e; };
/* Die leeren Teile eines Ablaufs, in Schritten: Teile mit 0 Minuten gehören zum Teil davor. */
function ablaufTeile(id, key) {
  const g = []; for (const [block, minuten, titel] of ABLAEUFE[key].teile) { const x = leererTeil(id, 0, block, { minuten, titel: titel || TEXTFEST[block] || '' }); if (minuten) g.push([x]); else g.at(-1).push(x); } return g;
}

const MINKINDER = 6, MAXGRUPPEN = 5, FELDMAX = 12;
/* Schlussspiel: höchstens 6 gegen 6. Der Rest spielt auf dem nächsten Feld, dort sind es mindestens 4. */
const schlussFelder = k => { const f = []; while (k > FELDMAX) { f.push(FELDMAX); k -= FELDMAX; } if (f.length && k < 4) { f[f.length - 1] -= 4 - k; k = 4; } f.push(k); return f; };
/* Wer wann wo ist, oder null, wenn das Training keinen Ablauf in Gruppen hat. Zahlen sind Nummern in schritte(id).
   Je zwei Gruppen tauschen nach der ersten Lernrunde: Die Kinder wechseln das Feld, der Trainer macht seine Übung zweimal. Trainer 1, 3 und 5 beginnen mit Übung 1, Trainer 2 und 4 mit Übung 2.
   Ist die Zahl ungerade, bleibt die letzte Gruppe bei ihrem Trainer. Er stellt dazwischen von Übung 1 auf Übung 2 um. */
function gruppenPlan(id) {
  const g = schritte(id), folge = g.map(s => s[0].block), spiel = folge.findIndex((_, i) => folge.slice(i, i + 5).join() === 'sp,tr,sl,sl,sp'); if (spiel < 0) return null;
  const t = trainingVon(id), personen = anzahlFuer(t), stab = Math.min(8, t.platz?.stab || anmeldungZu(t)?.staff || 2), vorschlag = Math.max(1, Math.min(MAXGRUPPEN, stab, Math.floor(personen / MINKINDER))), n = Math.min(MAXGRUPPEN, t.platz?.gruppenzahl || vorschlag);
  const lernen = [spiel + 2, spiel + 3], uebungen = lernen.map(i => g[i][0]), felder = schlussFelder(personen);
  const gruppen = Array.from({ length: n }, (_, i) => ({ name: 'ABCDE'[i], personen: Math.floor(personen / n) + (i < personen % n ? 1 : 0), bleibt: n % 2 === 1 && i === n - 1, trainer: [i, i, n % 2 && i === n - 1 ? i : i ^ 1].map(x => x + 1) }));
  return { spiel, pause: spiel + 1, lernen, schluss: spiel + 4, uebungen, personen, stab, vorschlag, n, gruppen, felder: felder.map((p, i) => ({ p, trainer: gruppen.map((_, j) => j + 1).filter(j => (j - 1) % felder.length === i) })) };
}
const uebungNr = (G, q, runde) => q.bleibt ? runde + 1 : 2 - q.trainer[runde + 1] % 2;
const tauschText = G => { const fest = G.gruppen.find(q => q.bleibt), paare = G.gruppen.filter((q, i) => !q.bleibt && i % 2 === 0).map(q => `${q.name} und ${G.gruppen[G.gruppen.indexOf(q) + 1].name}`); return `${paare.join(', ')} tauschen das Feld.${fest ? ` ${fest.name} bleibt, Trainer ${fest.trainer[2]} stellt auf Übung 2 um.` : ''}`; };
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
    for (const q of G.gruppen) { const nr = uebungNr(G, q, runde), x = G.uebungen[nr - 1]; liste.push([name(q), `Trainer ${q.trainer[runde + 1]}, Übung ${nr}${teilTitel(x) ? `: ${teilTitel(x)}` : ''}`]); }
    if (G.n > 1) { titel = `Spielen lernen, Runde ${runde + 1}`; teile = [...G.uebungen.map((x, n) => ({ x, kopf: `Übung ${n + 1}, ${trainerText(G.gruppen.filter(q => uebungNr(G, q, runde) === n + 1).map(q => q.trainer[runde + 1]).sort())}: ${teilTitel(x) || 'noch offen'}` })), ...teile.slice(1)]; }
  }
  if (i === G.schluss) G.felder.forEach((f, n) => liste.push([G.felder.length > 1 ? `Feld ${n + 1}` : 'Ein Feld', `${gegen(f.p)}, ${trainerText(f.trainer)}`]));
  const go = goalieZeiten(id, G).find(q => q.von <= i && i < q.bis); if (go) { liste.push([teilTitel(go.x) || 'Goalies', 'beim Goalietrainer']); if (go.von === i && hatInhalt(go.x)) teile.push({ x: go.x, kopf: nennen(go.x) }); }
  return { titel, liste, teile };
}
/* Trainings aus einer früheren Version angleichen: Das freie Spiel ist ein Teil statt zwei, Skills stehen nicht mehr fest im Training, und es gibt nur Übung 1 und 2. */
const altesFreiesSpiel = id => { const g = schritte(id); return g[0]?.[0].block === 'fv' && g[1]?.[0].block === 'fs' && !hatInhalt(g[1][0]) && g[1].length === 1 ? g : null; };
async function uebungenAngleichen(id) {
  const G = gruppenPlan(id), alt = altesFreiesSpiel(id), fv = alt?.[0][0], minuten = alt ? fv.minuten + alt[1][0].minuten : 0;
  const weg = [...(G ? G.lernen.flatMap(i => schritte(id)[i].slice(1)).filter(x => x.block === 'sl' && !hatInhalt(x)) : []), ...(alt ? [alt[1][0], ...teileVon(id).filter(x => !x.minuten && ['fv', 'tr'].includes(x.block) && istSkill(uebungVon(x)) && !x.notiz && !x.material)] : [])]; if (!weg.length) return '';
  weg.forEach(x => offen.delete(`training_teile/${x.id}`)); const { error } = await db.from('training_teile').delete().in('id', weg.map(x => x.id)); if (error) return fehlertext(error);
  bib.roh.teile = bib.roh.teile.filter(x => !weg.includes(x)); if (alt) aendere('training_teile', fv, { minuten }); teileVon(id).forEach((x, i) => { if (x.pos !== i + 1) aendere('training_teile', x, { pos: i + 1 }); }); merken(); return '';
}

/* Früher rückte beim Wechsel eine Big-4-Übung an die Stelle der Übung zum Aufwärmen. Dann steht davor wieder ein leerer Teil. Liefert, ob etwas geändert wurde. */
const big4Vorne = id => { const big = x => x.uebung_id?.startsWith('B4-'); return schritte(id).find(s => ['eb', 'ei', 'p1'].includes(s[0].block) && big(s[0]) && !s[0].titel && s.filter(big).length > 2)?.[0] || null; };
async function big4Ordnen(id) {
  const x = big4Vorne(id); if (!x) return false;
  const leer = leererTeil(id, x.pos, x.block, { minuten: x.minuten }), { error } = await db.from('training_teile').insert(leer); if (error) return false;
  const l = teileVon(id); l.splice(l.indexOf(x), 0, leer); bib.roh.teile.push(leer); aendere('training_teile', x, { minuten: 0 }); l.forEach((y, i) => { if (y.pos !== i + 1) aendere('training_teile', y, { pos: i + 1 }); }); merken(); return true;
}

/* Das Bild mit den Gruppen nebeneinander und den Goalies als Balken daneben. */
function gruppenBild(id) {
  const G = gruppenPlan(id); if (!G) return null;
  const t = trainingVon(id), g = schritte(id), b = beginnMinuten(t), z = zeiten(g.map(s => ({ minuten: dauer(s) / 60 }))), lang = i => dauer(g[i]) / 60, go = goalieZeiten(id, G);
  const kasten = (kopf, min, klasse, ...text) => { const e = el('div', { class: `gteil ${klasse}` }, el('strong', {}, `${min}′ `, kopf), ...text.filter(Boolean).map(s => el('span', {}, s))); e.style.minHeight = `${Math.max(40, min * 4)}px`; return e; };
  const klasse = x => ({ tr: 'ei', eb: 'ei', ei: 'ei' })[x.block] || (['vi', 'sl', 'sp', 'fs'].includes(x.block) ? x.block : bereichKlasse(x)), name = q => G.n > 1 ? `Gruppe ${q.name}, ${q.personen} Kinder` : `Alle ${q.personen} Kinder`;
  const bild = el('div', { class: 'gbild', tabindex: '0', role: 'group', 'aria-label': 'Ablauf mit Gruppen' }, ...g.map(([x], i) => {
    const runde = G.lernen.indexOf(i), kopf = blockName(x), titel = teilTitel(x);
    const inhalt = i === G.spiel ? G.gruppen.map(q => kasten(kopf, lang(i), 'sp', name(q), `Trainer ${q.trainer[0]}`, titel || 'Noch offen'))
      : runde >= 0 ? G.gruppen.map(q => { const nr = uebungNr(G, q, runde), y = G.uebungen[nr - 1]; return kasten(kopf, lang(i), 'sl', name(q), `Trainer ${q.trainer[runde + 1]}, Übung ${nr}`, teilTitel(y) || 'Noch offen'); })
        : i === G.schluss ? G.felder.map((f, n) => { const e = kasten(`${kopf} ${gegen(f.p)}`, lang(i), 'sp', `${G.felder.length > 1 ? `Feld ${n + 1}, ` : ''}${f.p} Kinder mit Goalies`, trainerText(f.trainer), titel || 'Noch offen'); e.style.flexGrow = Math.max(f.p, 7); return e; })
          : x.block === 'fv' ? [freiAnteil(kasten(kopf, lang(i), 'frei', titel || 'Noch offen', mitSkills(x) ? 'Jede Minute ein anderer Skill' : '', lang(i) > FREIWILLIG ? `Freiwillig bis ${b === null ? `${FREIWILLIG}′` : uhr(b + FREIWILLIG)}, dann sind alle da` : ''), lang(i))]
            : [kasten(kopf, lang(i), klasse(x), titel || 'Noch offen', mitSkills(x) ? 'Jede Minute ein anderer Skill' : '')];
    const zeile = el('div', { class: 'gzeile' }, el('span', { class: 'von' }, b === null ? `${z[i].von}′` : uhr(b + z[i].von)), el('div', { class: 'gspalten' }, ...inhalt));
    zeile.style.gridRow = i + 1; if (!go.some(q => q.von <= i && i < q.bis)) zeile.style.gridColumn = '1 / -1'; return zeile;
  }), ...go.map(q => { const e = el('div', { class: 'goalies' }, el('span', {}, teilTitel(q.x) || 'Goalies')); e.style.gridRow = `${q.von + 1} / ${q.bis + 1}`; return e; }));
  bild.style.setProperty('--n', G.n); return bild;
}
/* Anzahl Trainer und Gruppen wählen. «neu» zeichnet die Seite neu und setzt den Fokus wieder. */
function gruppenWahl(id, neu) {
  const G = gruppenPlan(id), t = trainingVon(id); if (!G) return null;
  const goalie = t.platz?.goalie !== false, fehler = el('p', { role: 'status', class: 'meldung' }), setze = async (felder, fokus) => { aendere('trainings', t, { platz: { ...t.platz, ...felder } }); const f = await uebungenAngleichen(id); if (f) fehler.textContent = f; else neu(fokus); };
  const stab = d => el('button', { type: 'button', class: 'viereck', id: `g-stab${d}`, 'aria-label': d < 0 ? 'Ein Trainer weniger' : 'Ein Trainer mehr', disabled: G.stab + d < 1 || G.stab + d > 8, onclick: () => setze({ stab: G.stab + d, gruppenzahl: null }, `#g-stab${d}`) }, icon(d < 0 ? 'minus' : 'plus'));
  const hinweis = G.n > G.stab ? `Für ${G.n} Gruppen ${G.n - G.stab === 1 ? 'fehlt ein' : `fehlen ${G.n - G.stab}`} Trainer. Vorschlag: ${G.vorschlag}.` : G.personen / G.n < 4 ? `Weniger als 4 Kinder in einer Gruppe. Vorschlag: ${G.vorschlag}.` : G.n === G.vorschlag ? `Vorschlag für ${G.personen} Kinder: höchstens eine Gruppe pro Trainer, mindestens ${MINKINDER} Kinder pro Gruppe.` : `Selber gewählt. Vorschlag: ${G.vorschlag}.`;
  /* Start: Battlebox oder Ballhandling/Skills. */
  const fv = teileVon(id).find(x => x.block === 'fv' && x.minuten);
  const start = !fv ? null : el('div', {}, el('span', { class: 'beschriftung' }, 'Start, freiwillig'), el('div', { class: 'paar', role: 'group', 'aria-label': 'Start' }, ...Object.entries(START).map(([k, [name, titel]]) => el('button', { type: 'button', class: 'wahl', id: `g-start-${k}`, 'aria-pressed': String(fv.titel === titel), onclick: () => { aendere('training_teile', fv, { titel }); neu(`#g-start-${k}`); } }, ...name.split('/').flatMap((t, i) => i ? ['/', el('wbr'), t] : [t])))));
  return el('div', { class: 'stapel' }, start, el('div', { class: 'zeile' }, el('span', { class: 'beschriftung' }, goalie ? 'Trainer, ohne Goalietrainer' : 'Trainer'), el('div', { class: 'reihe' }, stab(-1), el('strong', { class: 'stab' }, String(G.stab)), stab(1))),
    el('div', {}, el('span', { class: 'beschriftung' }, 'Goalietrainer'), el('div', { class: 'paar', role: 'group', 'aria-label': 'Goalietrainer' }, ...[[true, 'Ist da'], [false, 'Nicht da']].map(([ja, text]) => el('button', { type: 'button', class: 'wahl', id: `g-goalie-${ja ? 'ja' : 'nein'}`, 'aria-pressed': String(ja === goalie), onclick: () => setze({ goalie: ja }, `#g-goalie-${ja ? 'ja' : 'nein'}`) }, text))), goalie ? null : el('p', { class: 'leise' }, 'Kein Goalietraining. Die Goalies machen in den Gruppen mit.')),
    el('div', {}, el('span', { class: 'beschriftung' }, 'Gruppen'), el('div', { class: 'fuenfe', role: 'group', 'aria-label': 'Gruppen' }, ...[1, 2, 3, 4, 5].map(n => el('button', { type: 'button', class: 'wahl', id: `g-${n}`, 'aria-pressed': String(n === G.n), onclick: () => setze({ gruppenzahl: n }, `#g-${n}`) }, String(n))))),
    el('p', { class: 'leise', role: 'status' }, hinweis), fehler);
}

/* Ablauf wechseln. Geplante Übungen wandern in den passenden Teil. Was keinen Platz hat, steht in «verloren». */
const AUCH = { eb: ['ei', 'p1', 'vi', 'p2', 'p3'], ei: ['eb', 'p1', 'p2'], p1: ['eb', 'ei', 'p2'], p2: ['ei', 'eb', 'fs'], p3: ['vi'], vi: ['p3', 'eb'], sl: ['h1', 'h2', 'zb', 'sb'], h1: ['sl', 'sb', 'zb'], h2: ['zb', 'sp', 'sb', 'sl', 'vi'], sb: ['h1', 'h2', 'sp', 'sl'], zb: ['h2', 'sl', 'p3', 'vi'], sp: ['sb', 'sp', 'h2', 'h1', 'p2'] };
const hatInhalt = x => !!(x.uebung_id || x.titel && !vonSelbst.has(x.titel) || x.notiz || x.material || x.organisation !== null || x.beschreibung !== null || x.coaching !== null || x.variationen !== null);
/* Ordnet die Schritte eines Trainings den Schritten eines andern Ablaufs zu. */
function zuordnen(neu, alt) {
  const frei = new Set(alt), nimmt = new Map(), passend = (s, block) => s[0].block === block;
  /* Gleiche Teile zuerst und von hinten: Das letzte Spiel bleibt das letzte Spiel. */
  for (const s of [...neu].reverse()) { const a = [...alt].reverse().find(a => frei.has(a) && passend(a, s[0].block)); if (a) { frei.delete(a); nimmt.set(s, a); } }
  /* Dann das Ähnlichste: zuerst überall die erste Wahl, danach die zweite. */
  for (let wahl = 0; wahl < 5; wahl++) for (const s of neu) { const block = !nimmt.has(s) && AUCH[s[0].block]?.[wahl], a = block && alt.find(a => frei.has(a) && passend(a, block)); if (a) { frei.delete(a); nimmt.set(s, a); } }
  return { nimmt, frei };
}
function ablaufPlan(id, key) {
  const alt = schritte(id).map(s => s.filter(x => hatInhalt(x) && !(['tr', 'fv'].includes(x.block) && istSkill(uebungVon(x))))).filter(s => s.length), neu = ablaufTeile(id, key), { nimmt, frei } = zuordnen(neu, alt);
  return { neu, nimmt, verloren: [...[...frei].flat().filter(x => x.uebung_id || x.titel || x.notiz), ...teileVon(id).filter(x => !teileSichtbar(id).includes(x) && hatInhalt(x))], behalten: new Set([...nimmt.values()].flat()) };
}
/* Was nebenher läuft (0 Minuten, zum Beispiel die Big 4), bleibt nebenher. Fehlt die Übung davor, steht dort wieder ein leerer Teil. */
async function ablaufWechseln(id, key) {
  const t = trainingVon(id), vorher = vorVon(id), { neu, nimmt, behalten } = ablaufPlan(id, key), dazu = [], liste = [], alte = teileVon(id).filter(x => !behalten.has(x));
  for (const s of neu) { const a = nimmt.get(s) || [], nebenher = a.length > 0 && !a[0].minuten; if (nebenher) { liste.push([s[0], {}]); dazu.push(s[0]); } a.forEach((x, i) => liste.push([x, { block: x.block === 'go' ? 'go' : s[0].block, minuten: i || nebenher ? 0 : s[0].minuten }])); for (const x of a.length ? s.slice(1) : s) { liste.push([x, {}]); dazu.push(x); } }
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
  const balken = key => el('span', { class: 'ablauf klein', 'aria-hidden': 'true' }, ...ABLAEUFE[key].teile.filter(x => x[1]).map(([block, min]) => { const e = el('span', { class: bereichKlasse({ block }) + (block === 'fv' ? ' frei' : '') }, min < 5 ? '' : String(min)); e.style.flexGrow = min; return block === 'fv' ? freiAnteil(e, min) : e; }));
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
