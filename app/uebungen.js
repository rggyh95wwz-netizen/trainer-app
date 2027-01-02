'use strict';
/* Übungen: Suche, Filter, Ansicht einer Übung, Bewertung, Favoriten, Sperren. */
const TEILE = { ein: 'Einleitung', p1: 'Aufwärmen', p2: 'Aktivierung', p3: 'Explosivität', sf: 'Spielform', ue: 'Übung', spiel: 'Spiel', aus: 'Ausklang' };
const FOKUS = { TE: 'Technik', TA: 'Taktik', PE: 'Persönlichkeit', AT: 'Athletik' };
const SEITE = 30;
const LEER = { q: '', teil: '', fokus: '', quelle: '', nur: '', alle: '', video: '', spieler: '', passt: '', art: '', zeit: '' };
let bib;   // siehe datenSetzen()
let filter = { ...LEER }, gezeigt = SEITE;

/* «1 gegen 1», «1:1», «1v1» und «1 vs. 1» finden dasselbe. Punkte, Striche und Akzente zählen nicht. */
const einfach = t => (t || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/(\d+)\s*(?:gegen|vs?\.?|:)\s*(?=\d)/g, '$1gegen').replace(/[^a-z0-9]+/g, ' ').trim();

async function alle(tabelle, spalten, ordnung) {
  const zeilen = [];
  for (;;) {
    const { data, error, count } = await db.from(tabelle).select(spalten, { count: 'exact' }).order(ordnung).range(zeilen.length, zeilen.length + 999);
    if (error) throw error;
    zeilen.push(...data);
    if (!data.length || zeilen.length >= (count ?? 0)) return zeilen;
  }
}

async function datenHolen(ich) {
  const [uebungen, quellen, wertung, trainings, teile, teams, notizen] = await Promise.all([
    alle('uebungen', 'id, person, quelle, titel, teil, fokus, gruppe, typ, spielphase, feld, beschreibung, organisation, coaching, variationen, skizzen, video, video_ab, video_bis, video_extern, video_kommentar, varianten, aufbau, gesperrt, aufstellung, gruppe_a, gruppe_b, material', 'id'),
    alle('quellen', 'id, name, gesperrt', 'name'),
    alle('bewertungen', 'uebung_id, sterne, favorit_kinder, favorit_jugend, kommentar', 'uebung_id'),
    alle('trainings', 'id, person, team_id, vorlage, fuer_alle, code, titel, datum, beginn, minuten, anzahl, fokus, ziele, rueckblick, platz, aus_claude, vorher_id:vorher->training->>id', 'id'),
    alle('training_teile', 'id, training_id, pos, block, uebung_id, titel, minuten, organisation, beschreibung, coaching, variationen, material, notiz', 'id'),
    alle('teams', 'id, person, name, fcf_team', 'name'),
    alle('platz_notizen', 'id, person, training_id, uebung_id, teil, text, bild, erstellt', 'id')]);
  return notizenDazu({ ich, uebungen, quellen, wertung, trainings, teile, teams, notizen });
}
/* roh ist der Stand, den offline.js auf dem Gerät ablegt. Der Rest sind Wege, schnell darin zu suchen. */
function datenSetzen(roh, ohneNetz = null) {
  bib = { roh, ich: roh.ich, uebungen: roh.uebungen, ohneNetz, nachId: new Map(roh.uebungen.map(u => [u.id, u])), quellen: new Map(roh.quellen.map(q => [q.id, q])), wertung: new Map(roh.wertung.map(w => [w.uebung_id, w])), such: new Map() };
  bib.uebungen.forEach(suchbar);
}
function suchbar(u) {
  const titel = ` ${einfach(u.titel)} `;
  bib.such.set(u.id, { titel, text: `${titel}${einfach([u.gruppe, u.typ, u.spielphase, u.feld, TEILE[u.teil], FOKUS[u.fokus], quellenname(u), u.beschreibung, u.organisation, u.coaching, u.variationen, ...(u.varianten || []).map(v => v.titel)].join(' '))} ` });
}
const wertungMerken = (id, w) => { bib.wertung.set(id, w); bib.roh.wertung = [...bib.wertung].map(([uebung_id, x]) => ({ ...x, uebung_id })); merken(); };
const quellenname = u => bib.quellen.get(u.quelle)?.name || (u.person ? 'Eigene Übung' : '');
const wertung = id => bib.wertung.get(id) || { sterne: null, favorit_kinder: false, favorit_jugend: false, kommentar: '' };

function treffer() {
  const satz = einfach(filter.q), woerter = satz.split(' ').filter(Boolean);
  /* Zahlen nur am Wortanfang suchen, sonst findet «1 gegen 1» auch «11 gegen 11». */
  const hat = (text, w) => text.includes(/^\d/.test(w) ? ` ${w}` : w);
  const punkte = ({ titel, text }) => !satz ? 1 : hat(titel, satz) ? 4 : woerter.every(w => hat(titel, w)) ? 3 : hat(text, satz) ? 2 : woerter.every(w => hat(text, w)) ? 1 : 0;
  const liste = [], x = filter.passt && bib.roh.teile.find(y => y.id === filter.passt), vor = x && filter.zeit ? zuletztKarte(trainingVon(x.training_id)) : null, nur = x ? new Map(passende(x).map((z, i, l) => [z.u.id, { art: z.art, s: l.length - i }])) : null;
  for (const u of bib.uebungen) {
    if (istGrundsatz(u)) continue;
    if (nur && (!nur.has(u.id) || filter.art && nur.get(u.id).art !== filter.art || vor && !zeitPasst(filter.zeit, vor.get(u.id)))) continue;
    if (filter.teil && u.teil !== filter.teil || filter.fokus && u.fokus !== filter.fokus || filter.quelle && u.quelle !== filter.quelle) continue;
    const v = videoArt(u); if (filter.video && (filter.video === 'mit' ? !v : filter.video === 'ohne' ? v : v !== filter.video)) continue;
    if (filter.spieler && !spielerzahlen(u).has(filter.spieler)) continue;
    const w = wertung(u.id);
    if (filter.nur === 'eigene' && !u.person) continue;
    if (filter.nur === 'kinder' && !w.favorit_kinder || filter.nur === 'jugend' && !w.favorit_jugend || filter.nur === 'bewertet' && !w.sterne) continue;
    const p = punkte(bib.such.get(u.id));
    if (p) liste.push({ u, p, s: filter.nur === 'bewertet' ? w.sterne : 0, r: nur?.get(u.id).s || 0 });
  }
  return liste.sort((a, b) => b.s - a.s || b.p - a.p || b.r - a.r).map(x => x.u);
}

/* Skizzen liegen im privaten Speicher. Jeder Link gilt 12 Stunden und wird im Speicher der Seite gemerkt. */
const links = new Map();
async function skizzenZeigen(alleBilder) {
  const bilder = [];
  for (const b of alleBilder) { const lokal = await skizzeLokal(b.dataset.pfad); if (lokal) b.src = lokal; else bilder.push(b); }
  if (!bilder.length) return;
  const fehlend = [...new Set(bilder.map(b => b.dataset.pfad).filter(p => !(links.get(p)?.bis > Date.now())))];
  if (fehlend.length) {
    const { data } = await db.storage.from('skizzen').createSignedUrls(fehlend, 43200);
    for (const d of data || []) if (d.signedUrl) links.set(d.path, { url: d.signedUrl, bis: Date.now() + 39600000 });
  }
  for (const b of bilder) { const l = links.get(b.dataset.pfad); if (l) b.src = l.url; else b.replaceWith(el('span', { class: 'leise' }, 'Skizze nicht verfügbar')); }
}
const skizze = (pfad, alt) => el('img', { 'data-pfad': pfad, alt, loading: 'lazy', decoding: 'async',
  onerror: e => { links.delete(pfad); e.target.replaceWith(el('span', { class: 'leise' }, 'Skizze nicht geladen')); } });

/* «bewegt-…» ist eine gezeichnete Spielidee, die in Schleife läuft. Aus Videos: «clip-…» läuft von selbst in Schleife, «schritte-…» zeigt vier Bilder mit kurzen Sätzen. Beides bringt das Einlesen. */
const istBewegt = p => p.includes('/bewegt-'), istClip = p => p.includes('/clip-'), istSchritte = p => p.includes('/schritte-');
const bildName = (pfade, i, titel) => istBewegt(pfade[i]) ? `So läuft es: ${titel}` : istClip(pfade[i]) ? `Bewegtes Bild zu ${titel}` : istSchritte(pfade[i]) ? `Schritt für Schritt: ${titel}` : pfade.length > 1 ? `Skizze ${i + 1} zu ${titel}` : `Skizze zu ${titel}`;
/* In Listen die ruhige, kleine Skizze. */
const listenBild = u => u.skizzen.find(p => !istBewegt(p) && !istClip(p) && !istSchritte(p)) || u.skizzen[0];

/* auswahl beim Planen: wohin (Link zur Ansicht) oder nehmen (Klick setzt die Übung ein). */
function karte(u, auswahl, vor) {
  const w = wertung(u.id), bild = u.skizzen.length ? skizze(listenBild(u), '') : null;
  const marken = [w.favorit_kinder ? 'Favorit Kinder' : null, w.favorit_jugend ? 'Favorit Jugend' : null, u.gesperrt ? 'Gesperrt' : null].filter(Boolean);
  const art = videoArt(u), zeichen = art && el('span', { class: 'videozeichen' }, icon('spielen'), art === 'clip' ? 'Clip' : art === 'app' ? 'Video' : videoId(u.video) ? 'YouTube' : 'Link');
  const inhalt = [el('span', { class: 'bild' }, bild || el('span', { class: 'ohne' }, 'Ohne Skizze'), zeichen || null),
    el('span', { class: 'text' }, el('strong', {}, u.titel),
      el('span', { class: 'leise' }, [filter.passt ? ARTEN[artVon(u)] : TEILE[u.teil], FOKUS[u.fokus], quellenname(u)].filter(Boolean).join(' · ')),
      w.sterne ? el('span', { class: 'sterne', role: 'img', 'aria-label': `${w.sterne} von 5 Sternen` }, '★'.repeat(w.sterne)) : null,
      vor ? vorMarke(vor.get(u.id)) : null, marken.length ? el('span', { class: 'marken' }, ...marken.map(m => el('span', {}, m))) : null)];
  return el('li', {}, auswahl?.nehmen ? el('button', { type: 'button', class: 'karte bildkarte', onclick: () => auswahl.nehmen(u) }, ...inhalt)
    : el('a', { class: 'karte bildkarte', href: (auswahl?.wohin || '#uebung/') + encodeURIComponent(u.id) }, ...inhalt));
}

/* Ohne Suche: Skizzenwand mit Favoriten und ein paar Übungen pro Teil, jeden Tag andere. */
function skizzenwand(auswahl, alleVon) {
  const anTag = Math.floor(Date.now() / 864e5), anzahl = breit.matches ? 5 : 4;
  const gruppe = (titel, liste, setzen) => {
    if (!liste.length) return null;
    const mit = liste.filter(u => u.skizzen.length), quelle = mit.length >= anzahl ? mit : liste, ab = anTag * anzahl % quelle.length;
    return el('section', { class: 'wandgruppe' }, el('div', { class: 'zeile' }, el('h2', { class: 'gross' }, titel), liste.length > anzahl ? el('button', { type: 'button', class: 'text', 'aria-label': `Alle ansehen: ${titel}`, onclick: () => alleVon(setzen) }, `Alle ${liste.length}`) : null),
      el('ul', { class: 'wand' }, ...[...quelle.slice(ab), ...quelle.slice(0, ab)].slice(0, anzahl).map(u => karte(u, auswahl))));
  };
  const lieb = s => bib.uebungen.filter(u => wertung(u.id)[s]);
  return [gruppe('Favoriten Kinder', lieb('favorit_kinder'), { nur: 'kinder' }), gruppe('Favoriten Jugend', lieb('favorit_jugend'), { nur: 'jugend' }),
    ...['p1', 'p2', 'p3', 'ue', 'sf', 'spiel', 'aus', 'ein'].map(k => gruppe(TEILE[k], bib.uebungen.filter(u => u.teil === k), { teil: k })),
    el('button', { type: 'button', class: 'zweit', onclick: () => alleVon({ alle: '1' }) }, `Alle ${bib.uebungen.length} Übungen anzeigen`)].filter(Boolean);
}

/* Suche, Filter und Treffer. Steht auf der Seite «Übungen», beim Auswählen und am Computer neben dem Training. */
function uebungsFeld(auswahl) {
  const anzahl = el('p', { class: 'leise', role: 'status' }), ul = el('ul', { class: 'wand' }), wand = el('div'), passt = el('div'), mehr = el('button', { type: 'button', class: 'zweit' }, 'Mehr anzeigen');
  let gefunden = [], warten; if (!auswahl) { filter.passt = filter.art = filter.zeit = ''; passtTeil = null; }
  const anhaengen = (von, bis) => {
    const vor = auswahl && passtTeil ? zuletztKarte(trainingVon(passtTeil.training_id)) : null, neu = gefunden.slice(von, bis).map(u => karte(u, auswahl, vor));
    ul.append(...neu); mehr.hidden = gefunden.length <= bis;
    skizzenZeigen(neu.flatMap(k => [...k.querySelectorAll('img')]));
  };
  const suchen = () => {
    const aktiv = Object.values(filter).some(Boolean); leeren.hidden = !Object.entries(filter).some(([k, v]) => v && !['passt', 'art', 'zeit'].includes(k)); ul.replaceChildren(); wand.replaceChildren(); passt.replaceChildren((auswahl && passendKnoepfe(setze)) || '');
    gefunden = treffer(); anzahl.textContent = gefunden.length ? `${gefunden.length} ${gefunden.length === 1 ? 'Übung' : 'Übungen'}` : filter.passt ? 'Nichts Passendes gefunden. Tippe auf «Alle Übungen».' : 'Nichts gefunden. Versuche es mit weniger Wörtern oder Filtern.';
    if (aktiv) return anhaengen(0, gezeigt);
    mehr.hidden = true; wand.append(...skizzenwand(auswahl, setze)); skizzenZeigen([...wand.querySelectorAll('img')]);
  };
  const setze = neu => { clearTimeout(warten); Object.assign(filter, neu); if (feld.value !== filter.q) feld.value = filter.q; gezeigt = SEITE; for (const s of node.querySelectorAll('select')) s.value = filter[s.id.slice(2)]; suchen(); if (Object.values(neu).some(Boolean) && wandWar()) node.scrollIntoView(); };
  const wandWar = () => node.getBoundingClientRect().top < 0;
  const feld = el('input', { id: 'suche', type: 'search', placeholder: 'Pass, 1 gegen 1 …', value: filter.q, autocomplete: 'off', enterkeyhint: 'search',
    oninput: () => { clearTimeout(warten); warten = setTimeout(() => setze({ q: feld.value }), 150); } });
  const wahl = (name, titel, werte) => el('div', {}, el('label', { for: `f-${name}` }, titel),
    el('select', { id: `f-${name}`, onchange: e => setze({ [name]: e.target.value }) }, el('option', { value: '' }, 'Alle'),
      ...werte.map(([v, t]) => el('option', { value: v, selected: filter[name] === v }, t))));
  const gibt = spalte => new Set(bib.uebungen.map(u => u[spalte]));
  const [teile, foki, quellen] = [gibt('teil'), gibt('fokus'), gibt('quelle')];
  const zaehler = {}; for (const u of bib.uebungen) for (const z of spielerzahlen(u)) zaehler[z] = (zaehler[z] || 0) + 1;
  const zahlen = Object.keys(zaehler).filter(z => zaehler[z] > 2 || z === filter.spieler).sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  const leeren = el('button', { type: 'button', class: 'text', onclick: () => { filter = { ...LEER, passt: filter.passt }; plaetze.delete(location.hash); setze({}); } }, 'Suche und Filter leeren');
  mehr.onclick = () => { const von = gezeigt; gezeigt += SEITE; anhaengen(von, gezeigt); ul.children[von]?.firstChild.focus({ preventScroll: true }); };
  const node = el('div', { class: 'uebungsfeld' }, passt,
    el('form', { class: 'suche', role: 'search', onsubmit: e => { e.preventDefault(); feld.blur(); } }, el('label', { for: 'suche', class: 'nurvorlesen' }, 'Suchen'), feld,
      el('details', { class: 'filterfeld', open: ['teil', 'fokus', 'quelle', 'nur', 'video', 'spieler'].some(k => filter[k]) }, el('summary', {}, 'Filter'), el('div', { class: 'filter' },
        wahl('teil', 'Teil', Object.entries(TEILE).filter(([k]) => teile.has(k))),
        wahl('fokus', 'Fokus', Object.entries(FOKUS).filter(([k]) => foki.has(k))),
        wahl('spieler', 'Spielerzahl', zahlen.map(z => [z, z])),
        wahl('quelle', 'Quelle', [...bib.quellen.values()].filter(q => quellen.has(q.id)).map(q => [q.id, q.name])),
        wahl('nur', 'Meine Auswahl', [['kinder', 'Favoriten Kinder'], ['jugend', 'Favoriten Jugend'], ['bewertet', 'Bewertet, beste zuerst'], ['eigene', 'Eigene Übungen']]),
        wahl('video', 'Video', [['mit', 'Mit Video'], ['clip', 'Kurzer Clip, auch ohne Netz'], ['app', 'Läuft in der App'], ['link', 'Nur auf YouTube'], ['ohne', 'Ohne Video']])))),
    el('div', { class: 'zeile' }, anzahl, leeren), wand, ul, mehr);
  suchen();
  return { node, setze };
}
function listeZeigen(auswahl) {
  const oben = auswahl ? kopf('Übung wählen', auswahl.zurueck, 'Training') : kopf('Übungen');
  if (!bib.uebungen.length) return zeige(oben, el('p', {}, 'Die Bibliothek ist noch leer.'),
    bib.ich.rolle === 'inhaber' ? el('p', {}, 'Unter ', el('a', { href: '#mehr' }, 'Mehr'), ' kannst du deine Übungen einlesen.') : null, neueUebungLink(auswahl));
  zeige(oben, neueUebungLink(auswahl), uebungsFeld(auswahl).node);
}

const absatz = (titel, text) => {
  const zeilen = (text || '').split('\n').map(z => z.trim()).filter(Boolean);
  return zeilen.length ? el('section', {}, el('h2', {}, titel), zeilen.length === 1 ? el('p', {}, zeilen[0]) : el('ul', {}, ...zeilen.map(z => el('li', {}, z.replace(/^- /, ''))))) : null;
};

function uebungZeigen(id, auswahl) {
  const u = bib.nachId.get(id), zurueck = [auswahl?.zurueck || '#uebungen', auswahl?.name || 'Übungen'];
  if (!u) return zeige(kopf('Übung', ...zurueck), el('p', {}, 'Diese Übung gibt es nicht oder sie ist gesperrt.'));
  let v = varianteVon(u, auswahl?.titel) || ersteVariante(u, auswahl?.personen);
  const skizzen = (w = mitVariante(u, v), welche = () => true) => w.skizzen.map((p, i) => welche(p) ? skizze(p, bildName(w.skizzen, i, w.titel)) : null).filter(Boolean);
  const lauf = v ? skizzen(u, istBewegt) : [];   // Zeigt die Spielidee und bleibt stehen, wenn die Variante wechselt
  const wandel = el('div');   // Was von der Variante abhängt
  const malen = () => {
    const w = mitVariante(u, v), bilder = skizzen(w, p => !istBewegt(p));
    wandel.replaceChildren(...[variantenFeld(u, v, neu => { v = neu; malen(); }), bilder.length ? el('div', { class: 'skizzen' }, ...bilder) : null, videoFeld(w, false), videoZeigt(u, v), absatz('Feldgrösse', v.feld)].filter(Boolean)); skizzenZeigen(bilder);
  };
  const bilder = v ? [] : skizzen(u); if (v) malen();
  zeige(kopf(u.titel, ...zurueck),
    auswahl?.nehmen ? el('button', { type: 'button', class: 'riesig', onclick: () => auswahl.nehmen(v?.titel) }, 'Diese Übung nehmen') : null,
    el('p', { class: 'leise' }, [TEILE[u.teil], FOKUS[u.fokus], quellenname(u), u.gruppe, u.spielphase, u.feld].filter(Boolean).join(' · ')), zuletztFeld(u),
    ...(v ? [lauf.length ? el('div', { class: 'skizzen' }, ...lauf) : null, wandel] : [bilder.length ? el('div', { class: 'skizzen' }, ...bilder) : null, videoFeld(u, !auswahl && darfUebung(u))]),
    u.beschreibung ? el('section', {}, el('h2', {}, 'Ablauf'), el('p', { class: 'absatz' }, u.beschreibung)) : null,
    absatz('Organisation', u.organisation), absatz('Coaching', u.coaching), basisFeld(u), absatz('Variationen', u.variationen), auswahl ? null : notizenZurUebung(u), kommentarFeld(u),
    auswahl ? null : wertungsfeld(u), auswahl ? null : aendernFeld(u), auswahl ? null : sperrfeld(u));
  skizzenZeigen([...lauf, ...bilder]); $('#ansicht h1').focus({ preventScroll: true });
}

/* Sofort anzeigen, dann speichern. Bei einem Fehler gilt wieder der alte Stand. */
async function bewerten(id, aenderung) {
  const alt = wertung(id), neu = { ...alt, ...aenderung }; wertungMerken(id, neu);
  const { error } = await db.from('bewertungen').upsert({ person: bib.ich.id, uebung_id: id, sterne: neu.sterne, favorit_kinder: neu.favorit_kinder, favorit_jugend: neu.favorit_jugend, kommentar: neu.kommentar }, { onConflict: 'person,uebung_id' });
  if (error && bib.wertung.get(id) === neu) wertungMerken(id, alt);
  return error;
}
async function bewertenMelden(id, aenderung, status, malen) {
  const p = bewerten(id, aenderung); malen?.(); status.textContent = 'Wird gespeichert …';
  const fehler = await p; if (fehler) malen?.(); status.textContent = fehler ? fehlertext(fehler) : 'Gespeichert.';
}
function sternReihe(u, status) {
  const reihe = el('div', { class: 'sternwahl', role: 'group', 'aria-label': `Bewertung von ${u.titel}` });
  const malen = fokus => {
    const n0 = wertung(u.id).sterne;
    reihe.replaceChildren(...[1, 2, 3, 4, 5].map(n => el('button', { type: 'button', class: 'stern', 'aria-pressed': String(n0 === n), 'aria-label': `${n} ${n === 1 ? 'Stern' : 'Sterne'}`,
      onclick: () => bewertenMelden(u.id, { sterne: wertung(u.id).sterne === n ? null : n }, status, () => malen(n)) }, n0 >= n ? '★' : '☆')));
    if (fokus) reihe.children[fokus - 1].focus();
  };
  malen(); return reihe;
}
function wertungsfeld(u) {
  const status = el('p', { class: 'leise', role: 'status' });
  const notiz = el('textarea', { id: 'kommentar', rows: 3, maxlength: 4000, onchange: () => bewertenMelden(u.id, { kommentar: notiz.value }, status) }); notiz.value = wertung(u.id).kommentar;
  const lieb = [['favorit_kinder', 'Favorit Kinder'], ['favorit_jugend', 'Favorit Jugend']].map(([s, t]) => {
    const malen = () => k.setAttribute('aria-pressed', String(!!wertung(u.id)[s]));
    const k = el('button', { type: 'button', class: 'wahl', onclick: () => bewertenMelden(u.id, { [s]: !wertung(u.id)[s] }, status, malen) }, t); malen(); return k;
  });
  return el('section', { class: 'kasten' }, el('h2', {}, 'Meine Bewertung'), sternReihe(u, status), el('div', { class: 'paar' }, ...lieb), el('label', { for: 'kommentar' }, 'Notiz, nur für dich'), notiz, status);
}

function sperrfeld(u) {
  if (bib.ich.rolle !== 'inhaber' || u.person) return null;
  const quelle = bib.quellen.get(u.quelle);
  return el('section', { class: 'kasten' }, el('h2', {}, 'Freigabe'),
    quelle?.gesperrt ? el('p', { class: 'leise' }, `Die ganze Quelle ${quelle.name} ist gesperrt. Das änderst du unter Mehr.`) : null,
    schalter('Für andere gesperrt', u.gesperrt, async an => {
      const { data, error } = await db.from('uebungen').update({ gesperrt: an }).eq('id', u.id).select('id');
      if (!error && data.length) u.gesperrt = an;
      return error || (data.length ? null : {});
    }));
}

/* Schalter, der erst umspringt, wenn die Datenbank zugestimmt hat. */
function schalter(text, an, speichern) {
  const status = el('span', { class: 'leise', role: 'status' });
  const feld = el('input', { type: 'checkbox', checked: an, onchange: async () => {
    const neu = feld.checked; feld.disabled = true; status.textContent = 'Wird gespeichert …';
    const fehler = await speichern(neu);
    feld.disabled = false; if (fehler) feld.checked = !neu;
    status.textContent = fehler ? fehlertext(fehler) : 'Gespeichert.';
  } });
  return el('label', { class: 'schalter' }, feld, el('span', {}, text), status);
}
