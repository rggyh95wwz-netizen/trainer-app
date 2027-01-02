'use strict';
/* Trainings: Liste, Vorlagen, Ansicht. Ein Teil mit 0 Minuten gehört zum Teil davor, zum Beispiel ein zweites Feld. */
const BLOECKE = {
  p1: { bereich: 'Einstieg', name: 'Aufwärmen', minuten: 12, teil: 'p1' }, p2: { bereich: 'Einstieg', name: 'Aktivierung', minuten: 8, teil: 'p2' },
  p3: { bereich: 'Einstieg', name: 'Explosivität', minuten: 10, teil: 'p3' }, h1: { bereich: 'Hauptteil', name: 'Hauptteil 1', minuten: 15, teil: 'sf' },
  h2: { bereich: 'Hauptteil', name: 'Hauptteil 2', minuten: 15, teil: 'sf' }, sp: { bereich: 'Hauptteil', name: 'Spiel', minuten: 20, teil: 'spiel' },
  au: { bereich: 'Ausklang', name: 'Ausklang', minuten: 5, teil: 'aus' },
  fv: { bereich: 'Einstieg', name: 'Freies Spiel, Start freiwillig', minuten: 20, teil: 'spiel' }, fs: { bereich: 'Einstieg', name: 'Freies Spiel', minuten: 10, teil: 'spiel' }, ei: { bereich: 'Einstieg', name: 'Einleitung', minuten: 10, teil: 'ein', fokus: 'TE' }, eb: { bereich: 'Einstieg', name: 'Aufwärmen mit Spass', minuten: 10, teil: 'ein' },
  vi: { bereich: 'Hauptteil', name: 'Vielseitigkeit', minuten: 15, teil: 'ein', fokus: 'AT' }, sl: { bereich: 'Hauptteil', name: 'Spielen lernen', minuten: 15, teil: 'sf' }, sb: { bereich: 'Hauptteil', name: 'Spielblock', minuten: 30, teil: 'sf' }, zb: { bereich: 'Hauptteil', name: 'Technik und Schnelligkeit', minuten: 15, teil: 'ue' },
  tr: { bereich: 'Einstieg', name: 'Trinkpause', minuten: 5, teil: 'ein' }, we: { bereich: 'Einstieg', name: 'Wechsel', minuten: 2 }, go: { bereich: 'Hauptteil', name: 'Goalietraining', minuten: 0 } };
const zwei = n => String(n).padStart(2, '0');
const tagText = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const datumLang = s => new Date(`${s}T12:00`).toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: s.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' });
const datumKurz = s => new Date(`${s}T12:00`).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'long' });
const uhr = m => `${zwei(Math.floor(m / 60) % 24)}:${zwei(m % 60)}`;

const trainingVon = id => bib.roh.trainings.find(t => t.id === id);
const teileVon = id => bib.roh.teile.filter(x => x.training_id === id).sort((a, b) => a.pos - b.pos);
/* Ohne Goalietrainer bleiben die Teile fürs Goalietraining gespeichert, werden aber nirgends gezeigt. */
const teileSichtbar = id => { const aus = trainingVon(id)?.platz?.goalie === false; return teileVon(id).filter(x => !(aus && x.block === 'go')); };
const uebungVon = x => x.uebung_id ? bib.nachId.get(x.uebung_id) : null;
const blockName = x => BLOECKE[x.block]?.name || 'Teil';
const teilTitel = x => x.titel || uebungVon(x)?.titel || '';
const teilText = (x, feld) => x[feld] ?? uebungVon(x)?.[feld] ?? '';
const teamName = t => bib.roh.teams.find(x => x.id === t.team_id)?.name || '';
const summe = id => teileVon(id).reduce((s, x) => s + x.minuten, 0);
const meins = t => t.person === bib.ich.id;
const beginnMinuten = t => t.beginn ? +t.beginn.slice(0, 2) * 60 + +t.beginn.slice(3, 5) : null;
const darfAendern = () => !bib.ohneNetz;

/* Von wann bis wann jeder Teil dauert, in Minuten ab Beginn. */
function zeiten(teile) { let ab = 0; return teile.map(x => { const von = ab; ab += x.minuten; return { von, bis: ab }; }); }
function zeitText(t, z) { const b = beginnMinuten(t); return z.bis === z.von ? '' : b === null ? `${z.bis - z.von} Min.` : `${uhr(b + z.von)} bis ${uhr(b + z.bis)}`; }

function trainingKarte(t) {
  const b = beginnMinuten(t), m = summe(t.id);
  return el('li', {}, el('a', { class: 'karte einfach', href: `#training/${t.id}` }, el('span', { class: 'text' },
    el('strong', {}, t.vorlage ? t.titel || 'Vorlage' : datumLang(t.datum)),
    el('span', {}, t.vorlage ? [t.code, t.anzahl ? `${t.anzahl} Personen` : ''].filter(Boolean).join(' · ') : [teamName(t), t.titel].filter(Boolean).join(' · ')),
    el('span', { class: 'leise' }, [b === null ? '' : `${uhr(b)} bis ${uhr(b + m)}`, `${m} Min.`, t.fokus.map(f => FOKUS[f]).join(', ')].filter(Boolean).join(' · ')))));
}
function trainingsListe() {
  const heute = tagText(new Date()), alleT = bib.roh.trainings.filter(t => !t.vorlage && meins(t));
  const kommend = alleT.filter(t => t.datum >= heute).sort((a, b) => (a.datum + (a.beginn || '')).localeCompare(b.datum + (b.beginn || '')));
  const vorbei = alleT.filter(t => t.datum < heute).sort((a, b) => b.datum.localeCompare(a.datum));
  const alt = el('ul', { class: 'karten' }, ...vorbei.slice(0, 10).map(trainingKarte));
  zeige(kopf('Alle Trainings', '#', 'Woche'),
    kommend.length ? el('ul', { class: 'karten' }, ...kommend.map(trainingKarte)) : el('p', { class: 'leise' }, 'Kein Training geplant.'),
    vorbei.length ? el('section', {}, el('h2', {}, 'Vergangen'), alt,
      vorbei.length > 10 ? el('button', { type: 'button', class: 'zweit', onclick: e => { alt.append(...vorbei.slice(10).map(trainingKarte)); e.target.remove(); } }, `Alle ${vorbei.length} anzeigen`) : null) : null);
}
function vorlagenListe() {
  const v = bib.roh.trainings.filter(t => t.vorlage).sort((a, b) => (a.code ? 1 : 0) - (b.code ? 1 : 0) || !a.code?.startsWith('FCF') - !b.code?.startsWith('FCF') || (a.code || a.titel).localeCompare(b.code || b.titel, 'de', { numeric: true }));
  zeige(kopf('Vorlagen', '#', 'Trainings'), v.length ? el('ul', { class: 'karten' }, ...v.map(trainingKarte))
    : el('p', {}, 'Noch keine Vorlage. Öffne ein Training und wähle «Als Vorlage speichern».'));
}

/* Neue Trainings. Fehlschlag beim zweiten Schritt räumt den ersten wieder weg. */
const neueId = () => crypto.randomUUID();
const TEILFELDER = ['pos', 'block', 'uebung_id', 'titel', 'minuten', 'organisation', 'beschreibung', 'coaching', 'variationen', 'material', 'notiz'];
const leererTeil = (training_id, pos, block, mehr) => ({ id: neueId(), training_id, pos, block, uebung_id: null, titel: '', minuten: BLOECKE[block]?.minuten ?? 10, organisation: null, beschreibung: null, coaching: null, variationen: null, material: '', notiz: '', ...mehr });
function leeresTraining(datum, angaben = vereinAngaben(datum)) {
  const id = neueId(), letztes = bib.roh.trainings.filter(t => !t.vorlage && meins(t)).sort((a, b) => b.datum.localeCompare(a.datum))[0];
  /* Big 4: je eine Übung für Fussgelenk, Knie, Hüfte und Hamstrings, reihum die nächsten nach dem letzten Training. */
  const nr = letztes && teileVon(letztes.id).map(x => x.uebung_id?.match(/^B4-(?:FU|KN|HÜ|HA)([1-4])$/)?.[1]).find(Boolean);
  const big4 = ['FU', 'KN', 'HÜ', 'HA'].map(b => `B4-${b}${nr ? nr % 4 + 1 : 1}`).filter(x => bib.nachId.has(x));
  const team_id = angaben.team_id || letztes?.team_id || null, ablauf = ablaufFuerTeam(team_id), vor = ABLAEUFE[ablauf].vor || 0, basis = { beginn: letztes ? spaeter(letztes.beginn, vorVon(letztes.id)) : null, minuten: 90, ...angaben };
  const teile = ablaufTeile(id, ablauf).flatMap(s => [...s, ...(['p1', 'ei'].includes(s[0].block) ? big4.map(uebung_id => leererTeil(id, 0, s[0].block, { uebung_id, minuten: 0 })) : [])]);
  return { training: { id, person: bib.ich.id, team_id, vorlage: false, fuer_alle: false, code: null, titel: '', datum, anzahl: null, fokus: [], ziele: '', rueckblick: '', ...basis, beginn: spaeter(basis.beginn, -vor), minuten: basis.minuten + vor }, teile };
}
function kopie(t, aenderung) {
  const id = neueId(), letztes = bib.roh.trainings.filter(x => !x.vorlage && meins(x)).sort((a, b) => b.datum.localeCompare(a.datum))[0];
  const { erstellt, geaendert, aus_claude, vorher_id, ...rest } = t;
  const frueher = a => ({ ...a, beginn: spaeter(a.beginn, -vorVon(t.id)) });   // ein Ablauf mit freiem Spiel beginnt vor der Trainingszeit
  const training = { ...rest, id, person: bib.ich.id, vorlage: false, fuer_alle: false, code: null, rueckblick: '', datum: tagText(new Date()), ...(t.vorlage ? frueher({ team_id: letztes?.team_id || null, beginn: letztes ? spaeter(letztes.beginn, vorVon(letztes.id)) : null, ...(aenderung?.datum ? vereinAngaben(aenderung.datum) : {}) }) : {}), ...aenderung };
  /* Eine Übung kann inzwischen gesperrt sein. Dann bleibt nur der Titel. */
  return { training, teile: teileVon(t.id).map(x => ({ id: neueId(), training_id: id, ...Object.fromEntries(TEILFELDER.map(f => [f, x[f]])), uebung_id: uebungVon(x) ? x.uebung_id : null })) };
}
async function anlegen(knopf, status, bauen, ziel = 'planen') {
  knopf.disabled = true; status.className = ''; status.textContent = 'Wird angelegt …';
  const { training, teile } = bauen();
  teile.forEach((x, i) => { x.pos = i + 1; });
  let { error } = await db.from('trainings').insert(training);
  if (!error && teile.length) { ({ error } = await db.from('training_teile').insert(teile)); if (error) await db.from('trainings').delete().eq('id', training.id); }
  if (error) { knopf.disabled = false; status.className = 'meldung'; status.textContent = fehlertext(error); return; }
  bib.roh.trainings.push(training); bib.roh.teile.push(...teile); merken(); await uebungenAngleichen(training.id);
  location.hash = `${ziel}/${training.id}`;
}

/* Inhalt eines Teils, gleich in der Ansicht und auf dem Platz. Auf dem Platz zuerst nur das Wichtigste, der Rest zum Aufklappen. */
function teilInhalt(x, kurz) {
  const u = uebungImTeil(x), titel = teilTitel(x);
  const bilder = (u?.skizzen || []).map((p, i) => skizze(p, bildName(u.skizzen, i, titel)));
  const coaching = teilText(x, 'coaching').split('\n').filter(z => z.trim());
  const vorne = [!kurz && mitSkills(x) ? el('p', {}, 'Auf dem Platz schlägt die App jede Minute einen anderen Skill vor.') : null, bilder.length ? el('div', { class: 'skizzen' }, ...bilder) : null, videoFeld(u), x.notiz ? el('section', {}, el('h2', {}, 'Notiz'), el('p', { class: 'absatz' }, x.notiz)) : null, kurz ? null : absatz('Material', x.material), absatz('Coaching', coaching.slice(0, kurz ? 3 : undefined).join('\n'))];
  const rest = [kurz ? absatz('Mehr Coaching', coaching.slice(3).join('\n')) : null, teilText(x, 'beschreibung') ? el('section', {}, el('h2', {}, 'Ablauf'), el('p', { class: 'absatz' }, teilText(x, 'beschreibung'))) : null,
    absatz('Feldgrösse', varianteVon(uebungVon(x), x.titel)?.feld), absatz('Organisation', teilText(x, 'organisation')), absatz('Variationen', teilText(x, 'variationen')), kurz ? absatz('Material', x.material) : null,
    x.uebung_id && !u ? el('p', { class: 'leise' }, 'Diese Übung ist nicht mehr freigegeben.') : null].filter(Boolean);
  const feld = el('div', {}, ...vorne, ...(kurz && rest.length ? [el('details', { class: 'kasten', open: !x.notiz && !coaching.length }, el('summary', {}, 'Ablauf und mehr'), ...rest)] : rest));
  return { feld, bilder, leer: !feld.childElementCount };
}
const materialListe = teile => [...new Map(teile.flatMap(x => x.material.split(/[\n,;]/)).map(m => m.trim()).filter(Boolean).map(m => [m.toLowerCase(), m])).values()];

function trainingZeigen(id) {
  const t = trainingVon(id);
  if (!t) return zeige(kopf('Training', '#', 'Trainings'), el('p', {}, 'Dieses Training gibt es nicht mehr.'));
  const teile = teileSichtbar(id), z = zeiten(teile), b = beginnMinuten(t), m = summe(id), material = materialListe(teile);
  const status = el('p', { role: 'status' }), aendern = darfAendern();
  zeige(kopf(t.vorlage ? t.titel || 'Vorlage' : datumLang(t.datum), t.vorlage ? '#vorlagen' : '#', t.vorlage ? 'Vorlagen' : 'Trainings'),
    el('p', {}, [t.vorlage ? t.code : teamName(t), t.vorlage ? '' : t.titel, b === null ? '' : `${uhr(b)} bis ${uhr(b + m)}`, `${m} Min.`, t.anzahl ? `${t.anzahl} Personen` : '', t.fokus.map(f => FOKUS[f]).join(', ')].filter(Boolean).join(' · ')),
    el('div', { class: 'paar' },
      t.vorlage ? aendern ? el('button', { type: 'button', onclick: e => anlegen(e.target, status, () => kopie(t, { datum: tag || heuteTag() })) }, `Training für ${tag ? datumKurz(tag) : 'heute'} daraus machen`) : null
        : el('a', { class: 'knopf voll', href: `#platz/${id}` }, 'Auf den Platz'),
      aendern && meins(t) ? el('a', { class: 'knopf', href: `#planen/${id}` }, 'Ändern') : null, t.vorlage ? null : el('a', { class: 'knopf', href: `#umbau/${id}` }, 'Umbau')), status, anmeldungListe(anmeldungZu(t)), claudeHinweis(t, () => trainingZeigen(id)),
    absatz('Lernziele', t.ziele), material.length ? absatz('Material', material.join('\n')) : null,
    ablaufBalken(id), gruppenPlan(id) ? el('details', { class: 'kasten', open: true }, el('summary', {}, 'Gruppen und Trainer'), gruppenBild(id)) : null, el('div', { class: 'teile' }, ...teile.map((x, i) => {
      const { feld, bilder, leer } = teilInhalt(x);
      return el('details', { ontoggle: e => { if (e.target.open) skizzenZeigen(bilder.filter(k => !k.src)); } },
        el('summary', {}, el('span', {}, el('span', { class: 'leise' }, [blockName(x), zeitText(t, z[i])].filter(Boolean).join(' · ')), el('strong', {}, teilTitel(x) || 'Noch offen'))),
        leer ? el('p', { class: 'leise' }, 'Noch kein Inhalt.') : feld);
    })),
    !t.vorlage && aendern && t.datum <= tagText(new Date()) ? rueckblickFeld(t) : null,
    aendern ? el('section', { class: 'kasten' }, el('h2', {}, 'Mehr'),
      t.vorlage ? null : el('button', { type: 'button', class: 'zweit', onclick: e => anlegen(e.target, status, () => kopie(t)) }, 'Kopie für heute anlegen'),
      el('button', { type: 'button', class: 'zweit', onclick: e => drucken(e.target) }, 'Drucken'),
      t.vorlage ? null : el('button', { type: 'button', class: 'zweit', onclick: e => anlegen(e.target, status, () => kopie(t, { vorlage: true, datum: null, beginn: null, team_id: null, titel: t.titel || `Training vom ${datumLang(t.datum)}` }), 'training') }, 'Als Vorlage speichern'),
      meins(t) ? loeschKnopf(t.vorlage ? 'Vorlage löschen' : 'Training löschen', async () => {
        const { data, error } = await db.from('trainings').delete().eq('id', id).select('id');
        if (error || !data.length) { status.className = 'meldung'; status.textContent = fehlertext(error || {}); status.scrollIntoView({ block: 'center' }); return; }
        bib.roh.trainings = bib.roh.trainings.filter(x => x.id !== id); bib.roh.teile = bib.roh.teile.filter(x => x.training_id !== id); merken();
        location.hash = t.vorlage ? 'vorlagen' : '';
      }) : null) : null);
}
function rueckblickFeld(t) {
  const status = speicherStatus();
  const feld = el('textarea', { id: 'rueckblick', rows: 4, maxlength: 8000, oninput: () => aendere('trainings', t, { rueckblick: feld.value }) });
  feld.value = t.rueckblick;
  return el('section', { class: 'kasten' }, el('label', { for: 'rueckblick' }, 'Rückblick, nur für dich'), feld, status);
}
/* Druckt den ganzen Ablauf: alle Teile offen, alle Skizzen geladen. */
async function drucken(knopf) {
  knopf.disabled = true; const zu = [...document.querySelectorAll('.teile details:not([open])')]; zu.forEach(d => { d.open = true; });
  const bilder = [...document.querySelectorAll('.teile img')]; bilder.forEach(b => { b.loading = 'eager'; });
  await skizzenZeigen(bilder.filter(b => !b.src)); await Promise.race([Promise.allSettled(bilder.map(b => b.decode())), new Promise(r => setTimeout(r, 8000))]);
  knopf.disabled = false; print(); zu.forEach(d => { d.open = false; });
}
/* Löschen braucht zwei Klicks. */
function loeschKnopf(text, tun, frage = 'Wirklich löschen?') {
  let sicher = false, zurueck;
  const k = el('button', { type: 'button', class: 'zweit rot', onclick: async () => {
    if (!sicher) { sicher = true; k.textContent = frage; zurueck = setTimeout(() => { sicher = false; k.textContent = text; }, 4000); return; }
    clearTimeout(zurueck); k.disabled = true; await tun(); k.disabled = false; sicher = false; k.textContent = text;
  } }, text);
  return k;
}
