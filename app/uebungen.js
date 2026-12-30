'use strict';
/* Übungen: Suche, Filter, Ansicht einer Übung, Bewertung, Favoriten, Sperren. */
const TEILE = { ein: 'Einleitung', p1: 'Aufwärmen', p2: 'Aktivierung', p3: 'Explosivität', sf: 'Spielform', ue: 'Übung', spiel: 'Spiel', aus: 'Ausklang' };
const FOKUS = { TE: 'Technik', TA: 'Taktik', PE: 'Persönlichkeit', AT: 'Athletik' };
const SEITE = 30;
const LEER = { q: '', teil: '', fokus: '', quelle: '', nur: '' };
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
  const [uebungen, quellen, wertung, trainings, teile, teams] = await Promise.all([
    alle('uebungen', 'id, person, quelle, titel, teil, fokus, gruppe, typ, spielphase, feld, beschreibung, organisation, coaching, variationen, skizzen, video, gesperrt', 'id'),
    alle('quellen', 'id, name, gesperrt', 'name'),
    alle('bewertungen', 'uebung_id, sterne, favorit_kinder, favorit_jugend, kommentar', 'uebung_id'),
    alle('trainings', 'id, person, team_id, vorlage, fuer_alle, code, titel, datum, beginn, minuten, anzahl, fokus, ziele, rueckblick', 'id'),
    alle('training_teile', 'id, training_id, pos, block, uebung_id, titel, minuten, organisation, beschreibung, coaching, variationen, material, notiz', 'id'),
    alle('teams', 'id, person, name', 'name')]);
  return { ich, uebungen, quellen, wertung, trainings, teile, teams };
}
/* roh ist der Stand, den offline.js auf dem Gerät ablegt. Der Rest sind Wege, schnell darin zu suchen. */
function datenSetzen(roh, ohneNetz = null) {
  bib = { roh, ich: roh.ich, uebungen: roh.uebungen, ohneNetz, nachId: new Map(roh.uebungen.map(u => [u.id, u])), quellen: new Map(roh.quellen.map(q => [q.id, q])), wertung: new Map(roh.wertung.map(w => [w.uebung_id, w])), such: new Map() };
  for (const u of bib.uebungen) {
    const titel = ` ${einfach(u.titel)} `;
    bib.such.set(u.id, { titel, text: `${titel}${einfach([u.gruppe, u.typ, u.spielphase, u.feld, TEILE[u.teil], FOKUS[u.fokus], quellenname(u), u.beschreibung, u.organisation, u.coaching, u.variationen].join(' '))} ` });
  }
}
const wertungMerken = (id, w) => { bib.wertung.set(id, w); bib.roh.wertung = [...bib.wertung].map(([uebung_id, x]) => ({ ...x, uebung_id })); merken(); };
const quellenname = u => bib.quellen.get(u.quelle)?.name || (u.person ? 'Eigene Übung' : '');
const wertung = id => bib.wertung.get(id) || { sterne: null, favorit_kinder: false, favorit_jugend: false, kommentar: '' };

function treffer() {
  const satz = einfach(filter.q), woerter = satz.split(' ').filter(Boolean);
  /* Zahlen nur am Wortanfang suchen, sonst findet «1 gegen 1» auch «11 gegen 11». */
  const hat = (text, w) => text.includes(/^\d/.test(w) ? ` ${w}` : w);
  const punkte = ({ titel, text }) => !satz ? 1 : hat(titel, satz) ? 4 : woerter.every(w => hat(titel, w)) ? 3 : hat(text, satz) ? 2 : woerter.every(w => hat(text, w)) ? 1 : 0;
  const liste = [];
  for (const u of bib.uebungen) {
    if (filter.teil && u.teil !== filter.teil || filter.fokus && u.fokus !== filter.fokus || filter.quelle && u.quelle !== filter.quelle) continue;
    const w = wertung(u.id);
    if (filter.nur === 'kinder' && !w.favorit_kinder || filter.nur === 'jugend' && !w.favorit_jugend || filter.nur === 'bewertet' && !w.sterne) continue;
    const p = punkte(bib.such.get(u.id));
    if (p) liste.push({ u, p, s: filter.nur === 'bewertet' ? w.sterne : 0 });
  }
  return liste.sort((a, b) => b.s - a.s || b.p - a.p).map(x => x.u);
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

function karte(u, wohin = `#uebung/`) {
  const w = wertung(u.id), bild = u.skizzen[0] ? skizze(u.skizzen[0], '') : null;
  const marken = [w.favorit_kinder ? 'Favorit Kinder' : null, w.favorit_jugend ? 'Favorit Jugend' : null, u.gesperrt ? 'Gesperrt' : null].filter(Boolean);
  return el('li', {}, el('a', { class: 'karte', href: wohin + encodeURIComponent(u.id) },
    el('span', { class: 'bild' }, bild),
    el('span', { class: 'text' }, el('strong', {}, u.titel),
      el('span', { class: 'leise' }, [TEILE[u.teil], FOKUS[u.fokus], quellenname(u)].filter(Boolean).join(' · ')),
      w.sterne ? el('span', { class: 'sterne', role: 'img', 'aria-label': `${w.sterne} von 5 Sternen` }, '★'.repeat(w.sterne)) : null,
      marken.length ? el('span', { class: 'marken' }, ...marken.map(m => el('span', {}, m))) : null)));
}

/* auswahl: { zurueck, wohin } beim Auswählen für ein Training, sonst leer. */
function listeZeigen(auswahl) {
  const oben = () => auswahl ? kopf('Übung wählen', auswahl.zurueck, 'Training') : kopf('Übungen');
  if (!bib.uebungen.length) return zeige(oben(), el('p', {}, 'Die Bibliothek ist noch leer.'),
    bib.ich.rolle === 'inhaber' ? el('p', {}, 'Unter ', el('a', { href: '#mehr' }, 'Mehr'), ' kannst du deine Übungen einlesen.') : null);
  const anzahl = el('p', { class: 'leise', role: 'status' }), ul = el('ul', { class: 'karten' }), mehr = el('button', { type: 'button', class: 'zweit' }, 'Mehr anzeigen');
  let gefunden = [];
  const anhaengen = (von, bis) => {
    const neu = gefunden.slice(von, bis).map(u => karte(u, auswahl?.wohin));
    ul.append(...neu); mehr.hidden = gefunden.length <= bis;
    skizzenZeigen(neu.flatMap(k => [...k.querySelectorAll('img')]));
  };
  const suchen = () => {
    gefunden = treffer(); ul.replaceChildren(); anhaengen(0, gezeigt);
    anzahl.textContent = gefunden.length ? `${gefunden.length} ${gefunden.length === 1 ? 'Übung' : 'Übungen'}` : 'Nichts gefunden. Versuche es mit weniger Wörtern oder Filtern.';
    leeren.hidden = !Object.values(filter).some(Boolean);
  };
  let warten;
  const setze = (name, wert) => { filter[name] = wert; gezeigt = SEITE; suchen(); };
  const feld = el('input', { id: 'suche', type: 'search', placeholder: 'zum Beispiel Pass oder 1 gegen 1', value: filter.q, autocomplete: 'off', enterkeyhint: 'search',
    oninput: () => { clearTimeout(warten); warten = setTimeout(() => setze('q', feld.value), 150); } });
  const wahl = (name, titel, werte) => el('div', {}, el('label', { for: `f-${name}` }, titel),
    el('select', { id: `f-${name}`, onchange: e => setze(name, e.target.value) }, el('option', { value: '' }, 'Alle'),
      ...werte.map(([v, t]) => el('option', { value: v, selected: filter[name] === v }, t))));
  const gibt = spalte => new Set(bib.uebungen.map(u => u[spalte]));
  const [teile, foki, quellen] = [gibt('teil'), gibt('fokus'), gibt('quelle')];
  const leeren = el('button', { type: 'button', class: 'text', onclick: () => { filter = { ...LEER }; gezeigt = SEITE; plaetze.delete(location.hash); listeZeigen(auswahl); } }, 'Suche und Filter leeren');
  mehr.onclick = () => { const von = gezeigt; gezeigt += SEITE; anhaengen(von, gezeigt); ul.children[von]?.querySelector('a').focus({ preventScroll: true }); };
  zeige(oben(),
    el('form', { class: 'suche', role: 'search', onsubmit: e => { e.preventDefault(); feld.blur(); } }, el('label', { for: 'suche' }, 'Suchen'), feld,
      el('div', { class: 'filter' },
        wahl('teil', 'Teil', Object.entries(TEILE).filter(([k]) => teile.has(k))),
        wahl('fokus', 'Fokus', Object.entries(FOKUS).filter(([k]) => foki.has(k))),
        wahl('quelle', 'Quelle', [...bib.quellen.values()].filter(q => quellen.has(q.id)).map(q => [q.id, q.name])),
        wahl('nur', 'Meine Auswahl', [['kinder', 'Favoriten Kinder'], ['jugend', 'Favoriten Jugend'], ['bewertet', 'Bewertet, beste zuerst']]))),
    el('div', { class: 'zeile' }, anzahl, leeren), ul, mehr);
  suchen();
}

const absatz = (titel, text) => {
  const zeilen = (text || '').split('\n').map(z => z.trim()).filter(Boolean);
  return zeilen.length ? el('section', {}, el('h2', {}, titel), zeilen.length === 1 ? el('p', {}, zeilen[0]) : el('ul', {}, ...zeilen.map(z => el('li', {}, z.replace(/^- /, ''))))) : null;
};

function uebungZeigen(id, auswahl) {
  const u = bib.nachId.get(id), zurueck = [auswahl?.zurueck || '#uebungen', 'Übungen'];
  if (!u) return zeige(kopf('Übung', ...zurueck), el('p', {}, 'Diese Übung gibt es nicht oder sie ist gesperrt.'));
  const bilder = u.skizzen.map((p, i) => skizze(p, u.skizzen.length > 1 ? `Skizze ${i + 1} zu ${u.titel}` : `Skizze zu ${u.titel}`));
  zeige(kopf(u.titel, ...zurueck),
    auswahl ? el('button', { type: 'button', onclick: auswahl.nehmen }, 'Diese Übung nehmen') : null,
    el('p', { class: 'leise' }, [TEILE[u.teil], FOKUS[u.fokus], quellenname(u), u.gruppe, u.spielphase, u.feld].filter(Boolean).join(' · ')),
    bilder.length ? el('div', { class: 'skizzen' }, ...bilder) : null,
    u.video ? el('p', {}, el('a', { class: 'knopf', href: u.video, target: '_blank', rel: 'noopener noreferrer' }, 'Video ansehen')) : null,
    u.beschreibung ? el('section', {}, el('h2', {}, 'Ablauf'), el('p', { class: 'absatz' }, u.beschreibung)) : null,
    absatz('Organisation', u.organisation), absatz('Coaching', u.coaching), absatz('Variationen', u.variationen),
    auswahl ? null : wertungsfeld(u), auswahl ? null : sperrfeld(u));
  skizzenZeigen(bilder); $('#ansicht h1').focus({ preventScroll: true });
}

function wertungsfeld(u) {
  const status = el('p', { class: 'leise', role: 'status' }), feld = el('section', { class: 'kasten' });
  const speichern = async (aenderung, fertig) => {
    const alt = wertung(u.id), neu = { ...alt, ...aenderung };
    wertungMerken(u.id, neu); if (!('kommentar' in aenderung)) malen(fertig);
    status.textContent = 'Wird gespeichert …';
    const { error } = await db.from('bewertungen').upsert({ person: bib.ich.id, uebung_id: u.id, sterne: neu.sterne, favorit_kinder: neu.favorit_kinder, favorit_jugend: neu.favorit_jugend, kommentar: neu.kommentar }, { onConflict: 'person,uebung_id' });
    if (error && bib.wertung.get(u.id) === neu) { wertungMerken(u.id, alt); if (!('kommentar' in aenderung)) malen(fertig); }
    status.textContent = error ? fehlertext(error) : 'Gespeichert.';
  };
  const notiz = el('textarea', { id: 'kommentar', rows: 3, maxlength: 4000, onchange: () => speichern({ kommentar: notiz.value }) });
  notiz.value = wertung(u.id).kommentar;
  const oben = el('div');
  function malen(fokus) {
    const w = wertung(u.id);
    const knopf = (name, an, text, tun, klasse) => el('button', { type: 'button', class: klasse, 'data-name': name, 'aria-pressed': String(an), onclick: tun }, text);
    oben.replaceChildren(
      el('div', { class: 'sternwahl', role: 'group', 'aria-label': 'Bewertung' }, ...[1, 2, 3, 4, 5].map(n => {
        const k = knopf(`s${n}`, w.sterne === n, w.sterne >= n ? '★' : '☆', () => speichern({ sterne: w.sterne === n ? null : n }, `s${n}`), 'stern');
        k.setAttribute('aria-label', `${n} ${n === 1 ? 'Stern' : 'Sterne'}`); return k;
      })),
      el('div', { class: 'paar' }, ...[['favorit_kinder', 'Favorit Kinder'], ['favorit_jugend', 'Favorit Jugend']].map(([s, t]) => knopf(s, w[s], t, () => speichern({ [s]: !w[s] }, s), 'wahl'))));
    if (fokus) oben.querySelector(`[data-name="${fokus}"]`).focus();
  }
  malen();
  feld.append(el('h2', {}, 'Meine Bewertung'), oben, el('label', { for: 'kommentar' }, 'Notiz, nur für dich'), notiz, status);
  return feld;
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
