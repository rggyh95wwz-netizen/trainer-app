'use strict';
/* Auf dem Platz: eine Übung pro Karte, mit Wischen zur nächsten. Die Uhr hängt immer an der echten Zeit.
   start = wann das Training begonnen hat (ms), null = noch nicht gestartet. pause = seit wann es steht. i = welcher Teil zu sehen ist, folgt = es ist der laufende. */
let live = null, ton = null;   // live: { id, i, folgt, start, pause, karte, lief, rest, uhr, sperre, skills }
const minSek = s => `${zwei(Math.floor(s / 60))}:${zwei(Math.floor(s % 60))}`;
const schritte = id => { const g = []; for (const x of teileSichtbar(id)) if (x.minuten || !g.length) g.push([x]); else g.at(-1).push(x); return g; };
const dauer = g => g.reduce((s, x) => s + x.minuten, 0) * 60;
const bisTeil = (g, i) => g.slice(0, i).reduce((s, x) => s + dauer(x), 0);

/* Wann beginnt das Training nach Plan? null = heute nicht, ohne Beginn, noch lange nicht oder schon lange vorbei. */
function planStart(t, g) {
  const b = beginnMinuten(t); if (t.datum !== tagText(new Date()) || b === null) return null;
  const d = new Date(); d.setHours(Math.floor(b / 60), b % 60, 0, 0); const s = (Date.now() - d) / 1000; return s > -7200 && s < bisTeil(g, g.length) + 1800 ? +d : null;
}
/* Wo steht das Training jetzt? null = nicht gestartet, sonst { vorher } oder { i, rest } oder { fertig }. */
function standJetzt(l, g) {
  if (l.start === null) return null; let s = ((l.pause ?? Date.now()) - l.start) / 1000; if (s < 0) return { vorher: -s };
  for (let i = 0; i < g.length; i++) { if (s < dauer(g[i])) return { i, rest: dauer(g[i]) - s }; s -= dauer(g[i]); } return { fertig: true };
}
/* Verschobene Zeit und Pause überstehen ein Neuladen. */
const PLATZSPEICHER = 'trainer-platz';
const platzMerken = l => { try { localStorage.setItem(PLATZSPEICHER, JSON.stringify({ id: l.id, tag: tagText(new Date()), start: l.start, pause: l.pause })); } catch { /* kein Speicher */ } };
function platzGemerkt(id, g) {
  try { const m = JSON.parse(localStorage.getItem(PLATZSPEICHER)); return m?.id === id && m.tag === tagText(new Date()) && m.start && ((m.pause ?? Date.now()) - m.start) / 1000 < bisTeil(g, g.length) ? m : null; } catch { return null; }
}

/* Töne: [Sekunde, Höhe]. Wechsel = drei hohe, eine Minute vorher = zwei tiefere. */
function signal(toene = [[0, 880], [.35, 880], [.7, 880]]) {
  try {
    if (ton) { ton.resume(); for (const [ab, hz] of toene) { const o = ton.createOscillator(), g = ton.createGain(), z = ton.currentTime + ab; o.frequency.value = hz; o.connect(g); g.connect(ton.destination); g.gain.setValueAtTime(.4, z); g.gain.exponentialRampToValueAtTime(.001, z + .3); o.start(z); o.stop(z + .3); } }
  } catch { /* ohne Ton */ }
  navigator.vibrate?.([300, 150, 300]);
}
function ansage(text) {
  try { const s = window.speechSynthesis; if (!s) return; s.cancel(); const a = new SpeechSynthesisUtterance(text); a.lang = 'de-DE'; a.rate = .95; const v = s.getVoices().find(v => /^de/i.test(v.lang)); if (v) { a.voice = v; a.lang = v.lang; } s.speak(a); } catch { /* ohne Ansage */ }
}
/* Der Browser erlaubt Ton und Ansage erst nach einem Tippen. Auch das Tippen auf «Auf den Platz» zählt. */
addEventListener('click', e => {
  if (ton || !live && !e.target.closest?.('a[href^="#platz/"]')) return;
  try { ton = new AudioContext(); ton.resume(); } catch { /* ohne Ton */ } try { const a = new SpeechSynthesisUtterance(' '); a.volume = 0; window.speechSynthesis?.speak(a); } catch { /* ohne Ansage */ }
  document.querySelector('.tonhinweis')?.remove();
}, true);
const wachBleiben = async () => { try { if (live && !live.sperre && document.visibilityState === 'visible') { const s = await navigator.wakeLock.request('screen'); if (!live) return s.release(); live.sperre = s; s.addEventListener('release', () => { if (live) live.sperre = null; }); } } catch { /* nicht unterstützt */ } };
document.addEventListener('visibilitychange', wachBleiben);
function platzEnde() { document.querySelectorAll('body > dialog').forEach(d => d.close()); document.querySelector('.merkhinweis')?.remove(); if (!live) return; clearInterval(live.uhr); live.sperre?.release(); window.speechSynthesis?.cancel(); ton?.close(); ton = live = null; }

/* Ein Blatt über der Ansicht: Video oder Ablauf. Die Uhr läuft darunter weiter. */
function platzBlatt(titel, ...inhalt) {
  const d = el('dialog', { class: 'auswahl', 'aria-labelledby': 'blatt-titel', onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, el('div', { class: 'auswahl-innen' },
    el('div', { class: 'zeile auswahl-kopf' }, el('h2', { class: 'gross', id: 'blatt-titel' }, titel), el('button', { type: 'button', class: 'rund', 'aria-label': 'Schliessen', onclick: () => d.close() }, icon('zu'))), ...inhalt));
  $('#ansicht').append(d); d.showModal(); skizzenZeigen([...d.querySelectorAll('img')].filter(b => !b.src));
}
/* Eine Übung als Karte: Bild, Titel, höchstens drei Merkpunkte. Der Rest steht hinter «Ablauf und mehr». */
function platzKarte(x, { marke = '', stufe = 'h2', unten = null, name = '' } = {}) {
  const u = uebungImTeil(x), titel = nennen(x), pfade = u?.skizzen || [], bild = (p, i) => skizze(p, bildName(pfade, i, titel)), vorne = pfade.length ? bild(pfade[0], 0) : null;
  vorne?.addEventListener('load', () => { if (vorne.naturalWidth) vorne.style.setProperty('--r', vorne.naturalWidth / vorne.naturalHeight); });
  const video = videoFeld(u), nurLink = video?.tagName === 'P', alle = teilText(x, 'coaching').split('\n').map(z => z.trim().replace(/^- /, '')).filter(Boolean), ablauf = teilText(x, 'beschreibung');
  const mehr = () => [pfade.length > 1 ? el('div', { class: 'skizzen' }, ...pfade.slice(1).map((p, i) => bild(p, i + 1))) : null, alle.length > 3 || alle.some(z => z.length > 70) ? absatz('Coaching', alle.join('\n')) : null,
    ablauf ? el('section', {}, el('h2', {}, 'Ablauf'), el('p', { class: 'absatz' }, ablauf)) : null, absatz('Feldgrösse', varianteVon(uebungVon(x), x.titel)?.feld), absatz('Organisation', teilText(x, 'organisation')), absatz('Variationen', teilText(x, 'variationen')), absatz('Material', x.material)].filter(Boolean);
  const knoepfe = [nurLink ? video : video && vorne ? el('button', { type: 'button', class: 'zweit', onclick: () => platzBlatt(titel, videoFeld(u)) }, 'Video') : null, mehr().length ? el('button', { type: 'button', class: 'zweit', onclick: () => platzBlatt(titel, ...mehr()) }, 'Ablauf und mehr') : null].filter(Boolean);
  const node = el(name ? 'section' : 'article', { class: 'platzkarte', 'aria-label': name || titel }, vorne ? el('div', { class: 'kartenbild' }, vorne) : video && !nurLink ? video : null,
    el('div', { class: 'kartentext' }, marke ? el('p', { class: 'leise marke' }, marke) : null, el(stufe, { class: 'kartentitel', tabindex: stufe === 'h1' ? '-1' : null }, titel), x.notiz ? el('p', { class: 'platznotiz' }, x.notiz) : null,
      alle.length ? el('ul', { class: 'merk' }, ...alle.slice(0, 3).map(z => el('li', {}, z))) : ablauf ? el('p', { class: 'kurztext' }, ablauf) : null, x.uebung_id && !u ? el('p', { class: 'leise' }, 'Diese Übung ist nicht mehr freigegeben.') : null, basisZeile(x, u), knoepfe.length ? el('div', { class: 'kartenknoepfe' }, ...knoepfe) : null, unten));
  return { node, bilder: vorne ? [vorne] : [], leer: !(u || alle.length || ablauf || x.notiz || x.material) };
}

/* Alle 60 Sekunden der nächste zufällige Skill, auch wenn die Trainingszeit nicht läuft. Ein Klick geht sofort weiter und beginnt die Minute neu. */
function skillKarte(id, l) {
  const s = l.skills ||= { folge: skillFolge(), n: 0, seit: 0 }, zeit = el('p', { class: 'leise' }), platzhalter = el('div', { class: 'kartenhuelle' }); let jetzt = null; s.seit = Date.now();
  const stelle = () => {
    const um = Math.floor((Date.now() - s.seit) / 1000 / SKILLZEIT); if (um > 0) { s.n += um; s.seit += um * SKILLZEIT * 1000; }
    zeit.textContent = `Nächster Skill in ${Math.ceil(SKILLZEIT - (Date.now() - s.seit) / 1000)} Sekunden`;
    const u = s.folge[s.n % s.folge.length]; if (u.id === jetzt) return; jetzt = u.id;
    const k = platzKarte(leererTeil(id, 0, 'tr', { uebung_id: u.id, minuten: 0 }), { name: 'Skill-Vorschlag', unten: el('div', { class: 'skillweiter' }, weiter, zeit) }); platzhalter.replaceChildren(k.node); skizzenZeigen(k.bilder);
  };
  const weiter = el('button', { type: 'button', onclick: () => { s.n++; s.seit = Date.now(); stelle(); weiter.focus({ preventScroll: true }); } }, 'Nächster Skill');
  return { node: platzhalter, bilder: [], stelle };
}
/* Wer ist wo: bis zwei Gruppen ausgeschrieben, ab drei kurz nebeneinander. Hinweise ohne Gruppe stehen darunter. */
function werWo(info) {
  const l = info.liste.filter(q => q[2]), rest = info.liste.filter(q => !q[2]), eng = l.length > 2;
  return [l.length ? el('ul', { class: 'werwo' }, ...l.map(([wer, was, k]) => el('li', {}, el('span', { class: 'nurvorlesen' }, `${wer}: ${was}`), el('strong', { 'aria-hidden': 'true' }, eng ? k.oben[1] : k.oben[0]), el('span', { 'aria-hidden': 'true' }, eng ? k.unten[1] : k.unten[0])))) : null,
    ...rest.map(([wer, was]) => el('p', { class: 'platzhinweis' }, `${wer}: ${was}`))];
}

function platz(id) {
  const t = trainingVon(id), g = t ? schritte(id) : [];
  if (!g.length) return zeige(kopf('Auf dem Platz', '#', 'Trainings'), el('p', {}, 'Dieses Training hat noch keine Teile.'));
  if (live?.id !== id) { if (live) { clearInterval(live.uhr); live.sperre?.release(); } const m = platzGemerkt(id, g); live = { id, i: 0, folgt: true, start: m?.start ?? planStart(t, g), pause: m?.pause ?? null, karte: 0, lief: null, rest: null }; }
  const l = live, p = standJetzt(l, g); if (l.folgt && p?.i !== undefined) l.i = p.i; if (l.i >= g.length) l.i = 0;
  const block = g[l.i], letzter = l.i === g.length - 1, naechster = g[l.i + 1], schluss = letzter && !t.vorlage && meins(t), ansagen = i => { const x = g[i][0], n = gruppenSchritt(id, i)?.titel || teilName(x), titel = vonSelbst.has(x.titel) ? '' : teilTitel(x); return titel && !/^Spielen lernen/.test(n) ? `${n}, ${titel}` : n; };
  const neu = felder => { Object.assign(l, felder); platzMerken(l); platz(id); }, gehe = i => { l.karte = 0; neu({ i, folgt: standJetzt(l, g)?.i === i }); };

  /* Kopf: schliessen, Countdown, Start und Pause, Uhrzeit. */
  const anzeige = el('div', { class: 'uhr', role: 'timer' }), uhrzeit = el('strong', { class: 'name' }), hinweis = el('p', { class: 'platzhinweis', role: 'status' });
  const los = el('button', { type: 'button', class: 'rund voll', onclick: () => {
    const s = standJetzt(l, g), jetzt = Date.now(); if (!s || s.vorher) return neu({ start: jetzt - bisTeil(g, l.i) * 1000, pause: null, folgt: true });
    neu(l.pause === null ? { pause: jetzt } : { start: l.start + jetzt - l.pause, pause: null });
  } });
  const segmente = el('div', { class: 'segmente', 'aria-hidden': 'true' }, ...g.map((s, i) => { const e = el('span', { class: i < (p?.i ?? l.i) ? 'war' : i === (p?.i ?? l.i) ? 'jetzt' : '' }); e.style.flexGrow = Math.max(1, dauer(s)); return e; }));
  /* Wer blättert, sieht den andern Teil, die Uhr läuft weiter. Danach zurück oder ab hier weitermachen. */
  const andere = p?.i !== undefined && !l.folgt ? el('div', { class: 'platzwechsel' }, el('p', { class: 'platzhinweis' }, `Jetzt läuft: ${gruppenSchritt(id, p.i)?.titel || teilName(g[p.i][0])}`), el('button', { type: 'button', class: 'chip', onclick: () => gehe(p.i) }, 'Zurück zu jetzt'), el('button', { type: 'button', class: 'chip', onclick: () => { l.karte = 0; neu({ start: Date.now() - bisTeil(g, l.i) * 1000, pause: null, folgt: true }); } }, 'Ab hier weiter')) : null;
  const plan = planStart(t, g), um = plan !== null && l.start !== null ? Math.round((l.start - plan) / 60000) : 0;
  const verschoben = !andere && plan !== null && l.pause === null && l.start !== null && Math.abs(l.start - plan) > 20000 ? el('div', { class: 'platzwechsel' }, um ? el('p', { class: 'platzhinweis' }, `${Math.abs(um)} Min. ${um > 0 ? 'später' : 'früher'} als geplant`) : null, el('button', { type: 'button', class: 'chip', onclick: () => { l.karte = 0; neu({ start: plan, pause: null, folgt: true }); } }, 'Der Uhrzeit folgen')) : null;

  const info = gruppenSchritt(id, l.i), skill = mitSkills(block[0]) ? skillKarte(id, l) : null, paar = t.platz?.gruppen && gruppenPaar(id), j = paar ? paar.indexOf(block[0]) : -1;
  const wer = info ? werWo(info) : j < 0 ? [] : [el('p', { class: 'platzhinweis' }, el('strong', {}, j ? 'Gruppen wechseln. ' : 'Zwei Gruppen. '), `Gruppe ${j ? 2 : 1} ist hier, Gruppe ${j ? 1 : 2} bei «${nennen(paar[1 - j])}».`)];
  const dabei = info ? info.teile : block.map((x, i) => ({ x, marke: i ? 'Dazu' : '' })), big = q => !!q.x.uebung_id?.startsWith('B4-') && !!q.marke, titelOben = info?.titel || (skill ? nennen(block[0]) : '');
  const karten = dabei.map((q, i) => ({ ...platzKarte(q.x, { marke: big(q) ? 'Big 4' : q.marke, stufe: !i && !titelOben ? 'h1' : 'h2' }), q })).filter((k, i) => !(skill && !i && k.leer)); if (skill) karten.unshift({ ...skill, q: { marke: '' , x: {} } });
  const vier = karten.filter(k => big(k.q)), wo = i => { const k = karten[i]; return vier.length > 1 && vier.includes(k) ? `Big 4, ${vier.indexOf(k) + 1} von ${vier.length}` : vier.length > 1 ? blockName(block[0]) : `Übung ${i + 1} von ${karten.length}`; };
  l.karte = Math.min(l.karte, karten.length - 1);

  /* Wischen macht der Browser. Die Pfeile und Punkte gehen mit. */
  const stand = el('span', { role: 'status' }), punkte = el('span', { class: 'punkte', 'aria-hidden': 'true' }, ...karten.map(() => el('i'))), bahn = el('div', { class: 'karten' }, ...karten.map(k => k.node));
  const schritt = () => karten.length > 1 ? karten[1].node.offsetLeft - karten[0].node.offsetLeft : 0, zu = (i, sanft) => bahn.scrollTo({ left: i * schritt(), behavior: sanft && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  const pfeil = (d, name) => el('button', { type: 'button', class: 'viereck', 'aria-label': name, onclick: () => { const i = Math.max(0, Math.min(karten.length - 1, l.karte + d)); zeigeStand(i); zu(i, true); } }, icon(d < 0 ? 'links' : 'rechts')), links = pfeil(-1, 'Vorherige Übung'), rechts = pfeil(1, 'Nächste Übung');
  const zeigeStand = i => { l.karte = i; if (stand.textContent !== wo(i)) stand.textContent = wo(i); [...punkte.children].forEach((e, n) => e.classList.toggle('an', n === i)); links.disabled = i === 0; rechts.disabled = i === karten.length - 1; karten.forEach((k, n) => { k.node.inert = n !== i; }); };
  let breite = 0, ruhe; bahn.addEventListener('scroll', () => { clearTimeout(ruhe); ruhe = setTimeout(() => { if (bahn.clientWidth === breite && schritt()) zeigeStand(Math.max(0, Math.min(karten.length - 1, Math.round(bahn.scrollLeft / schritt())))); }, 90); }, { passive: true });

  const oben = el('div', { class: 'platzoben' },
    el('header', { class: 'platzkopf' }, el('a', { class: 'rund', href: t.vorlage ? `#training/${id}` : '#', 'aria-label': 'Platzansicht schliessen' }, icon('zu')), anzeige, los, el('div', { class: 'uhrzeit' }, el('span', { class: 'leise' }, 'Uhrzeit'), uhrzeit)), segmente,
    el('p', { class: 'leise platzteil' }, `Teil ${l.i + 1} von ${g.length} · ${blockName(block[0])}`), titelOben ? el('h1', { tabindex: '-1' }, titelOben) : null, hinweis, ton ? null : el('p', { class: 'platzhinweis tonhinweis' }, 'Tippe einmal auf den Bildschirm, dann kommen Ton und Ansage.'), andere, verschoben, ...wer);
  /* Worauf sich eine Notiz bezieht: die Karte, die gerade zu sehen ist. */
  const hier = () => { const x = karten[l.karte]?.q.x || block[0]; return { uebung_id: uebungVon(x)?.id || null, teil: [info?.titel || blockName(block[0]), x.id && nennen(x)].filter((s, i, a) => s && a.indexOf(s) === i).join(', ') }; };
  const fuss = el('div', { class: 'fuss' }, karten.length > 1 ? el('div', { class: 'blaettern' }, links, el('div', {}, punkte, stand), rechts) : null,
    el('div', { class: 'reihe' }, el('button', { type: 'button', class: 'viereck', 'aria-label': 'Vorheriger Teil', disabled: l.i === 0, onclick: () => gehe(l.i - 1) }, icon('links')), el('button', { type: 'button', class: 'viereck plus', 'aria-label': 'Merken und mehr', onclick: () => merkBlatt(id, hier) }, icon('plus')),
      schluss ? el('a', { class: 'knopf weiterteil', href: `#rueckblick/${id}` }, el('strong', {}, 'Zum Rückblick'), icon('haken')) : el('button', { type: 'button', class: 'weiterteil', disabled: letzter, onclick: () => gehe(l.i + 1) }, el('span', {}, el('span', { class: 'leise' }, letzter ? 'Letzter Teil' : 'Nächster Teil'), naechster ? el('strong', {}, ` ${gruppenSchritt(id, l.i + 1)?.titel || teilTitel(naechster[0]) || blockName(naechster[0])}`) : null), icon('rechts'))));
  const seite = el('div', { class: 'platz' }, oben, bahn, fuss); zeige(seite);
  zeigeStand(l.karte); skizzenZeigen(karten.flatMap(k => k.bilder));
  /* Beim Drehen bleibt die gleiche Karte stehen. Quer braucht der Text die Höhe von Kopf und Fuss. */
  new ResizeObserver(() => { if (!seite.isConnected) return; seite.style.setProperty('--oben', `${oben.offsetHeight}px`); seite.style.setProperty('--unten', `${fuss.offsetHeight}px`); if (bahn.clientWidth !== breite) { breite = bahn.clientWidth; zu(l.karte); } }).observe(seite);

  const setzeLos = (name, zeichen) => { if (los.getAttribute('aria-label') === name) return; los.setAttribute('aria-label', name); los.title = name; los.replaceChildren(icon(zeichen)); };
  function tick() {
    if (live !== l) return;
    const jetzt = new Date(); uhrzeit.textContent = uhr(jetzt.getHours() * 60 + jetzt.getMinutes()); skill?.stelle();
    if (l.start === null) { const s = planStart(t, g); if (s !== null) { l.start = s; return platz(id); } }
    const s = standJetzt(l, g); los.hidden = !!s?.fertig;
    if (!s) { setzeLos('Zeit starten', 'spielen'); anzeige.textContent = minSek(dauer(block)); hinweis.textContent = ''; return; }
    if (s.vorher) { setzeLos('Jetzt starten', 'spielen'); anzeige.textContent = s.vorher >= 3600 ? `${Math.floor(s.vorher / 3600)}:${minSek(s.vorher % 3600)}` : minSek(Math.ceil(s.vorher)); hinweis.textContent = `Beginn um ${uhr(beginnMinuten(t))} Uhr`; return; }
    /* Neuer Teil: Ton, und wer den laufenden Teil ansieht, geht mit. */
    const nun = s.fertig ? g.length : s.i; if (l.lief !== null && l.lief !== nun && l.pause === null) { const vor = l.lief === nun - 1; l.lief = nun; l.rest = null; if (vor) signal(); if (!s.fertig) { if (l.folgt) l.karte = 0; else if (l.i === nun) l.folgt = true; platz(id); if (l.folgt) scrollTo(0, 0); return; } } l.lief = nun;
    if (s.fertig) { anzeige.textContent = '00:00'; hinweis.textContent = 'Das Training ist zu Ende.'; return; }
    setzeLos(l.pause === null ? 'Pause' : 'Weiterlaufen', l.pause === null ? 'pause' : 'spielen'); anzeige.textContent = minSek(Math.ceil(s.rest)); hinweis.textContent = l.pause === null ? '' : 'Pause. Danach läuft das Training entsprechend später weiter.';
    /* Eine Minute vorher: Ton und Ansage. Nicht, wenn die App erst danach aufgeht. */
    if (l.pause === null && l.rest > 60 && s.rest <= 60 && s.rest > 45) { signal([[0, 660], [.35, 660]]); const text = g[s.i + 1] ? `Noch eine Minute. Danach: ${ansagen(s.i + 1)}.` : 'Noch eine Minute, dann ist das Training zu Ende.'; setTimeout(() => ansage(text), 800); } l.rest = s.rest;
  }
  clearInterval(l.uhr); l.uhr = setInterval(tick, 500); tick(); wachBleiben();
}
