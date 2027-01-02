'use strict';
/* Was passt in welchen Teil? Jede Übung bekommt eine Art, jeder Teil nimmt nur bestimmte Arten. Dazu zählen Alter, Gruppengrösse und was das Team zuletzt gemacht hat.
   Die Art wird aus Teil, Gruppe, Typ und Spielerzahl der Übung gelesen, nicht gespeichert. */
const ARTEN = { fang: 'Fangspiele', ball: 'Ballgefühl', vielseitig: 'Vielseitigkeit', lernen: 'Spielen lernen', duell: '1 gegen 1', ueberzahl: 'Überzahl', spiel: 'Kleine Spiele', match: 'Match und Turnier',
  torschuss: 'Torschuss', technik: 'Technik', warm: 'Aufwärmen', aktiv: 'Aktivierung', explosiv: 'Explosivität', kraft: 'Kraft und Stabilität', kopf: 'Kopfball', team: 'Team und Kopf', ausklang: 'Ausklang', skill: 'Ballhandling/Skills', prinzip: 'Prinzip' };
const paare = u => [u.titel, ...(u.varianten || []).map(v => v.spieler)].flatMap(t => groessen(t || '')).map(g => g.split(' gegen ').map(Number));
function artVon(u) {
  const ort = `${u.gruppe || ''} ${u.typ || ''}`, text = `${u.titel} ${ort}`, z = paare(u);
  if (istGrundsatz(u) || istPrinzip(u)) return 'prinzip';
  if (istSkill(u)) return 'skill';
  if (/Big 4|Körperstabilität/.test(ort)) return 'kraft';
  if (/Kopfb[aä]ll/i.test(text)) return 'kopf';
  if (/Persönlichkeit/.test(ort)) return 'team';
  if (u.teil === 'aus') return 'ausklang';
  if (u.teil === 'p3' || /Explosivität/.test(ort)) return 'explosiv';
  if (u.teil === 'p2') return 'aktiv';
  if (u.teil === 'p1' || /Warm-up|D- bis A-Junioren · Aktivierung/.test(ort)) return 'warm';
  if (/Auffangen/.test(ort)) return 'spiel';
  if (/fang(is|en|spiel)/i.test(text)) return 'fang';
  if (/Vielseitigkeit/.test(ort)) return 'vielseitig';
  if (u.teil === 'ein') return u.fokus === 'AT' ? 'vielseitig' : 'ball';
  if (u.teil === 'spiel' || /turnier/i.test(text) || /Fussball spielen\)/.test(ort)) return 'match';
  if (/Fussball spielen lernen/.test(ort)) return 'lernen';
  if (/Fussball spielen/.test(ort)) return 'spiel';
  if (/Über-\/Unterzahl/i.test(text) || z.length && z.every(([a, b]) => a !== b)) return 'ueberzahl';
  if (z.length && z.every(([a, b]) => a === 1 && b === 1)) return 'duell';
  if (z.length && z.every(([a, b]) => a >= 8 && b >= 8)) return 'match';
  if (z.some(([a, b]) => a === b)) return 'spiel';
  if (/über.*zahl/i.test(u.titel)) return 'ueberzahl';
  if (/schuss|abschl[uü]ss/i.test(text)) return 'torschuss';
  return u.teil === 'sf' ? 'spiel' : 'technik';
}
/* Die erste Art ist die naheliegendste. Goalietraining, Wechsel: nichts Passendes in der Sammlung. */
const PASST = { fv: ['duell', 'spiel'], fs: ['spiel', 'duell'], eb: ['fang', 'ball', 'vielseitig'], ei: ['ball', 'fang', 'vielseitig'], vi: ['vielseitig', 'fang'], sl: ['lernen', 'duell', 'ueberzahl', 'torschuss'], sp: ['spiel'], schluss: ['match', 'spiel'],
  tr: ['skill'], p1: ['warm', 'ball', 'fang'], p2: ['aktiv', 'kraft'], p3: ['explosiv'], h1: ['spiel', 'ueberzahl', 'lernen', 'duell'], h2: ['spiel', 'ueberzahl', 'duell', 'torschuss', 'technik', 'lernen', 'kopf', 'team'], sb: ['spiel', 'ueberzahl', 'duell'], zb: ['technik', 'torschuss', 'explosiv', 'kopf'], au: ['ausklang'] };
const letztesSpiel = x => x.block === 'sp' && teileVon(x.training_id).filter(y => y.block === 'sp' && y.minuten).at(-1) === x;
/* Die Big 4 stehen als Teile mit 0 Minuten beim Aufwärmen. */
const artenFuer = x => { if (mitSkills(x)) return PASST.tr; const a = PASST[letztesSpiel(x) ? 'schluss' : x.block] || []; return !x.minuten && ['p1', 'ei', 'eb'].includes(x.block) ? ['kraft', ...a] : a; };

/* Alter aus dem Teamnamen: FF11 sind Kinder bis 11 Jahre. Ohne Zahl entscheidet der Ablauf. */
const alterVon = t => { const n = +(bib.roh.teams.find(x => x.id === t.team_id)?.name.match(/\d+/)?.[0] ?? 0); return n >= 5 && n <= 21 ? n : kinderAblauf(t) ? 10 : null; };
const kinderAblauf = t => !!ABLAEUFE[ablaufVon(t.id)]?.kinder;
/* Kinder bis 11: keine Kopfbälle und hohen Bälle, nichts für die Grossen. Ab 10 Jahren nichts, was für die Kleinsten gedacht ist. Ab 12 nichts aus dem Kinderfussball.
   Der gewählte Ablauf zählt mit: Kinder mit einem Ablauf der Jugend bekommen auch Übungen der Jugend, und umgekehrt. */
function passtAlter(u, art, t, alter = alterVon(t)) {
  if (!alter || u.person) return true;
  const ort = `${u.gruppe || ''} ${u.typ || ''}`, kleinste = /Training G\d|Bambini|Kat\. G/.test(ort), kinder = kleinste || /Training [EF]\d|^Kinder |Kat\. E|F-\/E-Junioren|^Vielseitigkeit/.test(ort);
  if (alter >= 12) return !(kinderAblauf(t) ? kleinste : kinder);
  return art !== 'kopf' && !/Ermüdung/.test(ort) && !/flugb[aä]ll|volley|effet/i.test(u.titel) && (!kinderAblauf(t) || ['duell', 'ueberzahl', 'match'].includes(art) || !/Jugend|D- bis A|D-Junioren/.test(ort)) && !(alter >= 10 && kleinste);
}
/* So viele Kinder machen die Übung zusammen: im Spiel und beim Lernen eine Gruppe, am Schluss ein Feld, sonst alle. */
function personenFuer(x) {
  const t = trainingVon(x.training_id), G = gruppenPlan(t.id); if (!t.anzahl && !anmeldungZu(t) && !G) return null;
  if (G && letztesSpiel(x)) return G.felder[0].p;
  return G && ['sp', 'sl'].includes(x.block) ? Math.min(...G.gruppen.map(q => q.personen)) : anzahlFuer(t);
}
/* Am Schluss zählt die grösste Variante, sonst die, die am besten aufgeht. */
const angabeFuer = (u, p, schluss) => { const v = schluss && u.varianten?.length ? u.varianten.reduce((a, v) => v.a + v.b > a.a + a.b ? v : a) : passendeVariante(u, p); return v ? { art: 'spiel', a: v.a, b: v.b } : tafelAngabe(u); };
/* Übungen für einen Teil, die besten zuerst. Zu wenige Kinder für ein Feld heisst: passt nicht. Nur das Schlussspiel geht auch mit zwei weniger. */
function passende(x) {
  const t = trainingVon(x.training_id), arten = artenFuer(x), p = personenFuer(x), vor = zuletztKarte(t), hier = new Set(teileVon(t.id).filter(y => y !== x).map(y => y.uebung_id)), liste = [];
  for (const u of bib.uebungen) {
    const art = artVon(u), box = x.block === 'fv' && /^Battlebox/.test(u.titel), i = box ? -2 : arten.indexOf(art); if (i < 0 && !box || !passtAlter(u, art, t)) continue;
    if (['fv', 'fs'].includes(x.block) && paare(u).length && !paare(u).some(([a, b]) => a <= 3 && b <= 3)) continue;
    /* Ein ganzer Spielblock hat mehrere Felder, das passt nur in einen langen Teil. Am Schluss spielen viele zusammen. */
    if (/^Spielblock/.test(u.titel) && !['sb', 'h1', 'h2'].includes(x.block) || letztesSpiel(x) && art === 'spiel' && paare(u).length && !paare(u).some(([a]) => a >= 4)) continue;
    const q = p ? angabeFuer(u, p, letztesSpiel(x)) : null, A = q && aufteilen(q, p), w = wertung(u.id); if (A?.knapp && !(letztesSpiel(x) && q.a + q.b - p <= 2)) continue;
    liste.push({ u, art, s: (w.sterne || 0) * 2 + (w.favorit_kinder || w.favorit_jugend ? 4 : 0) - i * 3 - (vor.get(u.id) < NAH ? 6 : 0) - (hier.has(u.id) ? 20 : 0) + (t.fokus.includes(u.fokus) ? 2 : 0) + (A ? 2 - A.rest / p * 8 - (letztesSpiel(x) ? 2 * (A.felder.length - 1) : 0) : 0) + (u.skizzen.length ? 1 : 0) + (videoArt(u) ? 1 : 0) });
  }
  return liste.sort((a, b) => b.s - a.s || a.u.titel.localeCompare(b.u.titel, 'de'));
}

/* Auswahl beim Planen: zeigt zuerst nur, was in den Teil passt. «Alle Übungen» bleibt einen Klick entfernt. */
let passtTeil = null;
function passendWaehlen(x) {
  passtTeil = x; const teil = BLOECKE[x.block]?.teil, fokus = BLOECKE[x.block]?.fokus; gezeigt = SEITE; filter = { ...LEER };
  if (passende(x).length) { filter.passt = x.id; return; }
  if (teil && bib.uebungen.some(q => q.teil === teil)) { filter.teil = teil; if (fokus && bib.uebungen.some(q => q.teil === teil && q.fokus === fokus)) filter.fokus = fokus; }
}
/* Die Knöpfe über der Liste: «Passend» oder «Alle», darunter die Arten, die in diesen Teil passen. */
function passendKnoepfe(setze) {
  const x = passtTeil, liste = x ? passende(x) : []; if (!liste.length) return null;
  const an = filter.passt === x.id, p = personenFuer(x), alter = alterVon(trainingVon(x.training_id)), zahl = {}; for (const { art } of liste) zahl[art] = (zahl[art] || 0) + 1;
  const knopf = (text, gedrueckt, tun, k) => el('button', { type: 'button', class: 'chip', 'data-passt': k, 'aria-pressed': String(gedrueckt), onclick: () => { tun(); document.querySelector(`[data-passt="${k}"]`)?.focus({ preventScroll: true }); } }, text);
  const arten = artenFuer(x).filter(a => zahl[a]), name = teilName(x);
  return el('div', { class: 'stapel passend' },
    el('div', { class: 'paar', role: 'group', 'aria-label': 'Auswahl' }, ...[[true, 'Passend'], [false, 'Alle Übungen']].map(([ja, text]) => { const b = knopf(text, ja === an, () => setze({ ...LEER, q: filter.q, passt: ja ? x.id : '' }), ja ? 'ja' : 'nein'); b.className = 'wahl'; return b; })),
    an ? el('p', { class: 'leise' }, `Für «${name}»${p ? ` mit ${p} ${alter && alter <= 11 ? 'Kindern' : 'Personen'}${!gruppenPlan(x.training_id) ? '' : letztesSpiel(x) ? ' auf dem Feld' : ['sp', 'sl'].includes(x.block) ? ' pro Gruppe' : ''}` : ''}, das Beste zuerst.`) : null,
    an && arten.length > 1 ? el('div', { class: 'vorschlaege', role: 'group', 'aria-label': 'Art' }, ...[['', 'Alle Arten'], ...arten.map(a => [a, `${ARTEN[a]} · ${zahl[a]}`])].map(([a, text]) => knopf(text, filter.art === a, () => setze({ art: a }), `art-${a}`))) : null,
    an ? el('div', { class: 'vorschlaege', role: 'group', 'aria-label': 'Zuletzt gemacht' }, ...[['', 'Egal wann'], ['nie', 'Noch nie'], ['lange', 'Lange her']].map(([k, text]) => knopf(text, filter.zeit === k, () => setze({ zeit: k }), `zeit-${k}`))) : null);
}
