'use strict';
/* Training bearbeiten. Jede Änderung wird kurz nach dem Tippen gespeichert, ohne Knopf. */
const offen = new Map();
let speicherUhr, laeuft = null, speicherText = '';
const speicherStatus = () => el('p', { class: 'leise speicher', role: 'status' }, speicherText);
function meldeSpeichern(text, fehler) {
  speicherText = text;
  for (const s of document.querySelectorAll('.speicher')) { s.textContent = text; s.classList.toggle('meldung', !!fehler); }
}
function aendere(tabelle, zeile, felder) {
  Object.assign(zeile, felder);
  const k = `${tabelle}/${zeile.id}`;
  offen.set(k, { tabelle, id: zeile.id, felder: { ...offen.get(k)?.felder, ...felder } });
  meldeSpeichern('Wird gespeichert …'); clearTimeout(speicherUhr); speicherUhr = setTimeout(speichereAlles, 700);
}
function speichereAlles() {
  clearTimeout(speicherUhr);
  return laeuft ||= (async () => {
    while (offen.size) {
      const [k, e] = offen.entries().next().value;
      offen.delete(k);
      const { data, error } = await db.from(e.tabelle).update(e.felder).eq('id', e.id).select('id');
      if (!error && data.length) continue;
      if (error && /fetch|network|load failed/i.test(error.message || '')) {   // ohne Netz behalten und wieder versuchen
        offen.set(k, { ...e, felder: { ...e.felder, ...offen.get(k)?.felder } });
        meldeSpeichern('Keine Verbindung. Deine Änderungen werden gespeichert, sobald sie zurück ist. Lass die App offen.', true);
        speicherUhr = setTimeout(speichereAlles, 8000); return false;
      }
      meldeSpeichern('Die letzte Änderung wurde nicht gespeichert. Bitte lade die App neu.', true); return false;
    }
    meldeSpeichern('Gespeichert.'); merken(); return true;
  })().finally(() => { laeuft = null; });
}
addEventListener('online', () => { if (offen.size) speichereAlles(); });
addEventListener('pagehide', () => { if (offen.size) speichereAlles(); });
addEventListener('beforeunload', e => { if (offen.size) e.preventDefault(); });

const zahl = (feld, von, bis) => { const n = parseInt(feld.value, 10); return Number.isNaN(n) ? null : Math.min(bis, Math.max(von, n)); };
const beschriftet = (id, text, feld) => { feld.id = id; return el('div', {}, el('label', { for: id }, text), feld); };

function planen(id) {
  const t = trainingVon(id);
  if (!t || !meins(t)) return zeige(kopf('Training', '#', 'Trainings'), el('p', {}, 'Dieses Training gibt es nicht mehr.'));
  if (!darfAendern()) return zeige(kopf('Training', `#training/${id}`, 'Training'), el('p', {}, 'Ohne Netz kannst du das Training nur ansehen.'));
  const eingabe = (name, art, mehr = {}) => { const f = el('input', { type: art, ...mehr }); f.value = (art === 'time' ? t[name]?.slice(0, 5) : t[name]) ?? ''; return f; };
  const datum = eingabe('datum', 'date', { onchange: () => { if (datum.value) aendere('trainings', t, { datum: datum.value }); else datum.value = t.datum; } });
  const beginn = eingabe('beginn', 'time', { onchange: () => { aendere('trainings', t, { beginn: beginn.value || null }); zeitenMalen(); } });
  const titel = eingabe('titel', 'text', { maxlength: 200, oninput: () => aendere('trainings', t, { titel: titel.value }) });
  const anzahl = eingabe('anzahl', 'number', { min: 0, max: 100, inputmode: 'numeric', oninput: () => aendere('trainings', t, { anzahl: zahl(anzahl, 0, 100) }) });
  const ziel = eingabe('minuten', 'number', { min: 5, max: 300, inputmode: 'numeric', oninput: () => { const n = zahl(ziel, 5, 300); if (n) { aendere('trainings', t, { minuten: n }); zeitenMalen(); } } });
  const ziele = el('textarea', { rows: 3, maxlength: 4000, oninput: () => aendere('trainings', t, { ziele: ziele.value }) }); ziele.value = t.ziele;
  const fokus = el('div', { class: 'viere', role: 'group', 'aria-label': 'Fokus' }, ...Object.entries(FOKUS).map(([k, n]) => el('button', { type: 'button', class: 'wahl', 'aria-pressed': String(t.fokus.includes(k)), onclick: e => {
    aendere('trainings', t, { fokus: t.fokus.includes(k) ? t.fokus.filter(f => f !== k) : [...t.fokus, k] }); e.target.setAttribute('aria-pressed', String(t.fokus.includes(k)));
  } }, n)));
  const total = el('p', { class: 'total', role: 'status' }), teile = el('div', { class: 'teile' });
  const status = el('p', { role: 'status', class: 'meldung' });

  const ordnen = liste => { liste.forEach((x, i) => { if (x.pos !== i + 1) aendere('training_teile', x, { pos: i + 1 }); }); };
  const schieben = (x, um) => {
    const l = teileVon(id), i = l.indexOf(x); if (!l[i + um]) return;
    [l[i], l[i + um]] = [l[i + um], l[i]]; ordnen(l); malen();
    teile.querySelector(`[data-teil="${x.id}"] [data-um="${um}"]`).focus();
  };
  function zeitenMalen() {
    const l = teileVon(id), z = zeiten(l), m = summe(id);
    l.forEach((x, i) => { const f = teile.querySelector(`[data-teil="${x.id}"] .zeit`); if (f) f.textContent = [blockName(x), x.minuten ? zeitText(t, z[i]) : 'gehört zum Teil davor'].filter(Boolean).join(' · '); });
    total.textContent = `${m} von ${t.minuten} Minuten verplant${m > t.minuten ? `, ${m - t.minuten} zu viel` : ''}.`;
    total.classList.toggle('meldung', m > t.minuten);
  }
  function teilKarte(x) {
    const u = uebungVon(x), n = x.id;
    const minuten = el('input', { type: 'number', min: 0, max: 300, inputmode: 'numeric', oninput: () => { aendere('training_teile', x, { minuten: zahl(minuten, 0, 300) ?? 0 }); zeitenMalen(); } }); minuten.value = x.minuten;
    const name = el('input', { type: 'text', maxlength: 200, placeholder: u?.titel || 'Eigener Titel', oninput: () => aendere('training_teile', x, { titel: name.value }) }); name.value = x.titel;
    /* Eigene Texte gelten nur für dieses Training. Gleicher Text wie in der Übung heisst: nichts Eigenes. */
    const text = (feld, eigen) => { const f = el('textarea', { rows: 3, maxlength: feld === 'material' ? 2000 : 8000, oninput: () => aendere('training_teile', x, { [feld]: eigen || f.value !== (u?.[feld] ?? '') ? f.value : null }) }); f.value = eigen ? x[feld] : teilText(x, feld); return f; };
    const waehlen = () => { filter = { ...LEER, teil: bib.uebungen.some(q => q.teil === BLOECKE[x.block]?.teil) ? BLOECKE[x.block].teil : '' }; gezeigt = SEITE; plaetze.delete(`#planen/${id}/${n}`); location.hash = `planen/${id}/${n}`; };
    return el('section', { class: 'kasten teil', 'data-teil': n },
      el('div', { class: 'zeile' }, el('span', { class: 'leise zeit' }), el('span', { class: 'pfeile' },
        el('button', { type: 'button', class: 'zweit', 'data-um': -1, 'aria-label': 'Nach oben', onclick: () => schieben(x, -1) }, '↑'), el('button', { type: 'button', class: 'zweit', 'data-um': 1, 'aria-label': 'Nach unten', onclick: () => schieben(x, 1) }, '↓'))),
      u || x.titel ? el('p', {}, el('strong', {}, teilTitel(x)), ' ', u ? el('span', { class: 'leise' }, quellenname(u)) : null) : x.uebung_id ? el('p', { class: 'leise' }, 'Diese Übung ist nicht mehr freigegeben.') : null,
      el('div', { class: 'minuten' }, el('button', { type: 'button', class: u ? 'zweit' : '', onclick: waehlen }, u ? 'Andere Übung' : 'Übung wählen'), beschriftet(`min-${n}`, 'Minuten', minuten)),
      el('details', {}, el('summary', {}, 'Anpassen'),
        beschriftet(`t-${n}`, 'Titel', name), beschriftet(`mat-${n}`, 'Material', text('material', true)), beschriftet(`not-${n}`, 'Notiz', text('notiz', true)),
        ...[['coaching', 'Coaching'], ['beschreibung', 'Ablauf'], ['organisation', 'Organisation'], ['variationen', 'Variationen']].map(([f, l]) => beschriftet(`${f}-${n}`, l, text(f))),
        u ? el('button', { type: 'button', class: 'zweit', onclick: () => { aendere('training_teile', x, { uebung_id: null }); malen(); } }, 'Übung entfernen') : null,
        loeschKnopf('Teil löschen', async () => {
          offen.delete(`training_teile/${n}`);
          const { error } = await db.from('training_teile').delete().eq('id', n);
          if (error) { status.textContent = fehlertext(error); return; }
          bib.roh.teile = bib.roh.teile.filter(y => y !== x); ordnen(teileVon(id)); merken(); malen();
        })));
  }
  function malen() { teile.replaceChildren(...teileVon(id).map(teilKarte)); zeitenMalen(); }

  const neuerBlock = el('select', {}, ...Object.entries(BLOECKE).map(([k, b]) => el('option', { value: k, selected: k === 'h1' }, `${b.bereich}: ${b.name}`)));
  const hinzu = el('button', { type: 'button', class: 'zweit', onclick: async () => {
    hinzu.disabled = true; status.textContent = '';
    const l = teileVon(id), rang = Object.keys(BLOECKE), ort = l.findLastIndex(x => rang.indexOf(x.block) <= rang.indexOf(neuerBlock.value)) + 1;
    const x = leererTeil(id, ort + 1, neuerBlock.value);
    const { error } = await db.from('training_teile').insert(x);
    hinzu.disabled = false;
    if (error) { status.textContent = fehlertext(error); return; }
    bib.roh.teile.push(x); l.splice(ort, 0, x); ordnen(l); merken(); malen();
    teile.querySelector(`[data-teil="${x.id}"]`).scrollIntoView({ block: 'center' });
  } }, 'Hinzufügen');

  zeige(kopf(t.vorlage ? 'Vorlage bearbeiten' : 'Training planen', `#training/${id}`, 'Ansicht'), speicherStatus(),
    el('section', { class: 'felder' }, beschriftet('p-titel', t.vorlage ? 'Titel' : 'Thema', titel),
      t.vorlage ? null : el('div', { class: 'paar' }, beschriftet('p-datum', 'Datum', datum), beschriftet('p-beginn', 'Beginn', beginn)),
      t.vorlage ? null : teamWahl(t),
      el('div', { class: 'paar' }, beschriftet('p-minuten', 'Dauer in Minuten', ziel), beschriftet('p-anzahl', 'Anzahl Personen', anzahl)),
      el('div', {}, el('span', { class: 'beschriftung' }, 'Fokus'), fokus), beschriftet('p-ziele', 'Lernziele', ziele)),
    total, teile, el('div', { class: 'minuten' }, beschriftet('p-block', 'Neuer Teil', neuerBlock), hinzu), status,
    el('a', { class: 'knopf voll', href: `#training/${id}` }, 'Fertig'));
  malen();
}

function teamWahl(t) {
  const platz = el('div');
  const status = el('span', { role: 'status', class: 'meldung' });
  const malen = () => {
    const wahl = el('select', { onchange: () => { if (wahl.value === 'neu') neu(); else aendere('trainings', t, { team_id: wahl.value || null }); } },
      el('option', { value: '' }, 'Kein Team'), ...bib.roh.teams.map(x => el('option', { value: x.id, selected: x.id === t.team_id }, x.name)), el('option', { value: 'neu' }, 'Neues Team …'));
    platz.replaceChildren(beschriftet('p-team', 'Team', wahl));
  };
  const neu = () => {
    const name = el('input', { type: 'text', maxlength: 60, autocomplete: 'off' });
    const ok = el('button', { type: 'button', onclick: async () => {
      if (!name.value.trim()) return name.focus();
      ok.disabled = true; const x = { id: neueId(), person: bib.ich.id, name: name.value.trim() };
      const { error } = await db.from('teams').insert(x);
      if (error) { ok.disabled = false; status.textContent = fehlertext(error); return; }
      bib.roh.teams.push(x); aendere('trainings', t, { team_id: x.id }); malen();
    } }, 'Team anlegen');
    name.addEventListener('keydown', e => { if (e.key === 'Enter') ok.click(); });
    platz.replaceChildren(beschriftet('p-team', 'Name des Teams', name), el('div', { class: 'paar' }, ok, el('button', { type: 'button', class: 'zweit', onclick: malen }, 'Abbrechen')), status); name.focus();
  };
  malen(); return platz;
}
function teamsFeld() {
  if (!bib.roh.teams.length || !darfAendern()) return null;
  return el('section', { class: 'kasten' }, el('h2', {}, 'Teams'), ...bib.roh.teams.map(x => {
    const f = el('input', { type: 'text', maxlength: 60, 'aria-label': 'Name des Teams', oninput: () => { if (f.value.trim()) aendere('teams', x, { name: f.value.trim() }); } }); f.value = x.name;
    const zeile = el('div', { class: 'minuten' }, f, loeschKnopf('Löschen', async () => {
      const { error } = await db.from('teams').delete().eq('id', x.id);
      if (error) return meldeSpeichern(fehlertext(error), true);
      bib.roh.teams = bib.roh.teams.filter(y => y !== x); bib.roh.trainings.forEach(t => { if (t.team_id === x.id) t.team_id = null; }); merken(); zeile.remove();
    }));
    return zeile;
  }), speicherStatus());
}

/* Übung für einen Teil auswählen: Liste, dann Ansicht mit «Diese Übung nehmen». */
function uebungNehmen(trainingId, teilId, uebungId) {
  const x = bib.roh.teile.find(y => y.id === teilId);
  aendere('training_teile', x, { uebung_id: uebungId, titel: '', organisation: null, beschreibung: null, coaching: null, variationen: null });
  filter = { ...LEER }; location.hash = `planen/${trainingId}`;
}
