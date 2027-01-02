'use strict';
/* Umbau: legt alle Teile eines Trainings auf denselben Platz und sucht den Aufbau mit dem wenigsten Umstellen. Rechnet ohne Netz und ohne KI.
   Masse in Metern ab der Ecke oben links. Links ist die kurze Seite mit dem grossen Tor.
   uebungen.aufbau = { b, h, p, e: [] }: Breite, Höhe, Personen und Dinge eines Feldes. Dinge: ['k', x, y, farbe] Hütchen ('e' Ecke oder Linie, 'z' Ecke einer Zone, '' Farbe egal), ['g'|'m', x, y, seite] Tor oder Minitor,
   ['f'|'z'|'l'|'c', x1, y1, x2, y2] Feld, Zone, Linie, Kreis, ['r', x, y, farbe] Ring, ['p', x, y, farbe, ball] Person. Ohne Angabe schätzt die App aus der Gruppengrösse. */
const PLATZ = { viertel: ['¼ Platz', 52, 34], halb: ['½ Platz', 52, 68], ganz: ['Ganzer Platz', 104, 68] }, ZAUN = { kurz: 'Kurze Seite, hinter dem Tor', lang: 'Lange Seite', kein: 'Kein hoher Zaun' };
/* Trainer: am Training gewählt, sonst wie viele sich angemeldet haben, sonst wie beim letzten Training. */
const trainerDa = t => Math.min(2, anmeldungZu(t)?.staff || 0);
/* Platz, Zaun und Tore vom letzten Training. Gruppen und Trainer gelten nur für das eine. */
const letzterPlatz = () => { const { stab, gruppenzahl, gruppen, ...p } = bib.roh.trainings.filter(x => !x.vorlage && meins(x) && x.platz?.teil).sort((a, b) => b.datum.localeCompare(a.datum))[0]?.platz || {}; return p; };
const platzFuer = t => { const p = { teil: 'halb', zaun: 'kurz', tore: 4, mini: 4, trainer: 1, ...(t.platz?.teil ? null : letzterPlatz()), ...t.platz, gruppen: !!t.platz?.gruppen }; return { ...p, trainer: t.platz?.trainer || trainerDa(t) || p.trainer }; };
/* Zwei Übungen im Hauptteil, die zwei Gruppen gleichzeitig machen und dann tauschen können. */
const gruppenPaar = id => { const g = schritte(id), i = g.findIndex(s => s[0].block === 'h1'), a = g[i], b = g[i + 1]; return i >= 0 && b?.[0].block === 'h2' && a.length === 1 && b.length === 1 && a[0].uebung_id && b[0].uebung_id ? [a[0], b[0]] : null; };
const SENKRECHT = [[0, 0, 68], [16.5, 9, 59], [52, 0, 68], [87.5, 9, 59], [104, 0, 68]], WAAGRECHT = [[0, 0, 104], [9, 16.5, 87.5], [13.85, 0, 16.5], [54.15, 0, 16.5], [59, 16.5, 87.5], [68, 0, 104]];
const aufLinie = (linien, wert, von, bis) => linien.some(([w, a, b]) => Math.abs(w - wert) < .1 && von >= a - .1 && bis <= b + .1);

/* Ein Spielfeld quer, Tore links und rechts. */
function spielAufbau(b, h, rot, blau, tore) {
  const tor = (x, s) => ['g', x, h / 2, s], minis = (x, s) => [['m', x, h * .22, s], ['m', x, h * .78, s]];
  const dinge = { Tore: [tor(0, 'l'), tor(b, 'r')], Minitore: [...minis(0, 'l'), ...minis(b, 'r')], 'Tor gegen Minitore': [tor(0, 'l'), ...minis(b, 'r')], 'Ein Tor': [tor(0, 'l')] }[tore] || [], tw = dinge.filter(d => d[0] === 'g').length;
  const team = (n, farbe, um) => Array.from({ length: n }, (_, i) => ['p', b / 2 + um * b * (i % 2 ? .14 : .3), h * (i + 1) / (n + 1), farbe, ...(i || um > 0 ? [] : [1])]);
  return { b, h, p: rot + blau + tw, e: [['f', 0, 0, b, h], ['k', 0, 0, 'e'], ['k', b, 0, 'e'], ['k', 0, h, 'e'], ['k', b, h, 'e'], ...dinge, ...team(rot, 'r', -1), ...team(blau, 'b', 1), ...dinge.filter(d => d[0] === 'g').map(d => ['p', d[1] ? b - 1.5 : 1.5, h / 2, 't'])] };
}
const masse = text => { const m = (text || '').match(/(\d+)\s*(?:m|Meter)?\s*[x×]\s*(\d+)/); return m ? [Math.max(+m[1], +m[2]), Math.min(+m[1], +m[2])] : null; };
/* Aufbau einer Übung: gespeichert, aus der Variante oder aus der Gruppengrösse geschätzt. null heisst: unbekannt. */
function aufbauVon(x, p, team, ersatz) {
  const idee = ersatz || uebungVon(x); if (!idee) return null;
  const v = idee.varianten?.length ? varianteVon(idee, ersatz ? '' : x.titel) || passendeVariante(idee, p) : null;
  if (v) {
    const alter = +(team.match(/\d+/)?.[0] ?? 12), zeile = (v.feld || '').split('\n').find(z => (alter <= 11 ? /^F und E/ : alter <= 20 ? /^D bis A/ : /^Erw/).test(z)) || v.feld, n = Math.max(v.a, v.b), dazu = (v.anspieler || '').match(/je (\d)/), [b, h] = masse(zeile) || [n * 5 + 8, n * 3 + 8];
    return spielAufbau(b, h, v.a + (dazu ? +dazu[1] : 0), v.b + (dazu ? +dazu[1] : 0), v.tore);
  }
  if (idee.aufbau) return idee.aufbau;
  const a = tafelAngabe(idee); if (!a || a.art === 'kreis') return null;
  const n = a.a + a.b, [b, h] = masse(idee.feld) || [Math.round(Math.sqrt(n * 90)), Math.round(Math.sqrt(n * 50))];
  return { ...spielAufbau(b, h, a.a, a.b, a.art === 'spiel' ? n >= 10 ? 'Tore' : 'Minitore' : ''), geschaetzt: true };
}

/* Eine Vierteldrehung nach links: was oben war, ist links. */
const DREH = { o: 'l', l: 'u', u: 'r', r: 'o' };
const gedreht = (A, n) => { for (; n; n--) { const { b } = A; A = { ...A, b: A.h, h: b, e: A.e.map(([art, x, y, ...r]) => 'fzlc'.includes(art) ? [art, Math.min(y, r[1]), b - Math.max(x, r[0]), Math.max(y, r[1]), b - Math.min(x, r[0])] : [art, y, b - x, ...('gm'.includes(art) ? [DREH[r[0]] || r[0]] : r)]) }; } return A; };
/* Dieselbe Übung für eine kleinere Gruppe: kleineres Feld, weniger Personen. */
const verkleinert = (A, p) => { const f = Math.max(.6, Math.sqrt(p / (A.p || p))); let n = 0; return { ...A, b: A.b * f, h: A.h * f, p, e: A.e.filter(d => d[0] !== 'p' || ++n <= p).map(([art, x, y, ...rest]) => 'fzlc'.includes(art) ? [art, x * f, y * f, rest[0] * f, rest[1] * f] : [art, x * f, y * f, ...rest]) }; };
const inFeld = (c, x, y, rand = .7) => x > c.x + rand && x < c.x + c.w - rand && y > c.y + rand && y < c.y + c.h - rand;

/* Sucht für jedes Feld den besten Ort: nahe am hohen Zaun, Seiten auf Linien, Tor mittig im grossen Tor. */
/* Tore stehen im Depot an der langen Seite: Felder mit Toren kommen in die Nähe. 2 = Tor links, passt ins grosse Tor. */
const torArt = D => D.e.some(d => d[0] === 'g' && d[3] === 'l') ? 2 : D.e.some(d => 'gm'.includes(d[0])) ? 1 : 0;
const orte = new Map();   // Grösse und Platz -> alle Orte, der beste zuerst
function orteFuer(w, h, platz, torLinks) {
  const key = [w, h, platz.teil, platz.zaun, torLinks].join(); if (orte.has(key)) return orte.get(key);
  const [, W, H] = PLATZ[platz.teil], lang = platz.zaun === 'lang', liste = [];
  const werte = (ende, mass, fest) => [...new Set([...fest, ...Array.from({ length: Math.max(0, Math.floor((ende - mass) / 2)) + 1 }, (_, i) => i * 2)])].filter(v => v >= 0 && v + mass <= ende + .01);
  for (const x of werte(W, w, [16.5, 52, W - w, 16.5 - w, 52 - w])) for (const y of werte(H, h, [9, 13.85, 34 - h / 2, 59 - h, 54.15 - h, H - h])) {
    const linien = aufLinie(SENKRECHT, x, y, y + h) + aufLinie(SENKRECHT, x + w, y, y + h) + aufLinie(WAAGRECHT, y, x, x + w) + aufLinie(WAAGRECHT, y + h, x, x + w);
    liste.push({ x, y, w, h, kosten: (lang ? y + x * .3 : x + y * (torLinks ? .8 : .3)) - linien * 4 - (torLinks === 2 && !x && Math.abs(y + h / 2 - 34) < .1 ? 20 : 0) });
  }
  liste.sort((a, b) => a.kosten - b.kosten); if (orte.size > 800) orte.clear(); orte.set(key, liste); return liste;
}
function platzieren(w, h, n, platz, belegt, torLinks) {
  const liste = orteFuer(w, h, platz, torLinks), felder = [];
  for (const o of liste) { if (felder.length >= n) break; if (![...belegt, ...felder].some(c => o.x < c.x + c.w + 3.9 && c.x < o.x + w + 3.9 && o.y < c.y + c.h + 3.9 && c.y < o.y + h + 3.9)) felder.push({ x: o.x, y: o.y, w, h }); }
  return felder;
}
const ARTNAME = { k: ['Pylone', 'Pylonen'], t: ['Teller', 'Teller'], d: ['Gummiteller', 'Gummiteller'], h: ['hohe Pylone', 'hohe Pylonen'], m: ['Minitor', 'Minitore'], g: ['5er-Tor', '5er-Tore'], r: ['Ring', 'Ringe'] }, FARBNAME = { r: 'rote', y: 'gelbe', w: 'weisse' };
/* Pylonen gibt es rot und gelb, flache Teller weiss und rot. Ecken von Feldern und Zonen sind immer Pylonen. An Linien im Feld liegen flache Gummiteller, die den Ball nicht stören. Teller mit Loch gibt es, wo eine Übung mehr als zwei Farben braucht. Hohe Pylonen («h») nur, wo man sie umschiessen soll. */
const eckeVon = (A, x, y) => ['f', 'z'].find(art => A.e.some(d => d[0] === art && [d[1], d[3]].some(v => Math.abs(v - x) < .8) && [d[2], d[4]].some(v => Math.abs(v - y) < .8)));
const ECKE = { f: ['k', 'y', true], z: ['k', 'r', true] };
const stueckFuer = (f, alle) => ({ e: ['d', 'w', true], z: ['k', 'r', true], '': ['k', 'r', true], r: ['k', 'r'], y: ['k', 'y'], o: alle.has('r') ? ['t', 'r'] : ['k', 'r'], w: ['t', 'w'], b: alle.has('w') ? ['t', 'r'] : ['t', 'w'], p: ['t', 'r'] }[f] || ['k', 'r', true]);
const passt = (steht, soll) => steht.art === soll.art && (soll.egal || steht.f === soll.f);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const umbauSekunden = ({ neu, weg, zieh }) => { const s = (l, k, m, g) => l.reduce((a, d) => a + (d.art === 'g' ? g : d.art === 'm' ? m : k), 0), x = s(neu, 3, 15, 20) + s(weg, 2, 5, 10) + s(zieh, 3, 10, 15); return x ? x + 20 : 0; };

/* Was eine Übung auf diesen Feldern braucht. Zu wenig Tore: Pylonentore. */
function bedarf(A, felder, platz, frei) {
  const dinge = [], farben = new Set(A.e.filter(d => d[0] === 'k').map(d => d[3])); let ersetzt = '';
  for (const c of felder) for (const [art, x, y, f] of A.e) if ('kgmrh'.includes(art)) { const ecke = art === 'k' && eckeVon(A, x, y), [a, farbe, egal] = art !== 'k' ? [art, art === 'r' ? f : art === 'h' ? 'r' : '', true] : !ecke ? stueckFuer(f, farben) : 'ry'.includes(f || '-') ? ['k', f] : ECKE[ecke]; dinge.push({ art: a, f: farbe, egal, linie: f === 'e' && !ecke, s: f, x: c.x + x * c.w / (A.b || 1), y: c.y + y * c.h / (A.h || 1) }); }
  for (const [art, name] of [['g', 'Tore'], ['m', 'Minitore']]) {
    let n = dinge.filter(d => d.art === art).length; if (n <= frei[art]) { frei[art] -= n; continue; }
    ersetzt = ersetzt ? 'Tore und Minitore' : name;
    for (const d of dinge.filter(d => d.art === art)) {
      if (art === 'g' && frei.g > 0) { frei.g--; continue; }
      const weit = art === 'g' ? 2.5 : 1, hoch = 'lr'.includes(d.s); dinge.splice(dinge.indexOf(d), 1, ...[-weit, weit].map(v => ({ art: 'k', f: 'r', egal: true, x: d.x + (hoch ? 0 : v), y: d.y + (hoch ? v : 0) })));
    }
  }
  /* Wo sich zwei Linien des Platzes kreuzen, braucht es keinen Gummiteller. */
  const ecke = d => d.linie && aufLinie(SENKRECHT, d.x, d.y, d.y) && aufLinie(WAAGRECHT, d.y, d.x, d.x);
  for (const d of dinge) if (d.art === 'g' && d.x < 1 && Math.abs(d.y - 34) < 1.5) { d.x = 0; d.y = 34; }
  return { dinge: dinge.filter(d => !ecke(d)), ersetzt };
}
/* Was steht schon richtig, was wird verschoben, geholt oder weggenommen? */
function vergleiche(steht, soll, felder, platz) {
  const rest = new Set(steht), bleibt = [], offen = [], neu = [], zieh = [], weg = [];
  const naechstes = (d, weit, auch = () => true) => { let q = null; for (const s of rest) if (passt(s, d) && auch(s) && abstand(s, d) <= weit && (!q || abstand(s, d) < abstand(q, d))) q = s; return q; };
  for (const d of [...soll].sort((a, b) => !!a.egal - !!b.egal)) { const s = naechstes(d, 'ktdh'.includes(d.art) ? 2.2 : 3); if (s) { rest.delete(s); bleibt.push(s); } else offen.push(d); }
  const stoert = s => felder.some(c => inFeld(c, s.x, s.y)), zahl = { g: platz.tore, m: platz.mini };
  for (const d of offen) {
    const knapp = d.art in zahl && steht.filter(s => s.art === d.art).length + neu.filter(s => s.art === d.art).length >= zahl[d.art], s = naechstes(d, 'gm'.includes(d.art) ? 999 : 10, knapp ? undefined : stoert);
    if (s) { rest.delete(s); const z = { ...d, f: s.f }; zieh.push({ art: d.art, von: s, nach: z }); } else neu.push({ ...d });
  }
  for (const s of rest) if (stoert(s)) { rest.delete(s); weg.push(s); }
  return { neu, zieh, weg, bleibt, steht: [...bleibt, ...rest, ...neu, ...zieh.map(z => z.nach)], braucht: new Set([...bleibt, ...neu, ...zieh.map(z => z.nach)]) };
}

/* Rechnet mehrere Grundraster durch und nimmt das mit dem kürzesten Umbau. */
const RASTER = [null, [30, 20, 2], [20, 30, 2], [20, 20, 3], [25, 20, 3]];
function umbauPlan(id, ersatz, raster = RASTER, gruppen = platzFuer(trainingVon(id)).gruppen) {
  let best = null; for (const q of raster) { const plan = planRechnen(id, ersatz, q, gruppen); plan.raster = q; if (!best || plan.note < best.note) best = plan; if (best.umbau === 0) break; }
  return best;
}
function planRechnen(id, ersatz = new Map(), raster = null, gruppen = false) {
  const t = trainingVon(id), teile = teileVon(id), p = anzahlFuer(t), platz = platzFuer(t), team = teamName(t), phasen = [], ziel = { kurz: 'l', lang: 'o' }[platz.zaun], [, W, H] = PLATZ[platz.teil];
  let steht = [], felderVorher = raster ? platzieren(Math.min(raster[0], W), Math.min(raster[1], H), raster[2], platz, [], 2) : [], abweichung = 0; const benutzt = [];
  for (const x of teile) { if (x.minuten || !phasen.length) phasen.push({ x, mit: [], minuten: x.minuten }); else phasen.at(-1).mit.push(x); }
  const paar = gruppen && gruppenPaar(id);
  if (paar) { const i = phasen.findIndex(q => q.x === paar[0]), [b] = phasen.splice(i + 1, 1); Object.assign(phasen[i], { mit: [b.x], wechsel: phasen[i].minuten, minuten: phasen[i].minuten + b.minuten }); }
  /* Ablauf in Gruppen: «gruppen» sagt, wie oft jede Übung gleichzeitig läuft, «je» für wie viele. In der zweiten Lernrunde bleibt alles stehen («wie»), nur die übrige Gruppe bekommt auf ihrem Feld Übung 2 («vor»). */
  const G = gruppenPlan(id); if (G) {
    const teilen = (i, je, l) => { const ph = phasen[i]; ph.gruppen = new Map(l); ph.je = je; [ph.x, ...ph.mit] = l.map(q => q[0]); }; for (const ph of phasen) ph.mit = ph.mit.filter(x => x.block !== 'go');
    const je = Math.round(p / G.n); if (G.n > 1) { teilen(G.spiel, je, [[phasen[G.spiel].x, G.n]]); G.lernen.forEach((i, r) => { teilen(i, je, G.uebungen.map((x, k) => [x, G.gruppen.filter(q => uebungNr(G, q, r) === k + 1).length])); phasen[i].titel = `Spielen lernen, Runde ${r + 1}`; }); phasen[G.lernen[1]][G.n % 2 ? 'vor' : 'wie'] = phasen[G.lernen[0]]; }
    teilen(G.schluss, G.felder[0].p, [[phasen[G.schluss].x, G.felder.length]]);
  }
  for (const ph of phasen) ph.name = ph.titel ? ph.titel : ph.wechsel ? `${nennen(ph.x)} und ${nennen(ph.mit[0])}` : nennen(ph.x);
  for (const ph of phasen) {
    if (ph.wie) { const { bloecke, felder, offen, ersetzt, steht, braucht } = ph.wie; Object.assign(ph, { bloecke, felder, offen, ersetzt, steht, braucht, neu: [], zieh: [], weg: [] }); continue; }
    const alle = [ph.x, ...ph.mit].map(x => ({ x, A: aufbauVon(x, ph.je || p, team, ersatz.get(x.id)) })); ph.offen = alle.filter(a => !a.A && uebungVon(a.x)).map(a => a.x);
    const bloecke = alle.filter(a => a.A?.e.length); ph.bloecke = []; ph.felder = [];
    const leute = Math.max(1, Math.floor(p / (bloecke.length || 1))), frei = { g: platz.tore, m: platz.mini }; let soll = []; ph.ersetzt = '';
    for (const { x, A } of bloecke) {
      /* Runde 2 mit ungerader Zahl: Alles bleibt stehen, nur auf den Feldern der übrigen Gruppe kommt Übung 2 statt Übung 1. */
      let bisher = null; if (ph.vor) {
        const eins = ph.vor.bloecke.find(q => q.x === ph.x), zahl = ph.vor.gruppen.get(ph.x), je = eins ? Math.floor(eins.felder.length / zahl) : 0, bleiben = eins ? eins.felder.slice(0, eins.felder.length - je) : [];
        const fest = x === ph.x ? eins && { ...eins, felder: bleiben, dinge: bedarf(eins.D, bleiben, platz, { ...frei }).dinge } : ph.vor.bloecke.find(q => q.x === x);
        if (fest) { for (const a of ['g', 'm']) frei[a] = Math.max(0, frei[a] - fest.dinge.filter(d => d.art === a).length); ph.bloecke.push(fest); ph.felder.push(...fest.felder); soll.push(...fest.dinge); ph.ersetzt ||= fest.ersetzt; }
        if (x === ph.x) continue; if (je) bisher = eins.felder.slice(-je);
      }
      const anGruppen = ph.vor ? 1 : ph.gruppen?.get(x);
      const torZahl = A.e.filter(d => d[0] === 'g').length, zuZweit = !G && platz.trainer === 2 && bloecke.length === 1 && A.p, n = Math.min(4, anGruppen ? anGruppen * Math.max(1, Math.round(ph.je / (A.p || ph.je))) : Math.max(1, Math[zuZweit ? 'floor' : 'round'](leute / (A.p || leute))), torZahl ? Math.max(1, Math.floor(frei.g / torZahl)) : 4); let best = null;
      for (let r = 0; r < 4; r++) {
        const D = gedreht(A, r), dort = D.e.reduce((s, d) => s + (d[3] === ziel ? d[0] === 'g' ? 2 : d[0] === 'm' ? 1 : 0 : 0), 0);
        const torLinks = torArt(D), suche = belegt => [1, .85, .7].map(k => [platzieren(Math.min(W, D.b * k), Math.min(H, D.h * k), n, platz, belegt, torLinks), k]).filter(([f]) => f.length).sort((a, b) => b[0].length - a[0].length || b[1] - a[1]).slice(0, 1);
        /* Am liebsten neben allem, was schon gebraucht wurde: Dann steht es vor dem Training bereit. */
        const wahl = suche(ph.felder); if (benutzt.length) wahl.push(...suche([...benutzt, ...ph.felder]).filter(([f]) => f.length === n));
        /* Felder vom letzten Teil ganz, halbiert, geviertelt oder verbunden behalten, wenn die Masse ungefähr stimmen. */
        if (bloecke.length === 1) for (const [qx, qy] of [[1, 1], [2, 1], [1, 2], [2, 2]]) {
          const f = felderVorher.flatMap(c => Array.from({ length: qx * qy }, (_, i) => ({ x: c.x + i % qx * c.w / qx, y: c.y + Math.floor(i / qx) * c.h / qy, w: c.w / qx, h: c.h / qy }))), geht = (a, b) => a / b > .65 && a / b < 1.5;
          if (f.length >= n && f.every(c => geht(c.w, D.b) && geht(c.h, D.h))) wahl.push([f.slice(0, n), Math.min(1, f[0].w / D.b, f[0].h / D.h)]);
        }
        /* Die Gruppe, die bei ihrem Trainer bleibt, bleibt wenn möglich auch auf ihrem Feld. */
        if (bisher?.length >= n && [bisher[0].w / D.b, bisher[0].h / D.h].every(v => v > .65 && v < 1.5)) wahl.push([bisher.slice(0, n), Math.min(1, bisher[0].w / D.b, bisher[0].h / D.h)]);
        for (const [felder, k] of wahl) {
          const b = bedarf(D, felder, platz, { ...frei }), v = vergleiche(steht, [...soll, ...b.dinge], [...ph.felder, ...felder], platz);
          const frueh = v.neu.filter(d => 'gm'.includes(d.art) || benutzt.some(c => inFeld(c, d.x, d.y, -.3))), fern = v.neu.length - frueh.length, abw = felder.reduce((s, c) => s + Math.abs(Math.log(c.w / D.b)) + Math.abs(Math.log(c.h / D.h)), 0) / felder.length;
          const kosten = umbauSekunden({ ...v, neu: frueh }) + fern * .5 - dort * 15 + (n - felder.length) * 60 + abw * 40 + (bisher && !bisher.includes(felder[0]) ? 200 : 0);
          if (!best || kosten < best.kosten) best = { kosten, r, abw: abw + n - felder.length, felder, D, x, k, dinge: b.dinge, ersetzt: b.ersetzt, schaetzung: !!(A.geschaetzt || A.s) };
        }
      }
      if (!best) continue;
      for (const a of ['g', 'm']) frei[a] = Math.max(0, frei[a] - best.dinge.filter(d => d.art === a).length);
      best.umgestellt = !!ph.vor; ph.bloecke.push(best); ph.felder.push(...best.felder); abweichung += best.abw; soll.push(...best.dinge); ph.ersetzt ||= best.ersetzt;
      /* Zwei Trainer: Die Hauptgruppe ist so gross wie vorgesehen, der Rest macht die Übung angepasst daneben. */
      const rest = zuZweit ? p - best.felder.length * A.p : 0; if (rest < 3) continue;
      const idee = ersatz.get(x.id) || uebungVon(x), D = gedreht(idee.varianten?.length && passendeVariante(idee, rest) ? aufbauVon({ uebung_id: idee.id, titel: '' }, rest, team, idee) : verkleinert(A, rest), best.r);
      const [f] = [[...benutzt, ...ph.felder], ph.felder].map(belegt => platzieren(Math.min(W, D.b), Math.min(H, D.h), 1, platz, belegt, torArt(D) && 1)).filter(q => q.length); if (!f) continue;
      const b = bedarf(D, f, platz, frei); ph.bloecke.push({ felder: f, D, x, k: 1, zweite: true, dinge: b.dinge, schaetzung: true }); ph.felder.push(...f); soll.push(...b.dinge); ph.ersetzt ||= b.ersetzt;
    }
    if (ph.bloecke.length) { Object.assign(ph, vergleiche(steht, soll, ph.felder, platz)); steht = ph.steht; felderVorher = ph.bloecke.filter(q => !q.zweite).flatMap(q => q.felder); benutzt.push(...ph.felder); } else Object.assign(ph, { neu: [], zieh: [], weg: [], steht, braucht: new Set() });
  }
  /* Was später dazukommt und vorher niemanden stört, steht schon vor dem Training. */
  const vorher = [];
  phasen.forEach((ph, i) => { ph.neu = ph.neu.filter(d => {
    const genug = !'gm'.includes(d.art) || phasen.slice(0, i).every(q => q.steht.filter(s => s.art === d.art).length < (d.art === 'g' ? platz.tore : platz.mini));
    if (i && (!genug || phasen.slice(0, i).some(q => q.felder.some(c => inFeld(c, d.x, d.y, -.3) && !(q === ph))))) return true;
    for (const q of phasen.slice(0, i)) if (!q.steht.includes(d)) q.steht = [...q.steht, d]; vorher.push(d); return false; }); });
  let ab = 0, luft = 0; for (const ph of phasen) { ph.umbau = Math.ceil(umbauSekunden(ph) / 60 - .25) || (umbauSekunden(ph) ? 1 : 0); ph.ab = ab += Math.max(0, ph.umbau - luft); ab += ph.minuten; luft = ['we', 'tr'].includes(ph.x.block) ? ph.minuten : 0; }   // in der Pause bleibt Zeit zum Umstellen
  const material = new Map(); for (const ph of phasen) { const n = new Map(); for (const d of ph.steht) { const k = d.art + ('ktd'.includes(d.art) ? d.f : ''); n.set(k, (n.get(k) || 0) + 1); } n.forEach((z, k) => material.set(k, Math.max(z, material.get(k) || 0))); }
  return { t, p, platz, phasen, vorher, note: phasen.reduce((s, q) => s + umbauSekunden(q), 0) + vorher.length * .4 + abweichung * 30, aufbau: Math.max(1, Math.round(vorher.reduce((s, d) => s + ({ g: 40, m: 30 }[d.art] || 8), 0) / 60)), umbau: phasen.reduce((s, q) => s + q.umbau, 0), mal: phasen.filter(q => q.umbau).length, dauer: ab,
    material: [...material].map(([k, n]) => `${n} ${k[1] ? `${n === 1 ? FARBNAME[k[1]].replace(/e$/, k[0] === 'k' ? 'e' : 'er') : FARBNAME[k[1]]} ` : ''}${ARTNAME[k[0]][n === 1 ? 0 : 1]}`) };
}
/* Der teuerste Umbau: Gibt es eine ähnliche Übung, die besser zum Platz passt? */
function wenigerUmbau(id, plan) {
  const ohne = new Set(teileVon(id).map(x => x.uebung_id)), teuer = [...plan.phasen].filter(q => q.umbau >= 2 && !q.wechsel && !q.gruppen && uebungVon(q.x)).sort((a, b) => b.umbau - a.umbau)[0]; if (!teuer) return null;
  let best = null;
  for (const q of aehnliche(teuer.x, plan.p, ohne).filter(q => q.aufbau?.e.length).slice(0, 12)) { const spart = plan.umbau - umbauPlan(id, new Map([[teuer.x.id, q]]), [plan.raster]).umbau; if (spart > 0 && (!best || spart > best.spart)) best = { x: teuer.x, q, spart }; }
  return best;
}

const TEAMFARBE = { r: '#C81E2B', b: '#2563EB', y: '#FFD400', w: '#fff', o: '#FF8A1F', g: '#0B7A3B', t: '#FFD400' };
function platzBild(plan, ph, schritt, titel) {
  const [, W, H] = PLATZ[plan.platz.teil], k = W > 60 ? 1.35 : 1, bild = form('svg', { viewBox: `-3.5 -3 ${W + 5.5} ${H + 5}`, class: 'umbaubild', role: 'img', 'aria-label': titel }), dazu = (ziel, ...e) => ziel.append(form(...e));
  const seite = 'M0 13.85h16.5v40.3H0M0 24.85h5.5v18.3H0M16.5 26.7a9.15 9.15 0 0 1 0 14.6M0 30.35h-2.2v7.3H0', linien = form('g', { class: 'linien' });
  dazu(linien, 'path', { d: 'M16.5 9h71v50h-71z', class: 'neuner' }); dazu(linien, 'path', { d: 'M0 0h104v68H0zM52 0v68M42.85 34a9.15 9.15 0 1 0 18.3 0a9.15 9.15 0 1 0-18.3 0' }); dazu(linien, 'path', { d: seite }); dazu(linien, 'path', { d: seite, transform: 'translate(104 0) scale(-1 1)' }); bild.append(linien);
  const pos = (c, D, x, y) => [c.x + x * c.w / (D.b || 1), c.y + y * c.h / (D.h || 1)];
  if (schritt !== 'aufbau') for (const B of ph.bloecke) for (const c of B.felder) for (const [art, x1, y1, x2, y2] of B.D.e) if ('fzlc'.includes(art)) {
    const [a, b] = pos(c, B.D, x1, y1), [e, f] = pos(c, B.D, x2, y2);
    if (art === 'l') dazu(bild, 'path', { d: `M${a} ${b}L${e} ${f}`, class: 'strich' }); else if (art === 'c') dazu(bild, 'ellipse', { cx: (a + e) / 2, cy: (b + f) / 2, rx: (e - a) / 2, ry: (f - b) / 2, class: 'rasenfeld' }); else dazu(bild, 'rect', { x: a, y: b, width: e - a, height: f - b, class: art === 'z' ? 'rasenfeld zone' : 'rasenfeld' });
  }
  /* Feldgrösse klein an den Rand, jede nur einmal. */
  const masse = new Set();
  if (schritt !== 'aufbau') for (const B of ph.bloecke) for (const f of B.felder) for (const [art, x1, y1, x2, y2] of B.D.e) if (art === 'f') {
    const [x0, y0] = pos(f, B.D, x1, y1), [xe, ye] = pos(f, B.D, x2, y2), c = { x: x0, y: y0, w: xe - x0, h: ye - y0 }, b = `${Math.round(c.w)} m`, h = `${Math.round(c.h)} m`, g = 1.25 * k; if (masse.has(b + h)) continue; masse.add(b + h);
    for (const [t, x, y, dreh] of [[b, c.x + c.w * .3, c.y + c.h - .5 * k, 0], [h, c.x + c.w - .5 * k, c.y + c.h * .3, -90]]) { const e = form('text', { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${dreh})`, 'font-size': String(g), 'text-anchor': 'middle', class: 'mass' }); e.textContent = t; bild.append(e); }
  }
  /* Was weiter unten steht, liegt vorne. */
  const stapel = [], ding = (d, matt) => stapel.push([d.y - ('gmtd'.includes(d.art) ? .6 : 0), zeichenAn(d.x, d.y, d.art === 'k' ? pyloneZeichen(d.f) : d.art === 't' ? tellerZeichen(d.f) : d.art === 'd' ? gummiZeichen(d.f) : d.art === 'h' ? hohePylone() : d.art === 'r' ? ringZeichen(d.f) : torZeichen(d.art === 'g', d.s), { k: d.art === 't' ? k * .78 : 'kdh'.includes(d.art) ? k : 1, matt })]);
  const umbau = schritt === 'umbau', frisch = new Set([...(ph?.neu || []), ...(ph?.zieh || []).map(z => z.nach)]);
  if (umbau) { for (const d of ph.weg) { ding(d, true); dazu(bild, 'path', { d: `M${d.x - 1.2} ${d.y - 1.2}l2.4 2.4m0-2.4l-2.4 2.4`, class: 'kreuz' }); } for (const z of ph.zieh) { dazu(bild, 'path', { d: `M${z.von.x} ${z.von.y}L${z.nach.x} ${z.nach.y}`, class: 'weg' }); dazu(bild, 'circle', { cx: z.von.x, cy: z.von.y, r: .7, class: 'weg' }); } }
  for (const d of schritt === 'aufbau' ? plan.vorher : ph.steht) ding(d, umbau ? !frisch.has(d) : schritt !== 'aufbau' && ph.bloecke.length && !ph.braucht.has(d) && !plan.vorher.includes(d) || schritt === 'teil' && ph.bloecke.length && !ph.braucht.has(d));
  if (schritt === 'teil') for (const B of ph.bloecke) for (const c of B.felder) for (const [art, x, y, f, ball] of B.D.e) if (art === 'p') { const [a, b] = pos(c, B.D, x, y); stapel.push([b + .9, zeichenAn(a, b, kindZeichen(TEAMFARBE[f] || '#fff'), { k: .9 * k })]); if (ball) stapel.push([b + 1, zeichenAn(a + 1.2 * k, b + .8 * k, ballZeichen(), { k })]); }
  bild.append(...stapel.sort((a, b) => a[0] - b[0]).map(q => q[1]), ...bild.querySelectorAll('.kreuz'));
  return bild;
}
const zaehlen = l => ['g', 'm', 'k', 't', 'r'].map(a => [a, l.filter(d => d.art === a).length]).filter(([, n]) => n).map(([a, n]) => `${n} ${ARTNAME[a][n === 1 ? 0 : 1]}`).join(', ');

const umbauStand = new Map();   // Training -> gewählter Schritt
function umbau(id) {
  const t = trainingVon(id); if (!t || !teileVon(id).length) return zeige(kopf('Umbau', '#', 'Trainings'), el('p', {}, 'Dieses Training hat noch keine Teile.'));
  const plan = umbauPlan(id), { platz, phasen } = plan, paar = gruppenPaar(id), aendern = darfAendern() && meins(t), b = beginnMinuten(t), zeit = m => b === null ? `${Math.max(0, m)}'` : uhr(b + m);
  const setze = (felder, fokus) => { const neu = { ...platz, ...felder }; if (!felder.trainer && !t.platz?.trainer && trainerDa(t)) delete neu.trainer; aendere('trainings', t, { platz: neu }); umbau(id); $(fokus)?.focus({ preventScroll: true }); };
  const schritte = [{ art: 'aufbau', name: 'Vor dem Training aufbauen', ab: -plan.aufbau, min: plan.aufbau }, ...phasen.flatMap(ph => [...(ph.umbau ? [{ art: 'umbau', ph, name: `Umbau für «${ph.name}»`, ab: ph.ab - ph.umbau, min: ph.umbau }] : []), { art: 'teil', ph, name: ph.name, ab: ph.ab, min: ph.minuten }])];
  const tafelplatz = el('section', { class: 'umbaukarte' }), liste = el('ol', { class: 'umbauliste' });
  const malen = (i, fokus) => {
    i = Math.min(schritte.length - 1, Math.max(0, i)); umbauStand.set(id, i); const { art, ph, name, ab, min } = schritte[i], punkte = [];
    if (art === 'aufbau') { punkte.push(plan.vorher.length ? zaehlen(plan.vorher) : 'Vor dem Training muss nichts stehen.'); if (platz.zaun === 'kurz' && plan.vorher.some(d => d.art === 'g' && !d.x && d.y === 34)) punkte.push('Ein 5er-Tor steht mittig im grossen Tor.'); if (phasen.some(q => q.felder.some(c => !c.x || !c.y))) punkte.push('Torlinie und Aussenlinie sind schon Seiten der Felder.'); }
    if (art === 'umbau') { if (ph.zieh.length) punkte.push(`Verschieben: ${zaehlen(ph.zieh.map(z => z.nach))}`); if (ph.neu.length) punkte.push(`Dazustellen: ${zaehlen(ph.neu)}`); if (ph.weg.length) punkte.push(`Wegnehmen: ${zaehlen(ph.weg)}`); const n = ph.zieh.length + ph.neu.length + ph.weg.length; if (n > 8) punkte.push(`Alle helfen mit: jede Person ${Math.ceil(n / plan.p) === 1 ? 'ein Stück' : `etwa ${Math.ceil(n / plan.p)} Stück`}.`); }
    if (art === 'teil') {
      for (const [wer, was] of gruppenSchritt(id, phasen.indexOf(ph))?.liste || []) punkte.push(`${wer}: ${was}`);
      if (ph.wechsel) punkte.push(`Zwei Gruppen mit je rund ${Math.ceil(plan.p / 2)} Personen. ${b === null ? `Nach ${ph.wechsel} Minuten` : `Um ${uhr(b + ph.ab + ph.wechsel)}`} wechseln sie.${platz.trainer === 2 ? ' Jeder Trainer bleibt bei seiner Übung.' : ''}`);
      for (const B of ph.bloecke) { const n = B.felder.length, c = B.felder[0], je = B.D.p; punkte.push(`${B.umgestellt ? `Umstellen auf ${nennen(B.x)}: ` : B.zweite ? 'Zweite Gruppe, angepasst: ' : ph.bloecke[1]?.zweite ? 'Hauptgruppe: ' : ph.bloecke.length > 1 ? `${nennen(B.x)}: ` : ''}${n === 1 ? '1 Feld' : `${n} Felder`}, ${B.schaetzung ? 'rund ' : ''}${Math.round(Math.max(c.w, c.h))} × ${Math.round(Math.min(c.w, c.h))} m${je ? `, ${n > 1 ? 'je ' : ''}${Math.min(je, plan.p)} Personen` : ''}`); if (B.k < .8) punkte.push('Das Feld ist etwas kleiner als vorgesehen, damit es auf den Platz passt.'); const rest = ph.gruppen ? 0 : plan.p - ph.bloecke.reduce((s, q) => s + q.felder.length * q.D.p, 0); if (ph.bloecke.length === 1 && je && rest > 0) punkte.push(`${rest === 1 ? '1 Person wechselt' : `${rest} Personen wechseln`} ab.`); }
      if (ph.ersetzt) punkte.push(`Pylonentore statt ${ph.ersetzt}, weil im Depot nicht genug stehen.`);
      if (['we', 'tr'].includes(ph.x.block)) punkte.push('Zeit zum Trinken, Wechseln und Umstellen.'); else if (!ph.bloecke.length) punkte.push(ph.offen.length ? 'Für diese Übung kennt die App den Aufbau noch nicht.' : uebungVon(ph.x) ? 'Braucht keinen Aufbau.' : 'Noch keine Übung gewählt.');
      if (ph.bloecke.length && !ph.umbau && ph !== phasen.find(q => q.bloecke.length)) punkte.push('Kein Umbau: Hier steht schon alles bereit.');
    }
    const gehe = (n, text, voll) => el('button', { type: 'button', id: n < i ? 'u-zurueck' : 'u-weiter', class: voll ? '' : 'zweit', disabled: n < 0 || n >= schritte.length, onclick: () => malen(n, n < i ? '#u-zurueck' : '#u-weiter') }, text);
    tafelplatz.replaceChildren(platzBild(plan, ph, art, `Platzplan: ${name}`), el('div', { class: 'text', role: 'status' }, el('p', { class: 'leise' }, `${zeit(ab)}${min ? `, ${art === 'teil' ? '' : 'rund '}${min} ${min === 1 ? 'Minute' : 'Minuten'}` : ''}`), el('h2', { class: 'gross' }, name), el('ul', {}, ...punkte.map(x => el('li', {}, x)))), el('div', { class: 'paar' }, gehe(i - 1, 'Zurück'), gehe(i + 1, 'Weiter', true)));
    liste.replaceChildren(...schritte.map((s, n) => el('li', {}, el('button', { type: 'button', class: s.art === 'umbau' ? 'um' : '', 'aria-current': n === i ? 'step' : null, onclick: () => { malen(n); if (!breit.matches) tafelplatz.scrollIntoView({ block: 'start' }); } }, el('strong', {}, zeit(s.ab)), el('span', {}, s.name), el('small', {}, `${s.min} Min.`)))));
    if (fokus) ($(`${fokus}:not(:disabled)`) || tafelplatz.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  };
  const vorschlagPlatz = el('div'), soll = t.minuten || summe(id), zuLang = plan.dauer - soll;
  const auswahl = (feld, name, werte) => { const f = el('select', { id: `u-${feld}`, onchange: () => setze({ [feld]: feld === 'zaun' ? f.value : +f.value }, `#u-${feld}`) }, ...werte.map(([w, n]) => el('option', { value: w, selected: w === platz[feld] }, n))); return el('div', {}, el('label', { for: `u-${feld}` }, name), f); };
  zeige(kopf('Umbau', `#training/${id}`, 'Training'),
    el('div', { class: 'platzwahl', role: 'group', 'aria-label': 'Wie viel Platz hast du?' }, ...Object.entries(PLATZ).map(([k, [name, W, H]]) => el('button', { type: 'button', id: `u-${k}`, class: 'zweit', disabled: !aendern, 'aria-pressed': String(k === platz.teil), onclick: () => setze({ teil: k }, `#u-${k}`) }, el('strong', {}, name), el('small', {}, `${W} × ${H} m`)))),
    gruppenPlan(id) ? el('details', { class: 'kasten' }, el('summary', {}, 'Gruppen und Trainer'), aendern ? gruppenWahl(id, fokus => { umbau(id); const e = $(fokus); e?.closest('details')?.setAttribute('open', ''); e?.focus({ preventScroll: true }); }) : null, gruppenBild(id)) : el('div', { class: 'platzwahl zwei', role: 'group', 'aria-label': 'Wie viele Trainer?' }, ...[1, 2].map(n => el('button', { type: 'button', id: `u-trainer-${n}`, class: 'zweit', disabled: !aendern, 'aria-pressed': String(n === platz.trainer), onclick: () => setze({ trainer: n }, `#u-trainer-${n}`) }, el('strong', {}, n === 1 ? '1 Trainer' : '2 Trainer'), n === trainerDa(t) ? el('small', {}, n === 2 && anmeldungZu(t).staff > 2 ? `${anmeldungZu(t).staff} sind angemeldet` : n === 1 ? 'ist angemeldet' : 'sind angemeldet') : null))),
    paar ? el('div', { class: 'platzwahl zwei', role: 'group', 'aria-label': 'Hauptteil' }, ...[[false, 'Alle zusammen', 'eine Übung nach der anderen'], [true, 'Zwei Gruppen', 'gleichzeitig, dann wechseln']].map(([w, name, klein]) => el('button', { type: 'button', id: `u-gruppen-${w}`, class: 'zweit', disabled: !aendern, 'aria-pressed': String(w === platz.gruppen), onclick: () => setze({ gruppen: w }, `#u-gruppen-${w}`) }, el('strong', {}, name), el('small', {}, klein)))) : null,
    el('p', { class: 'mittel', id: 'umbau-text', role: 'status' }, el('strong', {}, plan.mal ? `${plan.mal}-mal umstellen, zusammen rund ${plan.umbau} ${plan.umbau === 1 ? 'Minute' : 'Minuten'}. ` : 'Kein Umbau nötig. '), zuLang > 0 && plan.umbau ? `Mit Umbau dauert es ${zuLang} ${zuLang === 1 ? 'Minute' : 'Minuten'} länger als geplant.` : b === null ? '' : `Ende um ${uhr(b + plan.dauer)}.`),
    el('div', { class: 'umbau' }, tafelplatz, el('div', { class: 'stapel' }, vorschlagPlatz, el('section', { class: 'kasten' }, el('h2', {}, 'Ablauf mit Umbau'), liste), el('section', { class: 'kasten' }, el('h2', {}, `Material für ${plan.p} Personen`), el('p', {}, plan.material.join(', ') || 'Keines')),
      aendern ? el('details', { class: 'kasten' }, el('summary', {}, 'Zaun und Tore'), el('div', { class: 'felder' }, auswahl('zaun', 'Hoher Zaun', Object.entries(ZAUN)), el('div', { class: 'paar' }, auswahl('tore', '5er-Tore', [0, 1, 2, 3, 4].map(n => [n, String(n)])), auswahl('mini', 'Minitore', [0, 2, 4, 6, 8, 12, 16].map(n => [n, String(n)]))), el('p', { class: 'leise' }, 'Die App merkt sich das für deine nächsten Trainings.'))) : null, speicherStatus())));
  malen(umbauStand.get(id) || 0);
  if (!bib.ohneNetz && !t.platz?.trainer) anmeldungenHolen().then(neu => { if (neu && tafelplatz.isConnected) umbau(id); });
  if (aendern && plan.umbau >= 2) setTimeout(() => {
    if (!vorschlagPlatz.isConnected) return;
    if (paar && !platz.gruppen) { const spart = plan.umbau - umbauPlan(id, undefined, RASTER, true).umbau; if (spart > 0) $('#u-gruppen-true small').textContent = `spart rund ${spart} ${spart === 1 ? 'Minute' : 'Minuten'} Umbau`; }
    const v = wenigerUmbau(id, plan); if (!v) return;
    vorschlagPlatz.append(el('section', { class: 'kasten', 'aria-label': 'Vorschlag' }, el('h2', {}, 'Weniger Umbau'), el('p', {}, `«${v.q.titel}» statt «${nennen(v.x)}» spart rund ${v.spart} ${v.spart === 1 ? 'Minute' : 'Minuten'}.`), el('div', { class: 'paar' }, el('button', { type: 'button', onclick: () => { einsetzen(v.x, v.q); umbau(id); } }, 'Übernehmen'), el('a', { class: 'knopf', href: `#planen/${id}/${v.x.id}/${encodeURIComponent(v.q.id)}` }, 'Übung ansehen'))));
  }, 50);
}
