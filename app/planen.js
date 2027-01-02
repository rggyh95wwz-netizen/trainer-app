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

const uebungEinsetzen = (x, uebungId, titel = passendeVariante(bib.nachId.get(uebungId), trainingVon(x.training_id).anzahl)?.titel || '') => aendere('training_teile', x, { uebung_id: uebungId, titel, organisation: null, beschreibung: null, coaching: null, variationen: null });
function setzeUebung(x, uebungId, titel) { standMerken(x.training_id); uebungEinsetzen(x, uebungId, titel); }
/* Übung für einen Teil auswählen: Liste, dann Ansicht mit «Diese Übung nehmen». */
function planenOderWaehlen(id, teilId, uebungId) {
  const x = teilId && bib.roh.teile.find(y => y.id === teilId && y.training_id === id);
  if (!x || !darfAendern() || !meins(trainingVon(id))) return planen(id);
  if (!uebungId || uebungId === x.uebung_id) bauFuer(id).an = teilId;
  const liste = `#planen/${id}/${teilId}`; if (passtTeil !== x) passendWaehlen(x);
  if (!uebungId) return breit.matches ? planen(id) : listeZeigen({ zurueck: `#planen/${id}`, wohin: `${liste}/` });
  if (uebungId === x.uebung_id) return uebungZeigen(uebungId, { zurueck: `#planen/${id}`, name: 'Training', titel: x.titel });
  const b = bauFuer(id), vomBlatt = b.blatt === teilId;
  uebungZeigen(uebungId, { zurueck: vomBlatt ? `#planen/${id}` : liste, name: vomBlatt ? 'Training' : undefined, personen: trainingVon(id).anzahl, nehmen: titel => { setzeUebung(x, uebungId, titel); b.blatt = b.an = null; b.neu = new Set([teilId]); b.text = ''; filter = { ...LEER }; location.hash = `planen/${id}`; } });
}

const zahl = (feld, von, bis) => { const n = parseInt(feld.value, 10); return Number.isNaN(n) ? null : Math.min(bis, Math.max(von, n)); };
const beschriftet = (id, text, feld) => { feld.id = id; return el('div', {}, el('label', { for: id }, text), feld); };

/* Zuerst wer da ist, dann Gruppen und Ablauf, dann Thema und Ziele. */
function angaben(t, danach, mitte) {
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
  return el('div', { class: 'felder' },
    t.vorlage ? beschriftet('p-titel', 'Titel', titel) : teamWahl(t, danach),
    t.vorlage ? null : el('div', { class: 'paar' }, beschriftet('p-datum', 'Datum', datum), beschriftet('p-beginn', 'Beginn', beginn)),
    el('div', { class: 'paar' }, beschriftet('p-anzahl', 'Anzahl Personen', anzahl), beschriftet('p-minuten', 'Dauer in Minuten', ziel)), anmeldungPlan(t, anzahl, n => setze({ anzahl: n })), mitte,
    t.vorlage ? null : beschriftet('p-titel', 'Thema', titel), el('div', {}, el('span', { class: 'beschriftung' }, 'Fokus'), fokus), beschriftet('p-ziele', 'Lernziele', ziele));
}

/* «FF11 · 16 Kinder · 2 Trainer · 17:15» */
function werText(t) {
  const a = anmeldungZu(t), n = t.anzahl || kommenSicher(a), kinder = alterVon(t) && alterVon(t) <= 11, stab = gruppenPlan(t.id) ? gruppenPlan(t.id).stab : a?.staff, b = beginnMinuten(t);
  return [t.vorlage ? t.code : teamName(t) || 'Team fehlt', n ? `${n} ${kinder ? 'Kinder' : 'Personen'}` : t.vorlage ? '' : 'Anzahl fehlt', stab ? `${stab} Trainer` : '', b === null ? '' : uhr(b)].filter(Boolean).join(' · ');
}

const angeglichen = new Set();
/* Das Training auf einem Blatt. Am Handy eine Liste, am Computer eine Tabelle mit den letzten Trainings und den passenden Übungen daneben. */
function planen(id) {
  const t = trainingVon(id);
  if (!t || !meins(t)) return zeige(kopf('Training', '#', 'Trainings'), el('p', {}, 'Dieses Training gibt es nicht mehr.'));
  if (!darfAendern()) return zeige(kopf('Training', `#training/${id}`, 'Training'), el('p', {}, 'Ohne Netz kannst du das Training nur ansehen.'));
  const b = bauFuer(id);
  /* Einmal angleichen, dann neu zeichnen. Geht es nicht, bleibt das Training, wie es ist. */
  if ((altesFreiesSpiel(id) || big4Vorne(id)) && !angeglichen.has(id)) {
    angeglichen.add(id); (async () => {
      const f = altesFreiesSpiel(id) ? await uebungenAngleichen(id) : '', big = await big4Ordnen(id);
      if (big) { b.text = 'Die Big 4 laufen wieder neben dem Aufwärmen. Die Übung zum Aufwärmen fehlt noch.'; b.alt = []; } if ((!f || big) && location.hash === `#planen/${id}`) planen(id);
    })();
  }
  const gross = breit.matches && bib.uebungen.length > 0;
  if (gross && !teileVon(id).some(x => x.id === b.an)) b.an = (teileVon(id).find(fehlt) || zuPlanen(id)[0] || teileVon(id)[0])?.id || null;
  const oben = kopf('', t.vorlage ? `#training/${id}` : '#', t.vorlage ? 'Vorlage' : 'Trainings'), titel = oben.querySelector('h1');
  const total = el('p', { class: 'total', role: 'status' }), teile = gross ? el('tbody') : el('div', { class: 'zeitachse' }), kurz = el('div', { class: 'vorschlaege' }), sagt = el('p', { class: 'sagt', role: 'status' }), zurueck = el('div', { class: 'vorschlaege' });
  const status = el('p', { role: 'status', class: 'meldung' }), stand = el('div', { class: 'stand', role: 'status' }), fuss = el('div', { class: 'reihe' });
  let karte = zuletztKarte(t);
  /* Das Goalietraining läuft separat und braucht hier keine Zeile, ausser jemand hat etwas eingetragen. */
  const zeilen = () => teileSichtbar(id).filter(x => x.block !== 'go' || hatInhalt(x));

  const ordnen = liste => { liste.forEach((x, i) => { if (x.pos !== i + 1) aendere('training_teile', x, { pos: i + 1 }); }); };
  const zeileVon = x => teile.querySelector(`[data-teil="${x.id}"]`), knopfIn = (x, k) => (gross && k !== 'kopf' ? werkbank : zeileVon(x))?.querySelector(`[data-k="${k}"]`);
  const ansKopf = x => { const k = knopfIn(x, 'kopf'); k?.focus({ preventScroll: true }); k?.scrollIntoView({ block: 'nearest' }); };
  const schieben = (x, um) => {
    const sicht = zeilen(), y = sicht[sicht.indexOf(x) + um], l = teileVon(id), i = l.indexOf(x), j = l.indexOf(y); if (!y) return;
    standMerken(id); [l[i], l[j]] = [l[j], l[i]]; ordnen(l); b.neu = new Set(); b.text = ''; malen(); knopfIn(x, um < 0 ? 'hoch' : 'runter')?.focus({ preventScroll: true });
  };
  const waehle = x => { b.an = x.id; passendWaehlen(x); };
  const eingesetzt = x => { b.neu = new Set([x.id]); b.text = ''; b.gefuellt = null; };
  /* Handy: Auswahl als Blatt darüber. Passt nichts aus der Sammlung, öffnet sich die ganze Liste. */
  const auswaehlen = x => {
    if (gross) { waehle(x); feld.setze({}); malen(); return; }
    if (!passende(x).some(z => z.u.id !== x.uebung_id)) { waehle(x); plaetze.delete(`#planen/${id}/${x.id}`); location.hash = `planen/${id}/${x.id}`; return; }
    b.blatt = x.id; auswahlBlatt(x, { nehmen: u => { setzeUebung(x, u); eingesetzt(x); b.an = null; malen(); ansKopf(x); }, anpassen: () => { b.an = b.anpassen = x.id; malen(); ansKopf(x); }, zu: () => { b.blatt = null; ansKopf(x); } });
  };
  const fuellen = (liste, gezeigt) => {
    standMerken(id); const voll = lueckenFuellen(id, liste, gezeigt), rest = zuPlanen(id).filter(fehlt).length; if (!voll.length) { b.alt.pop(); b.text = 'Dafür gibt es in der Sammlung nichts Passendes.'; return malen(); }
    b.gefuellt = { teile: voll.map(x => x.id), gezeigt }; b.neu = new Set(b.gefuellt.teile); b.text = `${voll.length === 1 ? '1 Übung' : `${voll.length} Übungen`} eingesetzt.${rest ? ` Für ${rest} ${rest === 1 ? 'Teil' : 'Teile'} gibt es nichts Passendes.` : ''}`; if (!gross) b.an = null; malen();
  };

  /* Nur Zahlen und Texte, damit man beim Tippen nichts verliert. */
  function auffrischenTexte() {
    const l = teileVon(id), z = zeiten(l), m = summe(id), beginn = beginnMinuten(t), alle = zuPlanen(id), offene = alle.filter(fehlt);
    titel.textContent = t.vorlage ? t.titel || 'Vorlage bearbeiten' : datumLang(t.datum);
    wer.textContent = werText(t); was.textContent = [t.vorlage ? '' : t.titel, ABLAEUFE[ablaufVon(id)]?.name || 'Eigener Ablauf'].filter(Boolean).join(' · ');
    l.forEach((x, i) => {
      const zeile = zeileVon(x); if (!zeile) return;
      zeile.querySelector('.von').textContent = !x.minuten ? '' : beginn === null ? `${z[i].von}′` : uhr(beginn + z[i].von);
      zeile.querySelector('.dauer').textContent = x.minuten ? `${x.minuten}′` : 'dazu';
      const name = zeile.querySelector('.name'); name.textContent = teilTitel(x) || (fehlt(x) ? 'Übung fehlt' : 'Noch offen');
      if (!fehlt(x)) zeile.querySelector('.fehlt')?.classList.remove('fehlt');
    });
    stand.replaceChildren(...[el('strong', { class: 'name' }, !alle.length ? 'Noch keine Teile' : offene.length ? `${alle.length - offene.length} von ${alle.length} geplant` : 'Alles geplant'),
      el('span', { class: 'striche', 'aria-hidden': 'true' }, ...alle.map(x => el('span', { class: fehlt(x) ? '' : 'da' }))), offene.length ? el('span', { class: 'offen' }, `Es fehlt: ${offene.map(x => teilName(x, true)).join(', ')}`) : null].filter(Boolean));
    total.textContent = `${m} von ${t.minuten} Minuten${m > t.minuten ? `, ${m - t.minuten} zu viel` : ''}`; total.classList.toggle('meldung', m > t.minuten);
    sagt.textContent = b.text; sagt.hidden = !b.text;
    const undo = !b.alt.length ? null : el('button', { type: 'button', class: 'chip', onclick: () => { standZurueck(id); b.gefuellt = null; angabenStimmen(); malen(); (zurueck.firstChild || teile.querySelector('button'))?.focus({ preventScroll: true }); } }, icon('zurueck'), 'Rückgängig');
    const andere = !b.gefuellt ? null : el('button', { type: 'button', class: 'chip', onclick: () => { fuellen(b.gefuellt.teile.map(k => l.find(x => x.id === k)).filter(Boolean), b.gefuellt.gezeigt); zurueck.lastChild.focus({ preventScroll: true }); } }, 'Andere Vorschläge');
    zurueck.replaceChildren(...[undo, andere].filter(Boolean));
    kurz.replaceChildren(...vorschlaege(id).map(([name, tun]) => el('button', { type: 'button', class: 'chip', onclick: () => { tun(); angabenStimmen(); malen(); zurueck.firstChild.focus({ preventScroll: true }); } }, name)));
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
        gross ? null : el('button', { type: 'button', class: 'tauschen', onclick: () => auswaehlen(x) }, u ? 'Tauschen' : 'Übung wählen')),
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
          bib.roh.teile = bib.roh.teile.filter(y => y !== x); b.an = null; b.alt = []; b.text = ''; ordnen(teileVon(id)); merken(); if (gross) planen(id); else malen();
        })));
  }
  /* Ein Teil als Knopf: Skizze, Name, wann zuletzt, Dauer. Ohne Übung gestrichelt. */
  function teilKnopf(x) {
    const an = b.an === x.id, u = uebungVon(x), leer = fehlt(x), schmal = !zaehlt(x);
    return el('button', { type: 'button', class: 'teilkopf', 'data-k': 'kopf', ...(gross ? { 'aria-pressed': String(an) } : leer ? { 'aria-haspopup': 'dialog' } : { 'aria-expanded': String(an) }), onclick: () => {
      if (gross) { waehle(x); feld.setze({}); } else if (leer) return auswaehlen(x); else b.an = an ? null : x.id;
      malen(); ansKopf(x);
    } }, schmal || gross ? null : leer ? el('span', { class: 'mini plusfeld', 'aria-hidden': 'true' }, icon('plus')) : mini(uebungImTeil(x)),
    el('span', { class: 'mitte-text' }, el('span', { class: 'leise' }, teilName(x)), el('strong', { class: 'name' }), u && x.minuten ? vorMarke(karte.get(u.id)) : null), el('strong', { class: 'dauer' }));
  }
  const klassen = x => `teil ${teilFarbe(x)}${zaehlt(x) ? '' : ' schmal'}${fehlt(x) ? ' fehlt' : ''}${b.an === x.id ? ' an' : ''}${b.neu.has(x.id) ? ' neu' : ''}`;
  const teilZeile = x => el('div', { class: 'zeitzeile', 'data-teil': x.id }, el('span', { class: 'von' }), el('div', { class: klassen(x) }, teilKnopf(x), b.an === x.id ? werkzeug(x) : null));
  /* Ab drei Übungen nebenher (Big 4) genügt eine Zeile zum Aufklappen. */
  function gebuendelt(liste, zeile) {
    const aus = []; for (let i = 0; i < liste.length;) {
      let j = i; while (j < liste.length && !liste[j].minuten && liste[j].block !== 'go') j++;
      const g = liste.slice(i, j), k = g[0]?.id; if (g.length < 3) { const n = Math.max(1, g.length); aus.push(...liste.slice(i, i + n).map(zeile)); i += n; continue; }
      const auf = b.bund === k || g.some(x => x.id === b.an), big = g.every(x => x.uebung_id?.startsWith('B4-'));
      const knopf = el('button', { type: 'button', class: 'teilkopf', 'data-k': 'bund', 'aria-expanded': String(auf), onclick: () => { b.bund = auf ? null : k; if (auf && !gross) b.an = null; malen(); teile.querySelector('[data-k="bund"]')?.focus({ preventScroll: true }); } }, el('span', { class: 'mitte-text' }, el('strong', {}, big ? 'Big 4' : 'Nebenher'), el('span', { class: 'leise' }, `${g.length} Übungen`)), el('strong', { class: 'dauer' }, auf ? 'zu' : 'zeigen'));
      aus.push(gross ? el('tr', {}, el('td'), ...rueck.spalten.map(() => el('td')), el('td', { class: 'jetzt' }, el('div', { class: 'teil ei schmal' }, knopf))) : el('div', { class: 'zeitzeile' }, el('span', { class: 'von' }), el('div', { class: 'teil ei schmal' }, knopf)), ...(auf ? g.map(zeile) : [])); i = j;
    }
    return aus;
  }
  let rueck = { spalten: [], oft: [] };
  const werkbank = el('section', { class: 'kasten werkbank', 'aria-label': 'Teil anpassen' }), legende = el('p', { class: 'leise legende' }), tabelle = el('table', { class: 'rueckblick' }), zeilenkopf = el('thead');
  const tabellenZeile = x => el('tr', { class: 'zeitzeile', 'data-teil': x.id }, el('th', { scope: 'row' }, zaehlt(x) ? el('strong', {}, teilName(x)) : null, el('span', { class: 'von' })),
    ...rueck.spalten.map(s => { const a = s.von.get(x.id), k = a && teilTitel(a), oft = k && rueck.oft.some(([n]) => n === k); return el('td', { class: a ? oft ? 'war oft' : 'war' : null }, k || null); }), el('td', { class: 'jetzt' }, el('div', { class: klassen(x) }, teilKnopf(x))));
  function malen() {
    karte = zuletztKarte(t); const sicht = zeilen();
    if (gross) {
      rueck = rueckblickDaten(id); const x = sicht.find(y => y.id === b.an);
      zeilenkopf.replaceChildren(el('tr', {}, el('th', { scope: 'col' }, 'Teil'), ...rueck.spalten.map(s => el('th', { scope: 'col' }, el('a', { href: `#training/${s.t.id}` }, new Date(`${s.t.datum}T12:00`).toLocaleDateString('de-CH', { day: 'numeric', month: 'short' })))), el('th', { scope: 'col', class: 'jetzt' }, t.vorlage ? 'Vorlage' : 'Dieses Training')));
      legende.replaceChildren(...(rueck.oft.length ? [el('i', { 'aria-hidden': 'true' }), rueck.oft.slice(0, 2).map(([k, n]) => `«${k}» war in ${n} der letzten ${rueck.spalten.length} Trainings dran.`).join(' ')] : [rueck.spalten.length || t.vorlage ? '' : `Noch keine früheren Trainings${teamName(t) ? ` mit ${teamName(t)}` : ''}.`]));
      werkbank.hidden = !x; if (x) { werkbank.replaceChildren(el('h2', {}, teilName(x)), werkzeug(x)); rechtsTitel.textContent = teilName(x); }
    }
    teile.replaceChildren(...gebuendelt(sicht, gross ? tabellenZeile : teilZeile));
    const offene = sicht.filter(fehlt), fuellbar = offene.some(x => passende(x).length), ziel = t.vorlage ? [`#training/${id}`, 'Fertig'] : gross ? ['#', 'Fertig'] : [`#platz/${id}`, 'Auf den Platz'];
    fuss.replaceChildren(plus, ...(fuellbar ? [el('button', { type: 'button', class: 'riesig', onclick: () => { fuellen(offene, new Map()); zurueck.lastChild?.focus({ preventScroll: true }); stand.scrollIntoView({ block: 'nearest' }); } }, 'Lücken füllen')] : []), ...(!fuellbar || gross ? [el('a', { class: `knopf riesig${fuellbar ? '' : ' voll'}`, href: ziel[0] }, ziel[1])] : []));
    auffrischenTexte(); skizzenZeigen([...teile.querySelectorAll('img')]);
  }

  const wer = el('strong', {}), was = el('span', { class: 'leise' });
  const ablauf = ablaufFeld(id, fokus => { planen(id); $(fokus)?.focus({ preventScroll: true }); });
  const angabenFeld = el('details', { class: 'kasten angaben wer-feld', id: 'p-angaben', open: b.angabenOffen ?? (!t.vorlage && !t.team_id), ontoggle: e => { if (e.target.isConnected) b.angabenOffen = e.target.open; } }, el('summary', {}, el('span', {}, wer, was), el('span', { class: 'aendern' }, 'Ändern')), angaben(t, () => { karte = zuletztKarte(t); auffrischenTexte(); }, ablauf));
  const angabenStimmen = () => { for (const f of ['minuten', 'anzahl']) { const e = angabenFeld.querySelector(`#p-${f}`); if (e) e.value = t[f] ?? ''; } };
  const neuerTeil = el('div', { class: 'vorschlaege neuerteil', hidden: true, role: 'group', 'aria-label': 'Neuer Teil' }, ...Object.entries(BLOECKE).filter(([k]) => k !== 'go').map(([k, w]) => el('button', { type: 'button', class: 'chip', onclick: async e => {
    e.target.disabled = true; const x = leererTeil(id, teileVon(id).length + 1, k), { error } = await db.from('training_teile').insert(x);
    e.target.disabled = false; if (error) { status.textContent = fehlertext(error); return; }
    status.textContent = ''; bib.roh.teile.push(x); merken(); neuerTeil.hidden = true; plus.setAttribute('aria-expanded', 'false'); b.alt = []; if (gross) { waehle(x); feld.setze({}); } else b.an = x.id; malen(); knopfIn(x, 'kopf').focus(); knopfIn(x, 'kopf').scrollIntoView({ block: 'center' });
  } }, icon('plus'), w.name)));
  const plus = el('button', { type: 'button', class: 'plus', 'aria-label': 'Teil hinzufügen', 'aria-expanded': 'false', onclick: () => { neuerTeil.hidden = !neuerTeil.hidden; plus.setAttribute('aria-expanded', String(!neuerTeil.hidden)); if (!neuerTeil.hidden) neuerTeil.scrollIntoView({ block: 'nearest' }); } }, icon('plus'));
  const wohin = el('p', { class: 'leise' }, 'Ein Klick setzt die Übung ins Training ein.'), rechtsTitel = el('h2', { class: 'gross', 'aria-live': 'polite' }, 'Übungen'); let feld;
  tabelle.append(zeilenkopf, teile);
  const plan = [oben, claudeHinweis(t, () => planen(id)), angabenFeld, grundsatzZeile(t), stand, sagt, zurueck, ...(gross ? [el('div', { class: 'rollen' }, tabelle), legende, werkbank] : [teile]), status,
    el('section', { class: 'nachher', 'aria-label': 'Zeit und Umbau' }, el('div', { class: 'zeile' }, total, t.vorlage ? null : el('a', { class: 'verweis', href: `#umbau/${id}` }, 'Umbau ansehen')), kurz, kurzhilfeFeld(id, () => { angabenStimmen(); malen(); })),
    el('div', { class: 'fuss' }, speicherStatus(), neuerTeil, fuss)];

  /* Am Computer: links das Blatt mit dem Rückblick, rechts die passenden Übungen. Ein Klick setzt ein und geht zur nächsten Lücke. */
  if (gross) {
    const x0 = teileVon(id).find(x => x.id === b.an); if (x0) waehle(x0);
    feld = uebungsFeld({ nehmen: u => {
      const x = teileVon(id).find(y => y.id === b.an); if (!x) return;
      setzeUebung(x, u.id); eingesetzt(x); const n = zuPlanen(id).find(fehlt); if (n) { waehle(n); feld.setze({}); } malen();
    } });
    zeige(el('div', { class: 'zwei' }, el('section', { class: 'links', 'aria-label': 'Training' }, ...plan.filter(Boolean)), el('section', { class: 'rechts', 'aria-label': 'Übungen' }, rechtsTitel, wohin, feld.node)));
  } else zeige(...plan);
  malen();
  const x = !gross && b.blatt && teileVon(id).find(y => y.id === b.blatt); if (x) auswaehlen(x);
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
