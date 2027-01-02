'use strict';
/* Kurzhilfe beim Planen: ein Satz, ein Vorschlag, Übernehmen oder Verwerfen. Rechnet ohne Netz und ohne KI.
   Was sie nicht versteht, gehört in die Claude-App. */
const ZAHLWORT = { ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 };
const nennen = x => teilTitel(x) || blockName(x);
/* Mehr als ein Viertel wartet, oder es reicht nicht für ein Feld: Dann passt eine andere Übung besser. */
const passtSchlecht = (A, p) => !!A && (A.knapp || A.rest * 4 > p);

/* Ähnliche Übungen aus demselben Bereich, die besten zuerst. */
function aehnliche(x, p, ohne) {
  const u = uebungVon(x), arten = artenFuer(x), t = trainingVon(x.training_id), nur = passende(x).length > 0, teil = u?.teil || BLOECKE[x.block]?.teil, punkte = q => {
    const A = aufteilen(tafelAngabe(q), p), w = wertung(q.id);
    return (u && q.gruppe && q.gruppe === u.gruppe ? 3 : 0) + (u && q.fokus === u.fokus ? 2 : 0) + (w.sterne || 0) + (w.favorit_kinder || w.favorit_jugend ? 2 : 0) + (A ? passtSchlecht(A, p) ? -9 : 2 - A.rest / p * 4 : 0);
  };
  return bib.uebungen.filter(q => (nur ? arten.includes(artVon(q)) && passtAlter(q, artVon(q), t) : q.teil === teil) && !ohne.has(q.id)).map(q => [punkte(q), q]).sort((a, b) => b[0] - a[0] || a[1].titel.localeCompare(b[1].titel, 'de')).map(z => z[1]);
}
const statt = (x, q) => [`Statt ${nennen(x)}`, q.titel];
const einsetzen = (x, q) => aendere('training_teile', x, { uebung_id: q.id, titel: '', organisation: null, beschreibung: null, coaching: null, variationen: null });

/* Liefert { titel, zeilen, tun } oder { nein } oder { claude }. «tun» ändert erst nach dem Übernehmen. */
function kurzhilfe(id, satz, gezeigt = new Set()) {
  const t = trainingVon(id), teile = teileVon(id), summeJetzt = summe(id), p = anzahlFuer(t), offenerTeil = teile.find(x => x.id === bauFuer(id).an);
  const text = ` ${satz.toLowerCase().replace(/\d+\s*(?:gegen|vs?\.?|:)\s*\d+/g, ' ').replace(/[a-zäöü]+/g, w => ZAHLWORT[w] ?? w)} `, n = +(text.match(/\d+/)?.[0] ?? NaN);
  const minuten = (ziel, mehr = {}) => {
    ziel = Math.min(300, Math.max(5, ziel)); if (ziel === summeJetzt) return { nein: `Das Training dauert schon ${ziel} Minuten.` };
    const plan = verteilt(id, ziel - summeJetzt); if (!plan) return { nein: ziel < summeJetzt ? 'So kurz geht es nur mit einem Teil weniger.' : 'Länger geht es nur mit einem weiteren Teil.' };
    return { titel: `Neu ${ziel} Minuten`, zeilen: teile.filter(x => plan.has(x.id) && plan.get(x.id) !== x.minuten).map(x => [nennen(x), `${x.minuten} auf ${plan.get(x.id)} Minuten`]), tun: () => { minutenSetzen(id, plan); if (t.minuten !== ziel) aendere('trainings', t, { minuten: ziel }); }, ...mehr };
  };
  if (/stunde/.test(text)) return minuten(/halbe/.test(text) ? /\d/.test(text) ? n * 60 + 30 : 30 : /viertelstunde/.test(text) ? summeJetzt + (/länger|mehr/.test(text) ? 15 : -15) : (n || 1) * 60);
  if (/min|kürzer|länger|dauer/.test(text)) {
    const um = /weniger|kürzer|später/.test(text) && !/\bauf \d/.test(text) ? -1 : /länger|mehr/.test(text) && !/\bauf \d/.test(text) ? 1 : 0;
    return Number.isNaN(n) ? um ? minuten(summeJetzt + um * 15) : { claude: true } : minuten(um ? summeJetzt + um * n : n);
  }
  if (!Number.isNaN(n) && /nur|\bda\b|komm|kind|person|spieler|fehl|krank|sind|abgemeldet|dazu|mehr|weniger/.test(text)) {
    if (t.vorlage) return { nein: 'Eine Vorlage hat keine Anzahl Personen. Sag es beim Training selbst.' };
    const weg = /fehl|krank|abgemeldet|weniger|komm\w* nicht|nicht \w*komm/.test(text), neu = Math.min(40, Math.max(2, weg ? p - n : /dazu|mehr/.test(text) ? p + n : n));
    if (neu === t.anzahl) return { nein: `Mit ${neu} Personen ist schon gerechnet.` };
    const tausch = new Map(), groesse = new Map(), ohne = new Set(teile.map(x => x.uebung_id)), zeilen = [['Personen', t.anzahl ? `${t.anzahl} auf ${neu}` : String(neu)]];
    for (const x of teile) {
      /* Eine Spielidee bleibt, nur die Spielerzahl passt sich an. */
      const idee = uebungVon(x), bisher = varianteVon(idee, x.titel), v = !x.titel || bisher ? passendeVariante(idee, neu, bisher) : null;
      if (v) { groesse.set(x, v.titel); zeilen.push([nennen(x), `${v.spieler}, ${felderText(aufteilen({ art: 'spiel', a: v.a, b: v.b }, neu), '')}`]); continue; }
      const u = uebungImTeil(x), A = aufteilen(tafelAngabe(u), neu); if (!A || A.art === 'kreis') continue;
      const q = passtSchlecht(A, neu) ? aehnliche(x, neu, ohne).find(q => { const B = aufteilen(tafelAngabe(q), neu); return B && !passtSchlecht(B, neu); }) : null;
      if (q) { tausch.set(x, q); ohne.add(q.id); zeilen.push(statt(x, q)); } else zeilen.push([nennen(x), felderText(A, '')]);
    }
    return { titel: `Angepasst auf ${neu} Personen`, zeilen, tun: () => { aendere('trainings', t, { anzahl: neu }); tausch.forEach((q, x) => einsetzen(x, q)); groesse.forEach((titel, x) => { if (x.titel !== titel) aendere('training_teile', x, { titel }); }); return [...tausch.keys(), ...groesse.keys()]; } };
  }
  if (/spiel/.test(text) && /mehr|länger/.test(text)) {
    const sp = spielTeil(id), plan = sp && verteilt(id, -10, sp.id); if (!plan) return { nein: sp ? 'Mehr Spiel geht nur, wenn ein Teil wegfällt.' : 'In diesem Training gibt es noch kein Spiel.' };
    plan.set(sp.id, sp.minuten + 10); return { titel: 'Mehr Spiel', zeilen: teile.filter(x => plan.has(x.id) && plan.get(x.id) !== x.minuten).map(x => [nennen(x), `${x.minuten} auf ${plan.get(x.id)} Minuten`]), tun: () => minutenSetzen(id, plan) };
  }
  if (/ander|tausch|ersetz|statt/.test(text)) {
    if (!offenerTeil) return { nein: 'Tippe zuerst den Teil an, den du tauschen willst.' };
    const q = aehnliche(offenerTeil, p, new Set([...teile.map(x => x.uebung_id), ...gezeigt]))[0]; if (!q) return { nein: 'Dafür gibt es in der Sammlung nichts Passendes mehr.' };
    gezeigt.add(q.id); const A = aufteilen(tafelAngabe(q), p);
    return { titel: 'Eine Übung tauschen', nochmals: true, zeilen: [statt(offenerTeil, q), ...(A ? [[`Mit ${p} Personen`, felderText(A, '')]] : [])], tun: () => { einsetzen(offenerTeil, q); return [offenerTeil]; } };
  }
  return { claude: true };
}

/* Eingabe und Vorschlag auf der Planungsseite. «danach» zeichnet das Training neu. */
function kurzhilfeFeld(id, danach) {
  const t = trainingVon(id), platz = el('div', { role: 'status' }), feld = el('input', { type: 'text', maxlength: 200, autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Was ist anders?', placeholder: t.vorlage ? 'Was ist anders? 75 Minuten' : 'Was ist anders? Nur 12 da' });
  const leeren = text => { platz.replaceChildren(text ? el('p', { class: 'sagt' }, text) : ''); feld.focus({ preventScroll: true }); };
  const fragen = (satz, gezeigt) => {
    const v = kurzhilfe(id, satz, gezeigt); if (v.nein) return leeren(v.nein);
    if (v.claude) return platz.replaceChildren(el('div', { class: 'kasten' }, el('p', {}, 'Das verstehe ich hier nicht. Ich kann: Anzahl Personen, Dauer, mehr Spiel, andere Übung.'), t.vorlage ? null : el('a', { class: 'knopf', href: claudeLink(t.datum, true), target: '_blank', rel: 'noopener noreferrer' }, 'Mit Claude besprechen')));
    const ja = el('button', { type: 'button', onclick: () => { standMerken(id); const b = bauFuer(id); b.text = ''; b.neu = new Set(); const neu = v.tun(); if (neu) { b.text = `${v.titel}.`; b.neu = new Set(neu.map(x => x.id)); } feld.value = ''; leeren(''); danach(); } }, 'Übernehmen');
    platz.replaceChildren(el('section', { class: 'kasten kurzhilfe', 'aria-label': 'Vorschlag' }, el('h2', {}, v.titel), el('dl', {}, ...v.zeilen.flatMap(([a, c]) => [el('dt', {}, a), el('dd', {}, c)])),
      el('div', { class: 'paar' }, ja, el('button', { type: 'button', class: 'zweit', onclick: () => leeren('') }, 'Verwerfen')), v.nochmals ? el('button', { type: 'button', class: 'text', onclick: () => fragen(satz, gezeigt) }, 'Nochmals eine andere') : null)); ja.focus({ preventScroll: true });
  };
  return el('div', {}, el('form', { class: 'kurzfrage', onsubmit: e => { e.preventDefault(); if (feld.value.trim()) fragen(feld.value, new Set()); } }, feld, el('button', { type: 'submit', class: 'viereck', 'aria-label': 'Vorschlag holen' }, icon('rechts'))), platz);
}
