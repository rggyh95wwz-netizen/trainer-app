'use strict';
/* Übungen aus einer Datei übernehmen. Nur für den Inhaber, die Datenbank prüft das nochmals.
   Aufbau der Datei: { format: 'trainer-app-uebungen-1', quellen: [], uebungen: [], vorlagen: [{ id, code, titel, …, teile: [] }], skizzen: { 'bibliothek/name.jpg': 'data:image/jpeg;base64,…' } }
   Dazu freiwillig bilder: { 'id der Übung': { vorne: ['bibliothek/clip-1.webp'], weg: [] } }: neue Bilder für bestehende Übungen, zuvorderst. Die übrigen Bilder bleiben. Mit extern: true bleibt das Video ein Link auf YouTube.
   Sonst bleibt unverändert, was es schon gibt. Nach einem Abbruch darf man dieselbe Datei nochmals einlesen. */
const SPALTEN = ['id', 'quelle', 'titel', 'teil', 'fokus', 'gruppe', 'typ', 'spielphase', 'feld', 'beschreibung', 'organisation', 'coaching', 'variationen', 'skizzen', 'video', 'gesperrt'];

async function vorhandeneSkizzen() {
  const da = new Set();
  for (let ab = 0; ; ab += 1000) {
    const { data, error } = await db.storage.from('skizzen').list('bibliothek', { limit: 1000, offset: ab, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    data.forEach(d => da.add(`bibliothek/${d.name}`));
    if (data.length < 1000) return da;
  }
}
function alsDatei(dataUrl) {
  const [, art, inhalt] = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|svg\+xml));base64,(.+)$/) || [];
  if (!art) throw new Error('Skizze hat ein falsches Format');
  return new Blob([Uint8Array.from(atob(inhalt), z => z.charCodeAt(0))], { type: art });
}

async function einlesen(datei, melde) {
  let d;
  try { d = JSON.parse(await datei.text()); } catch { throw new Error('Diese Datei passt nicht.'); }
  if (d?.format !== 'trainer-app-uebungen-1' || !Array.isArray(d.uebungen) || !Array.isArray(d.quellen)) throw new Error('Diese Datei passt nicht.');
  const skizzen = d.skizzen || {}, da = await vorhandeneSkizzen();
  const bilder = Object.entries(d.bilder || {});
  const verwendet = new Set([...d.uebungen.flatMap(u => u.skizzen || []), ...bilder.flatMap(([, b]) => b.vorne || [])]);
  for (const p of verwendet) if (!da.has(p) && !skizzen[p] || !/^bibliothek\/[\w.-]+$/.test(p)) throw new Error('In der Datei fehlen Skizzen.');
  const offen = [...verwendet].filter(p => !da.has(p)), total = offen.length;
  let fertig = 0;
  const arbeiter = async () => {
    for (let p; (p = offen.pop());) {
      const blob = alsDatei(skizzen[p]);
      for (let versuch = 1; ; versuch++) {
        const { error } = await db.storage.from('skizzen').upload(p, blob, { contentType: blob.type, cacheControl: '31536000' });
        if (!error || /exists|duplicate/i.test(`${error.message} ${error.error}`)) break;
        if (versuch === 3) { offen.length = 0; throw error; }
        await new Promise(r => setTimeout(r, 1000 * versuch));
      }
      melde(`Skizzen: ${++fertig} von ${total}`);
    }
  };
  await Promise.all(Array.from({ length: 5 }, arbeiter));
  const schreiben = async (tabelle, zeilen) => {
    for (let i = 0; i < zeilen.length; i += 100) {
      const { error } = await db.from(tabelle).upsert(zeilen.slice(i, i + 100), { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
      melde(`${tabelle === 'quellen' ? 'Quellen' : 'Übungen'}: ${Math.min(i + 100, zeilen.length)} von ${zeilen.length}`);
    }
  };
  await schreiben('quellen', d.quellen.map(({ id, name, fremd }) => ({ id, name, fremd: !!fremd })));
  /* Jede Zeile hat dieselben Spalten. person bleibt leer: gemeinsame Bibliothek. */
  await schreiben('uebungen', d.uebungen.map(u => ({ person: null, ...Object.fromEntries(SPALTEN.map(s => [s, u[s] ?? ({ skizzen: [], gesperrt: false, beschreibung: '', organisation: '', coaching: '', variationen: '' })[s] ?? null])) })));
  let n = 0;
  if (bilder.length) {
    const da = new Map((await alle('uebungen', 'id, person, skizzen', 'id')).filter(u => !u.person).map(u => [u.id, u.skizzen]));
    for (const [id, { vorne = [], weg = [], extern }] of bilder) {
      if (!da.has(id)) continue;
      const { data, error } = await db.from('uebungen').update({ skizzen: [...vorne, ...da.get(id).filter(p => !vorne.includes(p) && !weg.includes(p))], ...(extern ? { video_extern: true } : {}) }).eq('id', id).select('id');
      if (error || !data.length) throw error || new Error('nicht gespeichert');
      melde(`Bilder: ${++n} von ${bilder.length}`);
    }
  }
  /* Vorlagen nur mit ihren Teilen. Eine ohne Teile stammt aus einem Abbruch und wird ergänzt. */
  const vorlagen = d.vorlagen || [], mitTeilen = new Set((await alle('training_teile', 'id, training_id', 'id')).map(x => x.training_id));
  let v = 0;
  for (const { teile, ...t } of vorlagen) {
    melde(`Vorlagen: ${++v} von ${vorlagen.length}`);
    if (mitTeilen.has(t.id)) continue;
    let { error } = await db.from('trainings').upsert({ ...t, vorlage: true, fuer_alle: true }, { onConflict: 'id', ignoreDuplicates: true });
    if (!error) ({ error } = await db.from('training_teile').insert(teile.map((x, i) => ({ ...x, training_id: t.id, pos: i + 1 }))));
    if (error) throw error;
  }
  return n;
}

function mehrZeigen() {
  const status = el('p', { role: 'status' });
  const datei = el('input', { id: 'datei', type: 'file', accept: '.json,application/json' });
  const knopf = el('button', { type: 'submit' }, 'Einlesen');
  const inhaber = bib.ich.rolle === 'inhaber';
  zeige(kopf('Mehr'), teamsFeld(),
    inhaber && bib.quellen.size ? el('section', { class: 'kasten' }, el('h2', {}, 'Quellen sperren'),
      el('p', { class: 'leise' }, 'Gesperrte Quellen siehst nur du. Das zählt, sobald du jemanden einlädst.'),
      ...[...bib.quellen.values()].map(q => schalter(q.name, q.gesperrt, async an => {
        const { data, error } = await db.from('quellen').update({ gesperrt: an }).eq('id', q.id).select('id');
        if (!error && data.length) q.gesperrt = an;
        return error || (data.length ? null : {});
      }))) : null,
    inhaber ? el('section', { class: 'kasten' }, el('h2', {}, 'Übungen einlesen'),
      el('p', { class: 'leise' }, 'Vorhandene Übungen bleiben, höchstens neue Bilder kommen dazu. Lass die App offen, bis alles gespeichert ist.'),
      el('form', { onsubmit: async e => {
        e.preventDefault(); if (!datei.files[0]) { status.textContent = 'Wähle zuerst eine Datei.'; return; }
        knopf.disabled = datei.disabled = true; status.className = ''; status.textContent = 'Datei wird gelesen …';
        try {
          const vorher = bib.uebungen.length;
          const mitBildern = await einlesen(datei.files[0], t => { status.textContent = t; });
          datenSetzen(await datenHolen(bib.ich)); merken();
          status.textContent = `Fertig. ${bib.uebungen.length - vorher} neu, insgesamt ${bib.uebungen.length}. Vorlagen: ${bib.roh.trainings.filter(t => t.vorlage).length}.${mitBildern ? ` ${mitBildern} Übungen ergänzt.` : ''}`;
        } catch (f) {
          status.className = 'meldung';
          status.textContent = /^(Diese Datei|In der Datei)/.test(f.message) ? f.message : `${fehlertext(f)} Lies dieselbe Datei nochmals ein, es geht dort weiter.`;
        }
        knopf.disabled = datei.disabled = false;
      } }, el('label', { for: 'datei' }, 'Datei'), datei, knopf), status) : null,
    vereinFeld(), anmeldungFeld(), passkeyFeld(), claudeFeld(),
    el('section', { class: 'kasten' }, el('h2', {}, 'Was ist neu'), el('p', {}, standText()), el('a', { class: 'knopf zweit', href: '#neu' }, 'Änderungen ansehen')),
    el('section', { class: 'kasten' }, el('h2', {}, 'Konto'), el('p', {}, `Angemeldet als ${bib.ich.name || 'Trainer'}${inhaber ? ', Inhaber dieser App' : ''}.`),
      el('button', { type: 'button', class: 'zweit', onclick: abmelden }, 'Abmelden')));
}
