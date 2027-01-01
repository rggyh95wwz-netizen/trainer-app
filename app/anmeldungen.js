'use strict';
/* Wer ins Training kommt: Anmeldungen aus Sportmember, die die FCF Staff App mit einem persönlichen Code weitergibt.
   Nur Vornamen. Sie bleiben im Arbeitsspeicher und kommen nie auf das Gerät oder in die Datenbank. */
const leereAnmeldungen = () => ({ code: undefined, geholt: 0, trainings: [], fehler: '', laeuft: null });
let anmeldungen = leereAnmeldungen();
const anmeldungenVergessen = () => { anmeldungen = leereAnmeldungen(); };

/* Höchstens alle fünf Minuten. Meldet, ob sich etwas geändert hat. */
function anmeldungenHolen(sofort = false) {
  const a = anmeldungen, teams = vereinsTeams().map(x => x.fcf_team);
  if (a.code === null || !teams.length || !sofort && Date.now() - a.geholt < 3e5) return Promise.resolve(false);
  return a.laeuft ||= (async () => {
    const vorher = JSON.stringify([a.trainings, a.fehler]);
    try {
      if (a.code === undefined) { const { data, error } = await db.from('verein_zugang').select('schluessel'); if (error) throw error; a.code = data[0]?.schluessel || null; if (!a.code) return false; }
      const r = await fetch(`${window.KONFIG.verein.url}/functions/v1/trainerapp?teams=${encodeURIComponent(teams.join(','))}`, { headers: { 'x-zugang': a.code }, signal: AbortSignal.timeout(25000) });
      if (r.status === 401) { a.trainings = []; a.fehler = 'Der Code gilt nicht mehr. Hole in der FCF Staff App einen neuen.'; }
      else { const d = r.ok ? await r.json() : null; if (!Array.isArray(d?.trainings)) throw new Error('keine Antwort'); a.trainings = d.trainings; a.fehler = ''; }
    } catch { a.fehler = 'Die Anmeldungen sind gerade nicht erreichbar.'; } finally { a.geholt = Date.now(); a.laeuft = null; }
    return a === anmeldungen && JSON.stringify([a.trainings, a.fehler]) !== vorher;
  })();
}
/* Trainiert ein Team zweimal am Tag, zählt das Training mit dem nächsten Beginn. */
function anmeldungFuer(team, datum, beginn) {
  const min = z => +z.slice(0, 2) * 60 + +z.slice(3, 5), liste = team ? anmeldungen.trainings.filter(x => x.team === team && x.datum === datum) : [];
  return (beginn ? [...liste].sort((x, y) => Math.abs(min(x.von) - min(beginn)) - Math.abs(min(y.von) - min(beginn))) : liste)[0] || null;
}
const anmeldungZu = t => t.vorlage ? null : anmeldungFuer(vereinsTeams().find(x => x.id === t.team_id)?.fcf_team, t.datum, t.beginn);
const kommen = a => a.dabei.length + a.verfuegbar.length;
const ohneAntwort = a => a.offen.length + a.weitere;
/* Zum Rechnen taugt die Zahl erst, wenn mindestens die Hälfte geantwortet hat. */
const kommenSicher = a => a && kommen(a) && ohneAntwort(a) <= kommen(a) + a.abgemeldet.length ? kommen(a) : null;
const anmeldungText = a => [`${kommen(a)} kommen`, a.abgemeldet.length ? `${a.abgemeldet.length} abgemeldet` : '', ohneAntwort(a) ? `${ohneAntwort(a)} offen` : '', a.staff ? `${a.staff} Trainer` : ''].filter(Boolean).join(' · ');

function anmeldungListe(a) {
  if (!a) return null;
  const gruppe = (titel, namen, mehr = 0) => namen.length || mehr ? el('p', {}, el('strong', {}, `${titel}: `), [...namen, mehr ? `${mehr} weitere` : ''].filter(Boolean).join(', ')) : null;
  return el('details', { class: 'anmeldung' }, el('summary', {}, anmeldungText(a)), gruppe('Dabei', a.dabei), gruppe('Verfügbar', a.verfuegbar), gruppe('Abgemeldet', a.abgemeldet), gruppe('Ohne Antwort', a.offen, a.weitere));
}

/* Beim Planen: was angemeldet ist, und ein Knopf, um die Zahl zu übernehmen. */
function anmeldungPlan(t, zahlfeld, nehmen) {
  const feld = el('div', { class: 'stapel' });
  const malen = () => { const a = anmeldungZu(t); if (a) feld.replaceChildren(anmeldungListe(a), kommen(a) && kommen(a) !== t.anzahl ? el('button', { type: 'button', class: 'zweit', onclick: () => { zahlfeld.value = kommen(a); nehmen(kommen(a)); malen(); } }, `Mit ${kommen(a)} Personen planen`) : ''); };
  malen(); zahlfeld.addEventListener('change', malen); if (!t.vorlage && !bib.ohneNetz) anmeldungenHolen().then(neu => { if (neu) malen(); }); return feld;
}

/* Unter «Mehr», sobald ein Team gewählt ist: den Code einfügen oder entfernen. */
function anmeldungFeld() {
  const feld = el('section', { class: 'kasten', hidden: true }); if (!darfAendern() || !vereinsTeams().length) return feld;
  const status = el('p', { role: 'status' }), melde = (t, schlecht = true) => { status.className = schlecht ? 'meldung' : ''; status.textContent = t; };
  const malen = () => {
    const kopfteil = [el('h2', {}, 'Wer kommt ins Training?'), el('p', { class: 'leise' }, 'Zeigt die Anmeldungen aus Sportmember, nur mit Vornamen. Auch Claude sieht sie beim Planen.')];
    if (anmeldungen.code) return feld.replaceChildren(...kopfteil, el('div', { class: 'passkey' }, el('p', {}, 'Mit der FCF Staff App verbunden'), el('div', {}, loeschKnopf('Entfernen', weg, 'Wirklich entfernen?'))), status);
    const code = el('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    feld.replaceChildren(...kopfteil, el('form', { class: 'stapel', onsubmit: e => { e.preventDefault(); speichern(code.value.trim(), e.submitter); } },
      el('p', {}, 'Hole den Code in der FCF Staff App: Einstellungen, Daten, «Trainer-App verbinden».'), beschriftet('a-code', 'Code', code), el('button', {}, 'Verbinden')), status);
  };
  const pruefen = async () => { await anmeldungenHolen(true); melde(anmeldungen.fehler || (anmeldungen.trainings.length ? `Verbunden. ${anmeldungen.trainings.length} Trainings gefunden.` : 'Verbunden. Zurzeit stehen keine Trainings in Sportmember.'), !!anmeldungen.fehler); };
  const speichern = async (code, knopf) => {
    if (!/^fcf_[0-9a-f]{64}$/.test(code)) return melde('Das ist kein Code aus der FCF Staff App. Er beginnt mit «fcf_».');
    if (knopf) knopf.disabled = true; melde('Wird geprüft …', false);
    const { error } = await db.from('verein_zugang').upsert({ person: bib.ich.id, schluessel: code });
    if (error) { if (knopf) knopf.disabled = false; return melde(fehlertext(error)); }
    anmeldungenVergessen(); anmeldungen.code = code; malen(); await pruefen();
  };
  const weg = async () => {
    const { error } = await db.from('verein_zugang').delete().eq('person', bib.ich.id); if (error) return melde(fehlertext(error));
    anmeldungenVergessen(); anmeldungen.code = null; malen(); melde('Entfernt.', false);
  };
  anmeldungenHolen().then(() => { if (feld.contains(document.activeElement)) return; feld.hidden = false; malen(); if (anmeldungen.fehler) melde(anmeldungen.fehler); });
  return feld;
}
