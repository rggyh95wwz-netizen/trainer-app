'use strict';
/* Start mit Woche und Training des Tages, dazu Einpacken und Rückblick. */
let tag = null;   // gewählter Tag, null heisst heute
const heuteTag = () => tagText(new Date());
const zuTag = d => { tag = d && d !== heuteTag() ? d : null; };
const tagPlus = (s, n) => { const d = new Date(`${s}T12:00`); d.setDate(d.getDate() + n); return tagText(d); };
const montagVon = s => tagPlus(s, -((new Date(`${s}T12:00`).getDay() + 6) % 7));
const offeneTeile = id => zuPlanen(id).filter(fehlt).length;
const bereichKlasse = x => ({ Hauptteil: 'haupt', Ausklang: 'aus' }[BLOECKE[x.block]?.bereich] || 'ein');

function ablaufBalken(id) {
  const teile = teileVon(id).filter(x => x.minuten);
  if (!teile.length) return null;
  return el('span', { class: 'ablauf', 'aria-hidden': 'true' }, ...teile.map(x => { const b = el('span', { class: bereichKlasse(x) + (x.block === 'fv' ? ' frei' : '') }, x.minuten < 4 ? '' : String(x.minuten)); b.style.flexGrow = x.minuten; return x.block === 'fv' ? freiAnteil(b, x.minuten) : b; }));
}
function tagesKarte(t) {
  const b = beginnMinuten(t), m = summe(t.id), vorbei = t.datum < heuteTag();
  return el('section', { class: 'tageskarte' },
    el('div', {}, el('p', { class: 'leise' }, [b === null ? `${m} Min.` : `${uhr(b)} bis ${uhr(b + m)}`, teamName(t), t.anzahl ? `${t.anzahl} Personen` : ''].filter(Boolean).join(' · ')), el('h2', { class: 'gross' }, t.titel || 'Training')),
    ablaufBalken(t.id), grundsatzZeile(t), anmeldungListe(anmeldungZu(t)), claudeHinweis(t, () => startSeite()),
    el('a', { class: 'knopf voll riesig', href: `#${vorbei ? 'rueckblick' : 'platz'}/${t.id}` }, vorbei ? 'Rückblick' : 'Auf den Platz'),
    el('div', { class: 'paar' },
      darfAendern() ? el('a', { class: 'knopf', href: `#planen/${t.id}` }, 'Ändern') : null,
      vorbei ? null : el('a', { class: 'knopf', href: `#einpacken/${t.id}` }, 'Einpacken'), vorbei ? null : el('a', { class: 'knopf', href: `#tafel/${t.id}` }, 'Aufstellen'), vorbei ? null : el('a', { class: 'knopf', href: `#umbau/${t.id}` }, 'Umbau'), el('a', { class: 'knopf', href: `#training/${t.id}` }, 'Ansehen')));
}
function nochZuTun(meine) {
  const heute = heuteTag(), kurz = t => [new Date(`${t.datum}T12:00`).toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' }), t.titel].filter(Boolean).join(', ');
  const liste = [];
  for (const t of meine.filter(t => t.datum >= heute && t.datum <= tagPlus(heute, 14)).sort((a, b) => a.datum.localeCompare(b.datum))) {
    const n = offeneTeile(t.id); if (n && darfAendern()) liste.push([`#planen/${t.id}`, n === 1 ? '1 Übung fehlt' : `${n} Übungen fehlen`, kurz(t)]);
  }
  for (const t of meine.filter(t => t.datum < heute && t.datum >= tagPlus(heute, -7) && !t.rueckblick.trim()).sort((a, b) => b.datum.localeCompare(a.datum)))
    if (darfAendern()) liste.push([`#rueckblick/${t.id}`, 'Rückblick schreiben', kurz(t)]);
  return liste.length ? el('section', {}, el('h2', {}, 'Noch zu tun'), el('div', { class: 'aufgaben' }, ...liste.slice(0, 4).map(([h, a, b]) =>
    el('a', { class: 'karte einfach', href: h }, el('span', { class: 'text' }, el('strong', {}, a), el('span', { class: 'leise' }, b)), icon('rechts'))))) : null;
}
const planWege = datum => el('div', { class: 'paar' }, el('a', { class: 'knopf', href: '#vorlagen' }, 'Aus Vorlage'), el('a', { class: 'knopf', href: claudeLink(datum), target: '_blank', rel: 'noopener noreferrer' }, 'Mit Claude'));
function startSeite() {
  const heute = heuteTag(), wahl = tag || heute, montag = montagVon(wahl), meine = bib.roh.trainings.filter(t => !t.vorlage && meins(t));
  const amTag = meine.filter(t => t.datum === wahl).sort((a, b) => (a.beginn || '').localeCompare(b.beginn || ''));
  const status = el('p', { role: 'status' }), datum = new Date(`${wahl}T12:00`), verein = vereinOffen(wahl);
  if (vereinsTeams().length) planHolen().then(neu => { if (neu && document.body.classList.contains('ort-start')) startSeite(); });
  if (!bib.ohneNetz) anmeldungenHolen().then(neu => { if (neu && document.body.classList.contains('ort-start') && !$('#ansicht details[open]')) startSeite(); });
  const geh = (d, fokus) => { zuTag(d); startSeite(); $(fokus).focus({ preventScroll: true }); };
  const pfeil = (um, name, bild) => el('button', { type: 'button', class: 'rund', id: `woche${um}`, 'aria-label': name, onclick: () => geh(tagPlus(wahl, um), `#woche${um}`) }, icon(bild));
  const tage = Array.from({ length: 7 }, (_, i) => {
    const d = tagPlus(montag, i), o = new Date(`${d}T12:00`), n = meine.filter(t => t.datum === d).length, v = vereinOffen(d).length;
    return el('button', { type: 'button', id: `tag-${d}`, class: `tag${n ? ' belegt' : v ? ' offen' : ''}${d === heute ? ' heute' : ''}`, 'aria-pressed': String(d === wahl),
      'aria-label': [o.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' }), d === heute ? 'heute' : '', n ? `${n} ${n === 1 ? 'Training' : 'Trainings'}` : '', v ? `${v} noch zu planen` : ''].filter(Boolean).join(', '),
      onclick: () => geh(d, `#tag-${d}`) }, el('span', {}, 'Mo Di Mi Do Fr Sa So'.split(' ')[i]), el('strong', {}, String(o.getDate())), el('i', { 'aria-hidden': 'true' }));
  });
  const neu = text => el('button', { type: 'button', class: amTag.length ? 'text' : 'riesig', onclick: e => anlegen(e.target, status, () => leeresTraining(wahl)) }, text);
  zeige(el('header', { class: 'kopf' }, el('h1', { tabindex: '-1' }, datum.toLocaleDateString('de-CH', { month: 'long', year: wahl.slice(0, 4) === heute.slice(0, 4) ? undefined : 'numeric' })),
    montag !== montagVon(heute) ? el('button', { type: 'button', class: 'text', onclick: () => geh(null, `#tag-${heute}`) }, 'Heute') : null, pfeil(-7, 'Woche zurück', 'links'), pfeil(7, 'Woche vor', 'rechts'), ladeKnopf()),
    el('div', { class: 'woche', role: 'group', 'aria-label': 'Woche' }, ...tage),
    ...amTag.map(tagesKarte), ...verein.map(s => vereinKarte(s, wahl, status)),
    amTag.length || verein.length ? null : el('section', { class: 'tageskarte' }, el('div', {}, el('p', { class: 'leise' }, datumLang(wahl)), el('h2', { class: 'gross' }, 'Kein Training geplant')),
      darfAendern() ? el('div', { class: 'stapel' }, neu('Training planen'), planWege(wahl)) : null),
    status, anmeldungen.code && anmeldungen.fehler ? el('p', { class: 'leise' }, anmeldungen.fehler) : null, pauseText(wahl), nochZuTun(meine),
    el('p', { class: 'zeile' }, amTag.length && darfAendern() ? neu('Weiteres Training an diesem Tag') : null, meine.length ? el('a', { class: 'verweis', href: '#alle' }, 'Alle Trainings') : null));
}

/* Einpacken. Die Haken bleiben auf dem Gerät, das Material gehört zum Training. */
const PACKLISTE = `trainer-${window.UMGEBUNG}-gepackt`;
function gepackt(id, neu) {
  let alles = {}; try { alles = JSON.parse(localStorage.getItem(PACKLISTE)) || {}; } catch { /* leer */ }
  if (neu) {
    alles[id] = neu;
    for (const k of Object.keys(alles)) if (!trainingVon(k) || trainingVon(k).datum < tagPlus(heuteTag(), -1) && k !== id) delete alles[k];
    try { localStorage.setItem(PACKLISTE, JSON.stringify(alles)); } catch { /* kein Speicher */ }
  }
  return alles[id] || [];
}
const materialStuecke = text => text.split(/[\n,;]/).map(m => m.trim()).filter(Boolean);
function einpacken(id) {
  const t = trainingVon(id);
  if (!t) return zeige(kopf('Einpacken', '#', 'Trainings'), el('p', {}, 'Dieses Training gibt es nicht mehr.'));
  const teile = teileSichtbar(id), ohneZahl = m => m.replace(/^\d+ /, '').toLowerCase(), von = materialListe(teile),
    /* Eine eigene Zahl geht vor. «Hütchen» ohne Zahl bekommt die gerechnete. */
    gezaehlt = t.anzahl ? tafelMaterial(teile, t.anzahl).filter(m => !von.some(e => e.toLowerCase() !== ohneZahl(m) && e.toLowerCase().includes(ohneZahl(m)))) : [],
    dinge = [...gezaehlt, ...von.filter(e => !gezaehlt.some(m => ohneZahl(m) === e.toLowerCase()))], aendern = darfAendern() && meins(t) && teile.length > 0;
  const an = new Set(gepackt(id).filter(m => dinge.includes(m))), fehlt = dinge.length - an.size;
  const neu = fokus => { einpacken(id); if (fokus) $(fokus)?.focus({ preventScroll: true }); };
  const dazu = text => { const s = materialStuecke(text); if (!s.length) return; aendere('training_teile', teile[0], { material: [teile[0].material.trim(), ...s].filter(Boolean).join('\n') }); neu('#p-ding'); };
  const weg = m => { for (const x of teile) { const s = materialStuecke(x.material); if (s.some(y => y.toLowerCase() === m.toLowerCase())) aendere('training_teile', x, { material: s.filter(y => y.toLowerCase() !== m.toLowerCase()).join('\n') }); } neu('#p-ding'); };
  /* Vorschläge: was sonst dabei war, dann das Übliche. */
  const da = dinge.map(m => m.toLowerCase());
  const ideen = [...new Map([...materialListe(bib.roh.teile.filter(x => { const q = trainingVon(x.training_id); return q && !q.vorlage && meins(q); })), 'Bälle', 'Hütchen', 'Leibchen', 'Minitore', 'Pumpe', 'Apotheke'].map(m => [m.toLowerCase(), m])).values()]
    .filter(m => !da.some(d => d.includes(m.toLowerCase()))).slice(0, 8);
  const feld = el('input', { type: 'text', maxlength: 200, placeholder: 'zum Beispiel 12 Hütchen', autocomplete: 'off', enterkeyhint: 'done' });
  zeige(kopf('Einpacken', '#', 'Trainings'),
    el('p', { class: 'leise mittel', role: 'status' }, !dinge.length ? 'Noch kein Material eingetragen.' : fehlt ? `Noch ${fehlt} von ${dinge.length}` : 'Alles dabei'), gezaehlt.length ? el('p', { class: 'leise' }, `Gerechnet für ${t.anzahl} Personen.`) : null,
    el('div', { class: 'packliste' }, ...dinge.map((m, i) => el('div', { class: `ding${an.has(m) ? ' an' : ''}` },
      el('button', { type: 'button', id: `ding-${i}`, class: 'haken', 'aria-pressed': String(an.has(m)), onclick: () => { if (an.has(m)) an.delete(m); else an.add(m); gepackt(id, [...an]); neu(`#ding-${i}`); } }, el('span', { class: 'kasten-haken', 'aria-hidden': 'true' }, an.has(m) ? icon('haken') : null), m),
      aendern && !gezaehlt.includes(m) ? el('button', { type: 'button', class: 'rund', 'aria-label': `${m} entfernen`, onclick: () => weg(m) }, icon('zu')) : null))),
    aendern ? el('section', {}, el('form', { onsubmit: e => { e.preventDefault(); dazu(feld.value); } }, beschriftet('p-ding', 'Dazu packen', feld), el('button', { type: 'submit', class: 'zweit' }, 'Hinzufügen')),
      ideen.length ? el('div', { class: 'vorschlaege' }, ...ideen.map(m => el('button', { type: 'button', class: 'chip', onclick: () => dazu(m) }, icon('plus'), m))) : null, speicherStatus()) : null,
    el('div', { class: 'fuss' }, el('a', { class: 'knopf voll riesig', href: `#platz/${id}` }, 'Auf den Platz')));
}

function rueckblick(id) {
  const t = trainingVon(id);
  if (!t || !meins(t)) return zeige(kopf('Rückblick', '#', 'Trainings'), el('p', {}, 'Dieses Training gibt es nicht mehr.'));
  const uebungen = [...new Set(teileVon(id).map(uebungVon).filter(Boolean))], status = el('p', { class: 'leise', role: 'status' }), aendern = darfAendern();
  zeige(kopf('Wie war es?', '#', 'Trainings'), el('p', { class: 'leise mittel' }, [datumLang(t.datum), t.titel].filter(Boolean).join(' · ')),
    aendern && uebungen.length ? el('section', {}, el('h2', {}, 'Übungen bewerten'), el('div', { class: 'aufgaben' }, ...uebungen.map(u => el('div', { class: 'kasten bewertet' }, el('strong', {}, u.titel), sternReihe(u, status)))), status) : null,
    notizenFeld(t), aendern ? rueckblickFeld(t) : t.rueckblick ? absatz('Rückblick', t.rueckblick) : el('p', {}, 'Ohne Netz kannst du nichts schreiben.'),
    el('div', { class: 'fuss' }, el('a', { class: 'knopf voll riesig', href: '#' }, 'Fertig')));
}
