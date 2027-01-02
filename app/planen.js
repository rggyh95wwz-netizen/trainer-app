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

/* Welcher Teil offen ist, was zuletzt geändert wurde und wie man es zurücknimmt. Gilt für ein Training, solange die App läuft. */
let bau = { id: null };
const bauFuer = id => bau.id === id ? bau : bau = { id, an: null, anpassen: null, neu: new Set(), alt: [], text: '' };
const STANDFELDER = ['pos', 'minuten', 'uebung_id', 'titel', 'organisation', 'beschreibung', 'coaching', 'variationen'];
function standMerken(id) {
  const b = bauFuer(id); b.alt.push({ minuten: trainingVon(id).minuten, anzahl: trainingVon(id).anzahl, teile: teileVon(id).map(x => ({ ...x })) }); if (b.alt.length > 20) b.alt.shift();
}
function standZurueck(id) {
  const b = bauFuer(id), s = b.alt.pop(), t = trainingVon(id); if (!s) return;
  for (const f of ['minuten', 'anzahl']) if (t[f] !== s[f]) aendere('trainings', t, { [f]: s[f] });
  for (const vorher of s.teile) {
    const x = teileVon(id).find(y => y.id === vorher.id); if (!x) continue;
    const felder = Object.fromEntries(STANDFELDER.filter(f => x[f] !== vorher[f]).map(f => [f, vorher[f]])); if (Object.keys(felder).length) aendere('training_teile', x, felder);
  }
  b.neu = new Set(); b.text = 'Zurückgenommen.';
}
/* Setzt neue Minuten, markiert die geänderten Teile und sagt in einem Satz, was anders ist. */
function minutenSetzen(id, plan) {
  const b = bauFuer(id), l = teileVon(id).filter(x => plan.has(x.id) && plan.get(x.id) !== x.minuten);
  b.text = `Geändert: ${l.map(x => `${teilTitel(x) || blockName(x)}: ${plan.get(x.id)} statt ${x.minuten}`).join(', ')} Minuten.`;
  b.neu = new Set(l.map(x => x.id)); l.forEach(x => aendere('training_teile', x, { minuten: plan.get(x.id) }));
}
/* Verteilt eine Änderung in Schritten von höchstens 5 Minuten. Kürzt immer den längsten Teil, keinen unter 5. */
function verteilt(id, um, ohne) {
  const plan = new Map(teileVon(id).filter(x => x.minuten).map(x => [x.id, x.minuten]));
  while (um < 0) {
    const [k, m] = [...plan].filter(([k]) => k !== ohne).sort((a, b) => b[1] - a[1])[0] || []; if (!(m > 5)) return null;
    const s = Math.min(5, -um, m - 5); plan.set(k, m - s); um += s;
  }
  if (um > 0) { const ziel = spielTeil(id) || teileVon(id).filter(x => x.minuten && bereichKlasse(x) === 'haupt').at(-1); if (!ziel) return null; plan.set(ziel.id, plan.get(ziel.id) + um); }
  return plan;
}
const spielTeil = id => teileVon(id).filter(x => ['sp', 'sb'].includes(x.block) && x.minuten).at(-1);
/* Vorschläge zum Antippen. Reine Rechenregeln, ohne KI. */
function vorschlaege(id) {
  const t = trainingVon(id), m = summe(id), liste = [], sp = spielTeil(id);
  const dazu = (name, plan, ziel) => { if (plan) liste.push([name, () => { standMerken(id); minutenSetzen(id, plan); if (ziel) aendere('trainings', t, { minuten: ziel }); }]); };
  if (m !== t.minuten && m) dazu(`Auf ${t.minuten} Min. bringen`, verteilt(id, t.minuten - m));
  if (sp) { const p = verteilt(id, -10, sp.id); if (p) p.set(sp.id, sp.minuten + 10); dazu('Mehr Spiel', p); }
  if (m > 45) dazu('15 Min. kürzer', verteilt(id, -15), Math.max(5, m - 15));
  return liste;
}

function setzeUebung(x, uebungId, titel = passendeVariante(bib.nachId.get(uebungId), trainingVon(x.training_id).anzahl)?.titel || '') {
  standMerken(x.training_id);
  aendere('training_teile', x, { uebung_id: uebungId, titel, organisation: null, beschreibung: null, coaching: null, variationen: null });
}
/* Übung für einen Teil auswählen: Liste, dann Ansicht mit «Diese Übung nehmen». */
function planenOderWaehlen(id, teilId, uebungId) {
  const x = teilId && bib.roh.teile.find(y => y.id === teilId && y.training_id === id);
  if (!x || !darfAendern() || !meins(trainingVon(id))) return planen(id);
  bauFuer(id).an = teilId;
  const liste = `#planen/${id}/${teilId}`;
  if (!uebungId) return breit.matches ? planen(id) : listeZeigen({ zurueck: `#planen/${id}`, wohin: `${liste}/` });
  if (uebungId === x.uebung_id) return uebungZeigen(uebungId, { zurueck: `#planen/${id}`, name: 'Training', titel: x.titel });
  uebungZeigen(uebungId, { zurueck: liste, personen: trainingVon(id).anzahl, nehmen: titel => { setzeUebung(x, uebungId, titel); filter = { ...LEER }; location.hash = `planen/${id}`; } });
}

const zahl = (feld, von, bis) => { const n = parseInt(feld.value, 10); return Number.isNaN(n) ? null : Math.min(bis, Math.max(von, n)); };
const beschriftet = (id, text, feld) => { feld.id = id; return el('div', {}, el('label', { for: id }, text), feld); };

/* Was, wann, mit wem. Zugeklappt, sobald das Training ein Thema hat. */
function angaben(t, danach) {
  const eingabe = (name, art, mehr = {}) => { const f = el('input', { type: art, ...mehr }); f.value = (art === 'time' ? t[name]?.slice(0, 5) : t[name]) ?? ''; return f; };
  const setze = felder => { aendere('trainings', t, felder); danach(); };
  const datum = eingabe('datum', 'date', { onchange: () => { if (datum.value) { setze({ datum: datum.value }); zuTag(datum.value); } else datum.value = t.datum; } });
  const beginn = eingabe('beginn', 'time', { onchange: () => setze({ beginn: beginn.value || null }) });
  const titel = eingabe('titel', 'text', { maxlength: 200, oninput: () => setze({ titel: titel.value }) });
  const anzahl = eingabe('anzahl', 'number', { min: 0, max: 100, inputmode: 'numeric', oninput: () => setze({ anzahl: zahl(anzahl, 0, 100) }) });
  const ziel = eingabe('minuten', 'number', { min: 5, max: 300, inputmode: 'numeric', oninput: () => { const n = zahl(ziel, 5, 300); if (n) setze({ minuten: n }); } });
  const ziele = el('textarea', { rows: 3, maxlength: 4000, oninput: () => setze({ ziele: ziele.value }) }); ziele.value = t.ziele;
  const fokus = el('div', { class: 'viere', role: 'group', 'aria-label': 'Fokus' }, ...Object.entries(FOKUS).map(([k, n]) => el('button', { type: 'button', class: 'wahl', 'aria-pressed': String(t.fokus.includes(k)), onclick: e => {
    setze({ fokus: t.fokus.includes(k) ? t.fokus.filter(f => f !== k) : [...t.fokus, k] }); e.target.setAttribute('aria-pressed', String(t.fokus.includes(k)));
  } }, n)));
  return el('details', { class: 'kasten angaben', open: !t.titel }, el('summary', {}, 'Thema, Datum und Ziele'), el('div', { class: 'felder' }, beschriftet('p-titel', t.vorlage ? 'Titel' : 'Thema', titel),
    t.vorlage ? null : el('div', { class: 'paar' }, beschriftet('p-datum', 'Datum', datum), beschriftet('p-beginn', 'Beginn', beginn)),
    t.vorlage ? null : teamWahl(t, danach),
    el('div', { class: 'paar' }, beschriftet('p-minuten', 'Dauer in Minuten', ziel), beschriftet('p-anzahl', 'Anzahl Personen', anzahl)), anmeldungPlan(t, anzahl, n => setze({ anzahl: n })),
    el('div', {}, el('span', { class: 'beschriftung' }, 'Fokus'), fokus), beschriftet('p-ziele', 'Lernziele', ziele)));
}

const angeglichen = new Set();
function planen(id) {
  const t = trainingVon(id);
  if (!t || !meins(t)) return zeige(kopf('Training', '#', 'Trainings'), el('p', {}, 'Dieses Training gibt es nicht mehr.'));
  if (!darfAendern()) return zeige(kopf('Training', `#training/${id}`, 'Training'), el('p', {}, 'Ohne Netz kannst du das Training nur ansehen.'));
  /* Einmal angleichen, dann neu zeichnen. Geht es nicht, bleibt das Training, wie es ist. */
  if (altesFreiesSpiel(id) && !angeglichen.has(id)) { angeglichen.add(id); uebungenAngleichen(id).then(f => { if (!f && location.hash === `#planen/${id}`) planen(id); }); }
  const b = bauFuer(id), gross = breit.matches && bib.uebungen.length > 0;
  if (gross && !teileVon(id).some(x => x.id === b.an)) b.an = (teileVon(id).find(x => !teilTitel(x)) || teileVon(id)[0])?.id || null;
  const oben = kopf('', t.vorlage ? `#training/${id}` : '#', t.vorlage ? 'Vorlage' : 'Trainings'), titel = oben.querySelector('h1');
  const total = el('p', { class: 'total', role: 'status' }), teile = el('div', { class: 'zeitachse' }), kurz = el('div', { class: 'vorschlaege' }), sagt = el('p', { class: 'sagt', role: 'status' });
  const status = el('p', { role: 'status', class: 'meldung' }), wohin = el('p', { class: 'mittel', role: 'status' });
  const naechsterOffen = () => teileVon(id).find(x => !teilTitel(x) && x.minuten);

  const ordnen = liste => { liste.forEach((x, i) => { if (x.pos !== i + 1) aendere('training_teile', x, { pos: i + 1 }); }); };
  const knopfIn = (x, k) => teile.querySelector(`[data-teil="${x.id}"] [data-k="${k}"]`);
  const schieben = (x, um) => {
    const sicht = teileSichtbar(id), y = sicht[sicht.indexOf(x) + um], l = teileVon(id), i = l.indexOf(x), j = l.indexOf(y); if (!y) return;
    standMerken(id); [l[i], l[j]] = [l[j], l[i]]; ordnen(l); b.neu = new Set(); b.text = ''; malen(); knopfIn(x, um < 0 ? 'hoch' : 'runter').focus({ preventScroll: true });
  };
  const waehle = x => { b.an = x.id; const teil = BLOECKE[x.block]?.teil, fokus = BLOECKE[x.block]?.fokus; filter = { ...LEER, teil: teil && bib.uebungen.some(q => q.teil === teil) ? teil : '' }; if (filter.teil && fokus && bib.uebungen.some(q => q.teil === teil && q.fokus === fokus)) filter.fokus = fokus; gezeigt = SEITE; };

  /* Nur Zahlen und Texte, damit man beim Tippen nichts verliert. */
  function auffrischenTexte() {
    const l = teileVon(id), z = zeiten(l), m = summe(id), beginn = beginnMinuten(t);
    titel.textContent = t.titel || (t.vorlage ? 'Vorlage bearbeiten' : 'Neues Training');
    l.forEach((x, i) => {
      const zeile = teile.querySelector(`[data-teil="${x.id}"]`); if (!zeile) return;
      zeile.querySelector('.von').textContent = !x.minuten ? 'dazu' : beginn === null ? `${z[i].von}′` : uhr(beginn + z[i].von);
      zeile.querySelector('.dauer').textContent = x.minuten ? `${x.minuten}′` : ''; zeile.querySelector('.teilkopf').style.minHeight = `${Math.max(x.block === 'we' ? 44 : 52, Math.min(x.minuten, 45) * 3.6)}px`;
      const name = zeile.querySelector('.name'); name.textContent = teilTitel(x) || 'Übung wählen'; name.classList.toggle('offen', !teilTitel(x));
    });
    total.textContent = [`${m} von ${t.minuten} Minuten${m > t.minuten ? `, ${m - t.minuten} zu viel` : ''}`, t.vorlage ? '' : datumKurz(t.datum), teamName(t), t.anzahl ? `${t.anzahl} Personen` : ''].filter(Boolean).join(' · ');
    total.classList.toggle('meldung', m > t.minuten);
    sagt.textContent = b.text; sagt.hidden = !b.text;
    kurz.replaceChildren(...(b.alt.length ? [el('button', { type: 'button', class: 'chip', onclick: () => { standZurueck(id); angabenStimmen(); malen(); (kurz.firstChild || teile.querySelector('button'))?.focus({ preventScroll: true }); } }, icon('zurueck'), 'Rückgängig')] : []),
      ...vorschlaege(id).map(([name, tun]) => el('button', { type: 'button', class: 'chip', onclick: () => { tun(); angabenStimmen(); malen(); kurz.firstChild.focus({ preventScroll: true }); } }, name)));
    const an = l.find(x => x.id === b.an); if (gross) wohin.replaceChildren(...(an ? ['Klick auf eine Übung setzt sie bei ', el('strong', {}, blockName(an)), ' ein.'] : ['Wähle rechts zuerst einen Teil.']));
  }
  function werkzeug(x) {
    const u = uebungVon(x), n = x.id;
    const k = (name, text, tun) => el('button', { type: 'button', class: 'viereck', 'data-k': name, 'aria-label': text, onclick: tun }, icon(name));
    const min = d => () => { if (!(x.minuten + d >= 0 && x.minuten + d <= 300)) return; aendere('training_teile', x, { minuten: x.minuten + d }); minuten.value = x.minuten; b.neu = new Set(); b.text = ''; auffrischenTexte(); };
    const minuten = el('input', { type: 'number', min: 0, max: 300, inputmode: 'numeric', oninput: () => { aendere('training_teile', x, { minuten: zahl(minuten, 0, 300) ?? 0 }); auffrischenTexte(); } }); minuten.value = x.minuten;
    const name = el('input', { type: 'text', maxlength: 200, placeholder: u?.titel || 'Eigener Titel', oninput: () => { aendere('training_teile', x, { titel: name.value }); auffrischenTexte(); } }); name.value = x.titel;
    /* Eigene Texte gelten nur für dieses Training. Gleicher Text wie in der Übung heisst: nichts Eigenes. */
    const text = (feld, eigen) => { const f = el('textarea', { rows: 3, maxlength: feld === 'material' ? 2000 : 8000, oninput: () => aendere('training_teile', x, { [feld]: eigen || f.value !== (u?.[feld] ?? '') ? f.value : null }) }); f.value = eigen ? x[feld] : teilText(x, feld); return f; };
    return el('div', { class: 'werkzeug' },
      el('div', { class: 'reihe' }, k('minus', 'Eine Minute weniger', min(-1)), k('plus', 'Eine Minute mehr', min(1)), k('hoch', 'Nach oben', () => schieben(x, -1)), k('runter', 'Nach unten', () => schieben(x, 1)),
        gross ? null : el('button', { type: 'button', class: 'tauschen', onclick: () => { waehle(x); plaetze.delete(`#planen/${id}/${n}`); location.hash = `planen/${id}/${n}`; } }, u ? 'Tauschen' : 'Übung wählen')),
      x.uebung_id && !u ? el('p', { class: 'leise' }, 'Diese Übung ist nicht mehr freigegeben.') : null,
      variantenFeld(u, varianteVon(u, x.titel), v => { standMerken(id); aendere('training_teile', x, { titel: v.titel }); malen(); }),
      el('details', { open: b.anpassen === n, ontoggle: e => { if (e.target.open) b.anpassen = n; else if (b.anpassen === n) b.anpassen = null; } }, el('summary', {}, 'Anpassen'),
        u ? el('p', { class: 'zeile' }, el('a', { class: 'verweis', href: `#planen/${id}/${n}/${encodeURIComponent(u.id)}` }, 'Übung ansehen'), el('a', { class: 'verweis', href: `#tafel/${id}/${n}` }, 'Aufstellen')) : null,
        beschriftet(`min-${n}`, 'Minuten', minuten), el('p', { class: 'leise' }, 'Mit 0 Minuten gehört der Teil zum Teil davor, zum Beispiel ein zweites Feld.'),
        beschriftet(`t-${n}`, 'Titel', name), beschriftet(`mat-${n}`, 'Material', text('material', true)), beschriftet(`not-${n}`, 'Notiz', text('notiz', true)),
        ...[['coaching', 'Coaching'], ['beschreibung', 'Ablauf'], ['organisation', 'Organisation'], ['variationen', 'Variationen']].map(([f, l]) => beschriftet(`${f}-${n}`, l, text(f))),
        u ? el('button', { type: 'button', class: 'zweit', onclick: () => { standMerken(id); aendere('training_teile', x, { uebung_id: null }); malen(); } }, 'Übung entfernen') : null,
        loeschKnopf('Teil löschen', async () => {
          offen.delete(`training_teile/${n}`);
          const { error } = await db.from('training_teile').delete().eq('id', n);
          if (error) { status.textContent = fehlertext(error); return; }
          bib.roh.teile = bib.roh.teile.filter(y => y !== x); b.an = null; b.alt = []; b.text = ''; ordnen(teileVon(id)); merken(); malen();
        })));
  }
  function teilZeile(x) {
    const an = b.an === x.id;
    return el('div', { class: 'zeitzeile', 'data-teil': x.id }, el('span', { class: 'von' }),
      el('div', { class: `teil ${bereichKlasse(x)}${an ? ' an' : ''}${b.neu.has(x.id) ? ' neu' : ''}` },
        el('button', { type: 'button', class: 'teilkopf', 'data-k': 'kopf', 'aria-expanded': String(an), onclick: () => {
          if (an) b.an = null; else if (gross) { waehle(x); feld.setze({}); } else b.an = x.id;
          malen(); knopfIn(x, 'kopf').focus({ preventScroll: true });
        } }, el('span', {}, el('span', { class: 'leise' }, blockName(x)), el('strong', { class: 'name' })), el('strong', { class: 'dauer' })),
        an ? werkzeug(x) : null));
  }
  function malen() { teile.replaceChildren(...teileSichtbar(id).map(teilZeile)); auffrischenTexte(); }

  const angabenFeld = angaben(t, auffrischenTexte), angabenStimmen = () => { for (const f of ['minuten', 'anzahl']) { const e = angabenFeld.querySelector(`#p-${f}`); if (e) e.value = t[f] ?? ''; } };
  const neuerTeil = el('div', { class: 'vorschlaege neuerteil', hidden: true, role: 'group', 'aria-label': 'Neuer Teil' }, ...Object.entries(BLOECKE).map(([k, w]) => el('button', { type: 'button', class: 'chip', onclick: async e => {
    e.target.disabled = true; const x = leererTeil(id, teileVon(id).length + 1, k), { error } = await db.from('training_teile').insert(x);
    e.target.disabled = false; if (error) { status.textContent = fehlertext(error); return; }
    status.textContent = ''; bib.roh.teile.push(x); merken(); neuerTeil.hidden = true; plus.setAttribute('aria-expanded', 'false'); b.alt = []; if (gross) { waehle(x); feld.setze({}); } else b.an = x.id; malen(); knopfIn(x, 'kopf').focus(); knopfIn(x, 'kopf').scrollIntoView({ block: 'center' });
  } }, icon('plus'), w.name)));
  const plus = el('button', { type: 'button', class: 'plus', 'aria-label': 'Teil hinzufügen', 'aria-expanded': 'false', onclick: () => { neuerTeil.hidden = !neuerTeil.hidden; plus.setAttribute('aria-expanded', String(!neuerTeil.hidden)); if (!neuerTeil.hidden) neuerTeil.scrollIntoView({ block: 'nearest' }); } }, icon('plus'));
  const plan = [oben, total, speicherStatus(), claudeHinweis(t, () => planen(id)), kurz, kurzhilfeFeld(id, () => { angabenStimmen(); malen(); }), sagt, angabenFeld, ablaufFeld(id, fokus => { planen(id); $(fokus)?.focus({ preventScroll: true }); }), teile, status,
    el('div', { class: 'fuss' }, neuerTeil, el('div', { class: 'reihe' }, plus, t.vorlage || gross ? el('a', { class: 'knopf voll riesig', href: t.vorlage ? `#training/${id}` : '#' }, 'Fertig') : el('a', { class: 'knopf voll riesig', href: `#platz/${id}` }, 'Auf den Platz')))];

  /* Am Computer: Übungen links, Training rechts. Ein Klick setzt die Übung ein und geht zum nächsten offenen Teil. */
  let feld;
  if (gross) {
    const x0 = teileVon(id).find(x => x.id === b.an); if (x0) waehle(x0);
    feld = uebungsFeld({ nehmen: u => {
      const x = teileVon(id).find(y => y.id === b.an); if (!x) return;
      setzeUebung(x, u.id); b.neu = new Set([x.id]); b.text = ''; const n = naechsterOffen(); if (n) { waehle(n); feld.setze({}); } malen();
    } });
    zeige(el('div', { class: 'zwei' }, el('section', { class: 'links', 'aria-label': 'Übungen' }, el('h2', { class: 'gross' }, 'Übungen'), wohin, feld.node), el('section', { class: 'rechts', 'aria-label': 'Training' }, ...plan)));
  } else zeige(...plan);
  malen();
}

function teamWahl(t, danach) {
  const platz = el('div');
  const status = el('span', { role: 'status', class: 'meldung' });
  const malen = () => {
    const wahl = el('select', { onchange: () => { if (wahl.value === 'neu') neu(); else { aendere('trainings', t, { team_id: wahl.value || null }); danach(); } } },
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
      bib.roh.teams.push(x); aendere('trainings', t, { team_id: x.id }); danach(); malen();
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
