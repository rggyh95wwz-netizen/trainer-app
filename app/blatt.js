'use strict';
/* Ein Training auf einem Blatt: was fehlt, wann eine Übung zuletzt dran war, Übung wählen, Lücken füllen, Rückblick am Computer. */
const OHNE_UEBUNG = ['fv', 'tr', 'we', 'go'];   // läuft von selbst oder ohne Übung aus der Sammlung
const zaehlt = x => x.minuten > 0 && !OHNE_UEBUNG.includes(x.block);
const fehlt = x => zaehlt(x) && !teilTitel(x);
const zuPlanen = id => teileSichtbar(id).filter(zaehlt);

/* «Übung 1» und «Übung 2» beim Lernen, «Schlussspiel» für das letzte von mehreren Spielen. */
function teilName(x, kurz) {
  const gleiche = teileVon(x.training_id).filter(y => y.block === x.block && y.minuten);
  if (x.minuten && gleiche.length > 1) {
    if (x.block === 'sl') return `${kurz ? '' : `${blockName(x)}, `}Übung ${gleiche.indexOf(x) + 1}`;
    if (x.block === 'sp' && gleiche.at(-1) === x) return 'Schlussspiel';
  }
  return x.block === 'sp' && gruppenPlan(x.training_id) ? 'Spiel in Gruppen' : blockName(x);
}
const teilFarbe = x => x.block === 'sl' ? 'sl' : x.block === 'vi' ? 'vi' : { haupt: 'sp', aus: 'au' }[bereichKlasse(x)] || 'ei';

/* Wann war eine Übung zuletzt dran? Gezählt wird pro Team bis zu diesem Training. Ohne Team zählen alle Trainings. */
const NAH = 28, tageVon = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 864e5);
const stichtag = t => t.vorlage ? heuteTag() : t.datum;
const fruehere = t => bib.roh.trainings.filter(y => !y.vorlage && y.id !== t.id && meins(y) && y.datum <= stichtag(t) && (!t.team_id || y.team_id === t.team_id));
function zuletztKarte(t) {
  const am = new Map(fruehere(t).map(y => [y.id, y.datum])), karte = new Map();
  for (const x of bib.roh.teile) { const d = x.uebung_id && am.get(x.training_id); if (d && !(karte.get(x.uebung_id) >= d)) karte.set(x.uebung_id, d); }
  return new Map([...karte].map(([u, d]) => [u, tageVon(d, stichtag(t))]));
}
const vorText = tage => tage === undefined ? 'Noch nie' : tage === 0 ? 'Am gleichen Tag' : tage === 1 ? 'Vor 1 Tag' : tage < 14 ? `Vor ${tage} Tagen` : tage < 365 ? `Vor ${Math.floor(tage / 7)} Wochen` : 'Über 1 Jahr her';
const vorMarke = tage => el('span', { class: `vor${tage === undefined ? ' nie' : tage < NAH ? ' nah' : ''}` }, vorText(tage));
const zeitPasst = (zeit, tage) => !zeit || (zeit === 'nie' ? tage === undefined : tage >= NAH);
/* Auf der Seite einer Übung: das letzte Mal pro Team. */
function zuletztFeld(u) {
  const ids = new Set(bib.roh.teile.filter(x => x.uebung_id === u.id).map(x => x.training_id)), je = new Map();
  for (const t of bib.roh.trainings) if (ids.has(t.id) && !t.vorlage && meins(t) && t.datum <= heuteTag() && !(je.get(teamName(t)) >= t.datum)) je.set(teamName(t), t.datum);
  return el('p', { class: 'leise' }, je.size ? `Zuletzt gemacht: ${[...je].map(([team, d]) => `${team ? `${team} ` : ''}am ${datumKurz(d)}`).join(', ')}` : 'Noch nie gemacht');
}

/* Lücken füllen: für jeden Teil die beste Übung, die sonst nirgends im Training steht. «gezeigt» merkt sich pro Teil, was schon vorgeschlagen war. */
function lueckenFuellen(id, teile, gezeigt) {
  const voll = [];
  for (const x of teile) {
    const schon = gezeigt.get(x.id) || new Set(), hier = new Set(teileVon(id).filter(y => y !== x).map(y => y.uebung_id)), liste = passende(x).filter(z => !hier.has(z.u.id));
    const wahl = liste.find(z => !schon.has(z.u.id)) || liste[0]; if (!wahl) continue;
    if (schon.has(wahl.u.id)) schon.clear(); schon.add(wahl.u.id); gezeigt.set(x.id, schon); uebungEinsetzen(x, wahl.u.id); voll.push(x);
  }
  return voll;
}

/* Übung wählen, ohne das Blatt zu verlassen. */
function auswahlBlatt(x, { nehmen, anpassen, zu }) {
  const id = x.training_id, t = trainingVon(id), karte = zuletztKarte(t), hier = new Set(teileVon(id).filter(y => y !== x).map(y => y.uebung_id)), liste = passende(x).filter(z => z.u.id !== x.uebung_id && !hier.has(z.u.id)), p = personenFuer(x), b = bauFuer(id);
  const arten = { '': ['Beste', liste], nie: ['Noch nie', liste.filter(z => !karte.has(z.u.id))], lange: ['Lange her', liste.filter(z => karte.get(z.u.id) >= NAH).sort((a, c) => karte.get(c.u.id) - karte.get(a.u.id))] };
  let sicht = b.sicht && arten[b.sicht]?.[1].length ? b.sicht : '';
  const reihe = z => el('li', { class: 'wahlzeile' }, el('button', { type: 'button', class: 'nimm', onclick: () => { schliessen(); nehmen(z.u.id); } }, mini(z.u), el('span', { class: 'mitte-text' }, el('strong', { class: 'name' }, z.u.titel), el('span', { class: 'leise' }, ARTEN[z.art]), vorMarke(karte.get(z.u.id)))),
    el('a', { class: 'ansehen', href: `#planen/${id}/${x.id}/${encodeURIComponent(z.u.id)}`, 'aria-label': `${z.u.titel} ansehen`, onclick: () => { b.blatt = x.id; b.sicht = sicht; } }, 'Ansehen'));
  const ul = el('ul', { class: 'wahlliste' }), knoepfe = el('div', { class: 'vorschlaege', role: 'group', 'aria-label': 'Sortieren' });
  const malen = fokus => {
    knoepfe.replaceChildren(...Object.entries(arten).map(([k, [name, l]]) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === sicht), disabled: !l.length, onclick: () => { sicht = k; malen(true); } }, name)));
    ul.replaceChildren(...arten[sicht][1].slice(0, 8).map(reihe)); skizzenZeigen([...ul.querySelectorAll('img')]); if (fokus) knoepfe.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  };
  const kinder = alterVon(t) && alterVon(t) <= 11 ? 'Kinder' : 'Personen', gruppe = gruppenPlan(id) && (letztesSpiel(x) ? ' auf einem Feld' : ['sp', 'sl'].includes(x.block) ? ' pro Gruppe' : '');
  const blatt = el('dialog', { class: 'auswahl', 'aria-labelledby': 'wahl-titel', onclose: () => { const weg = blatt.isConnected; blatt.remove(); if (weg) zu(); }, onclick: e => { if (e.target === blatt) blatt.close(); } },
    el('div', { class: 'auswahl-innen' }, el('div', { class: 'zeile auswahl-kopf' }, el('h2', { class: 'gross', id: 'wahl-titel' }, teilName(x)), el('button', { type: 'button', class: 'rund', 'aria-label': 'Schliessen', onclick: () => blatt.close() }, icon('zu'))),
      p ? el('p', { class: 'leise' }, `Passt für ${p} ${kinder}${gruppe || ''}`) : null, knoepfe, ul,
      el('div', { class: 'zeile' }, el('a', { class: 'verweis', href: `#planen/${id}/${x.id}`, onclick: () => { b.blatt = null; passendWaehlen(x); plaetze.delete(`#planen/${id}/${x.id}`); } }, 'Alle passenden Übungen'), el('button', { type: 'button', class: 'text', onclick: () => { schliessen(); anpassen(); } }, 'Minuten und Titel'))));
  const schliessen = () => { b.blatt = null; blatt.remove(); };
  malen(); $('#ansicht').append(blatt); blatt.showModal();
}
/* Kleine, ruhige Skizze in einer Zeile. */
const mini = u => el('span', { class: 'mini', 'aria-hidden': 'true' }, u?.skizzen.length ? skizze(listenBild(u), '') : null);

/* Rückblick: die letzten fünf Trainings des Teams neben dem neuen. Die Teile werden zugeordnet wie beim Wechsel des Ablaufs. */
function rueckblickDaten(id) {
  const t = trainingVon(id), neu = zuPlanen(id).map(x => [x]);
  const spalten = t.vorlage ? [] : fruehere(t).filter(y => y.datum < t.datum && zuPlanen(y.id).some(teilTitel)).sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, 5).reverse().map(y => ({ t: y, von: new Map([...zuordnen(neu, zuPlanen(y.id).filter(teilTitel).map(x => [x])).nimmt].map(([n, a]) => [n[0].id, a[0]])) }));
  const zahl = new Map(); for (const s of spalten) for (const k of new Set([...s.von.values()].map(teilTitel))) zahl.set(k, (zahl.get(k) || 0) + 1);
  return { spalten, oft: [...zahl].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]) };
}
