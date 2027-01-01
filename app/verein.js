'use strict';
/* Trainingszeiten vom FC Frauenfeld: der öffentliche Plan der Vereins-Webseite, nur lesend und ohne Personen.
   Ein Team gehört dazu, wenn «fcf_team» gesetzt ist. Der Plan bleibt auf dem Gerät, damit er ohne Netz da ist. */
const VEREIN = 'FC Frauenfeld', PLANSPEICHER = `trainer-${window.UMGEBUNG}-verein`;
let plan = null, planLaeuft = null;
try { plan = JSON.parse(localStorage.getItem(PLANSPEICHER)); } catch { /* noch keiner da */ }
const vereinsTeams = () => bib.roh.teams.filter(x => x.fcf_team && x.person === bib.ich.id);

/* Höchstens einmal pro Stunde. Meldet, ob etwas Neues da ist. */
function planHolen() {
  if (plan && Math.abs(Date.now() - plan.geholt) < 36e5) return Promise.resolve(false);
  return planLaeuft ||= (async () => {
    try {
      const r = await fetch(`${window.KONFIG.verein.url}/rest/v1/rpc/training_web`, { method: 'POST', headers: { apikey: window.KONFIG.verein.schluessel, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) });
      const d = r.ok ? await r.json() : null; if (!Array.isArray(d?.plaene)) return false;
      const neu = JSON.stringify(d.plaene) !== JSON.stringify(plan?.plaene); plan = { geholt: Date.now(), plaene: d.plaene };
      try { localStorage.setItem(PLANSPEICHER, JSON.stringify(plan)); } catch { /* kein Speicher */ }
      return neu;
    } catch { return false; } finally { planLaeuft = null; }
  })();
}
const ortText = s => [s.ort, /^(oben|unten)$/.test(s.raum || '') ? s.raum : ''].filter(Boolean).join(' ');
/* Ein Team in zwei Räumen ist ein Training. */
function zusammen(liste) {
  const m = new Map();
  for (const s of liste) { const k = [s.team, s.tag, s.von, s.bis].join(), da = m.get(k), o = ortText(s); if (!da) m.set(k, { ...s, orte: [o].filter(Boolean) }); else if (o && !da.orte.includes(o)) da.orte.push(o); }
  return [...m.values()].sort((a, b) => a.tag - b.tag || a.von.localeCompare(b.von));
}
const planAm = datum => plan?.plaene.find(p => p.von <= datum && p.bis >= datum && p.trainings.length);
/* Trainings der eigenen Teams an einem Tag. In einer Pause gibt es keine, dafür den Grund. */
function vereinAm(datum) {
  const teams = vereinsTeams(), p = teams.length ? planAm(datum) : null, leer = { trainings: [], pause: null }; if (!p) return leer;
  const wochentag = new Date(`${datum}T12:00`).getDay() || 7, liste = zusammen(p.trainings.filter(s => s.tag === wochentag && (!s.ab || s.ab <= datum) && teams.some(x => x.fcf_team === s.team)));
  const pause = liste.length && (p.pausen || []).find(x => x.von <= datum && x.bis >= datum);
  return pause ? { trainings: [], pause } : { trainings: liste.map(s => ({ ...s, eigenes: teams.find(x => x.fcf_team === s.team) })), pause: null };
}
/* Noch nicht geplant: kein eigenes Training dieses Teams, und keines ohne Team zur gleichen Zeit. */
function vereinOffen(datum) {
  const da = bib.roh.trainings.filter(t => !t.vorlage && meins(t) && t.datum === datum);
  return vereinAm(datum).trainings.filter(s => !da.some(t => t.team_id === s.eigenes.id || !t.team_id && t.beginn?.slice(0, 5) === s.von));
}
const planDauer = s => { const m = z => +z.slice(0, 2) * 60 + +z.slice(3, 5); return Math.max(5, m(s.bis) - m(s.von)); };
/* Team, Beginn und Anzahl Personen, wenn an diesem Tag noch etwas offen ist. */
function vereinAngaben(datum, s = vereinOffen(datum)[0]) {
  const n = s && kommenSicher(anmeldungFuer(s.team, datum, s.von)); return s ? { team_id: s.eigenes.id, beginn: `${s.von}:00`, ...(n ? { anzahl: n } : {}) } : {};
}

function vereinKarte(s, datum, status) {
  return el('section', { class: 'tageskarte' }, el('div', {}, el('p', { class: 'leise' }, [`${s.von} bis ${s.bis}`, s.orte.join(', '), VEREIN].filter(Boolean).join(' · ')), el('h2', { class: 'gross' }, s.eigenes.name)),
    el('p', {}, 'Noch nicht geplant.'), anmeldungListe(anmeldungFuer(s.team, datum, s.von)), darfAendern() ? el('div', { class: 'stapel' }, el('button', { type: 'button', class: 'riesig', onclick: e => anlegen(e.target, status, () => leeresTraining(datum, { ...vereinAngaben(datum, s), minuten: planDauer(s) })) }, 'Training planen'), planWege(datum)) : null);
}
const pauseText = datum => { const { pause } = vereinAm(datum); return pause ? el('p', { class: 'leise' }, `${VEREIN}: ${pause.grund || 'Pause'} bis ${datumLang(pause.bis)}.`) : null; };

/* Unter «Mehr»: wählen, welche Teams man trainiert. */
function vereinFeld() {
  const feld = el('section', { class: 'kasten' }); if (!darfAendern()) return null;
  const status = el('p', { role: 'status' }), melde = (t, schlecht = true) => { status.className = schlecht ? 'meldung' : ''; status.textContent = t; };
  const kurz = n => n.replace(/\s*\(.*\)$/, '').replace(/^Juniorinnen (?=FF)/, '').slice(0, 60);
  const malen = () => {
    const meine = vereinsTeams(), p = planAm(heuteTag()) || plan?.plaene.find(x => x.von > heuteTag() && x.trainings.length), alle = new Map((p?.trainings || []).filter(s => s.team).map(s => [s.team, s.name]));
    const wahl = el('select', { onchange: () => { if (wahl.value) dazu(wahl.value, alle.get(wahl.value)); } }, el('option', { value: '' }, 'Team wählen …'), ...[...alle].filter(([k]) => !meine.some(x => x.fcf_team === k)).sort((a, b) => a[1].localeCompare(b[1], 'de')).map(([k, n]) => el('option', { value: k }, n)));
    feld.replaceChildren(el('h2', {}, `Trainings vom ${VEREIN}`), el('p', { class: 'leise' }, 'Die Trainingszeiten deiner Teams erscheinen in der Woche. Es ist der öffentliche Plan des Vereins. Fällt ein einzelnes Training aus, steht das dort nicht.'),
      ...meine.map(x => el('div', { class: 'passkey' }, el('p', {}, x.name, el('br'), el('span', { class: 'leise' }, zusammen((p?.trainings || []).filter(s => s.team === x.fcf_team)).map(s => `${'Mo Di Mi Do Fr Sa So'.split(' ')[s.tag - 1]} ${s.von}`).join(', ') || 'Zurzeit keine Zeiten')), el('div', {}, loeschKnopf('Entfernen', () => setze(x, null), 'Wirklich entfernen?')))),
      alle.size ? beschriftet('v-team', meine.length ? 'Weiteres Team' : 'Welches Team trainierst du?', wahl) : el('p', {}, planLaeuft ? 'Plan wird geladen …' : 'Zurzeit ist kein Plan da. Versuche es später nochmals.'), status);
  };
  const setze = async (x, team) => {
    const { data, error } = await db.from('teams').update({ fcf_team: team }).eq('id', x.id).select('id');
    if (error || !data.length) return melde(fehlertext(error || {})); x.fcf_team = team; merken(); malen(); melde(team ? 'Gespeichert.' : 'Entfernt.', false);
  };
  const dazu = async (team, name) => {
    const da = bib.roh.teams.find(x => x.person === bib.ich.id && !x.fcf_team && einfach(x.name) === einfach(kurz(name))); if (da) return setze(da, team);
    const x = { id: neueId(), person: bib.ich.id, name: kurz(name), fcf_team: team }, { error } = await db.from('teams').insert(x);
    if (error) return melde(fehlertext(error)); bib.roh.teams.push(x); merken(); malen(); melde('Gespeichert.', false);
  };
  const warten = planHolen(); malen(); warten.then(() => { if (feld.isConnected && !feld.contains(document.activeElement)) malen(); }); return feld;
}
