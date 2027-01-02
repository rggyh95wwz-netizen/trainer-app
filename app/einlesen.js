'use strict';
/* Übungen aus einer Datei übernehmen. Nur für den Inhaber, die Datenbank prüft das nochmals.
   Aufbau der Datei: { format: 'trainer-app-uebungen-1', quellen: [], uebungen: [], vorlagen: [{ id, code, titel, …, teile: [] }], skizzen: { 'bibliothek/name.jpg': 'data:image/jpeg;base64,…' } }
   Dazu freiwillig bilder: { 'id der Übung': { vorne: ['bibliothek/clip-1.webp'], weg: [] } }: neue Bilder für bestehende Übungen, zuvorderst. Die übrigen Bilder bleiben. Mit extern: true bleibt das Video ein Link auf YouTube.
   videos: { 'id der Übung': { video, ab, bis, extern } oder null }: Video neu setzen oder wegnehmen. Ein selbst gewählter Ausschnitt desselben Videos bleibt.
   kommentare: { 'id der Übung': 'https://…' }: Video, in dem Trainer über die Übung sprechen. Ein vorhandenes bleibt.
   texte: { 'id der Übung': { titel, beschreibung, organisation, coaching, variationen } }: Texte neu setzen, zum Beispiel nach dem Zusammenlegen. Felder, die fehlen, bleiben.
   varianten: { 'id der Übung': [{ titel, spieler, tore, a, b, feld, skizzen }] }: Spielerzahl und Torart als Baukasten, siehe varianten.js.
   aufbau: { 'id der Übung': { b, h, p, e: [] } }: Hütchen, Tore und Masse für den Umbau, siehe umbau.js.
   doppelt: { 'alte id': ['id 1', 'id 2'] }: Die Übung wird aufgeteilt, im Training steht danach jede einzeln.
   doppelt: { 'alte id': 'neue id' }: Der doppelte Eintrag kommt weg. In Trainings bleibt sein Titel stehen. Trainings, Sterne, Favoriten und Notiz des Inhabers ziehen zur neuen Übung um. Die von anderen Personen nicht: nur brauchen, solange niemand sonst dabei ist.
   Sonst bleibt unverändert, was es schon gibt. Nach einem Abbruch darf man dieselbe Datei nochmals einlesen. */
const SPALTEN = ['id', 'quelle', 'titel', 'teil', 'fokus', 'gruppe', 'typ', 'spielphase', 'feld', 'beschreibung', 'organisation', 'coaching', 'variationen', 'skizzen', 'video', 'gesperrt', 'aufstellung', 'gruppe_a', 'gruppe_b'];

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
  const verwendet = new Set([...d.uebungen.flatMap(u => u.skizzen || []), ...bilder.flatMap(([, b]) => b.vorne || []), ...Object.values(d.varianten || {}).flat().flatMap(v => v.skizzen || [])]);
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
  const ok = ({ data, error }, leer) => { if (error || !leer && !data.length) throw error || new Error('nicht gespeichert'); return data; };
  const videos = Object.entries(d.videos || {}), doppelt = Object.entries(d.doppelt || {}), kommentare = Object.entries(d.kommentare || {}), texte = Object.entries(d.texte || {}), varianten = Object.entries(d.varianten || {}), aufbau = Object.entries(d.aufbau || {}), ergaenzt = new Set(bilder.map(([id]) => id)); let weg = 0;
  if (videos.length || doppelt.length || kommentare.length || texte.length || varianten.length || aufbau.length) {
    const da = new Map((await alle('uebungen', 'id, person, titel, video, video_ab, video_bis, video_extern, video_kommentar', 'id')).filter(u => !u.person).map(u => [u.id, u]));
    for (const [id, v] of videos) {
      const u = da.get(id); if (!u) continue;
      const gleich = v && videoId(v.video) && videoId(v.video) === videoId(u.video), eigener = gleich && (u.video_ab != null || u.video_bis != null);
      ok(await db.from('uebungen').update({ video: v?.video ?? null, video_ab: eigener ? u.video_ab : v?.ab ?? null, video_bis: eigener ? u.video_bis : v?.bis ?? null, video_extern: !!v?.extern }).eq('id', id).select('id'));
      if (!ergaenzt.has(id)) { ergaenzt.add(id); n++; } melde(`Videos: ${n} von ${videos.length}`);
    }
    for (const [id, link] of kommentare) {
      const u = da.get(id); if (!u || u.video_kommentar) continue;
      ok(await db.from('uebungen').update({ video_kommentar: link }).eq('id', id).select('id'));
      if (!ergaenzt.has(id)) { ergaenzt.add(id); n++; } melde('Kommentare werden gespeichert …');
    }
    let t = 0;
    for (const [id, neu] of texte) {
      if (!da.has(id)) continue;
      ok(await db.from('uebungen').update(Object.fromEntries(['titel', 'beschreibung', 'organisation', 'coaching', 'variationen'].filter(f => typeof neu[f] === 'string').map(f => [f, neu[f]]))).eq('id', id).select('id'));
      if (!ergaenzt.has(id)) { ergaenzt.add(id); n++; } melde(`Texte: ${++t} von ${texte.length}`);
    }
    for (const [id, liste] of varianten) {
      if (!da.has(id)) continue;
      ok(await db.from('uebungen').update({ varianten: liste }).eq('id', id).select('id'));
      if (!ergaenzt.has(id)) { ergaenzt.add(id); n++; } melde('Varianten werden gespeichert …');
    }
    let m = 0;
    for (const [id, a] of aufbau) {
      if (!da.has(id)) continue;
      ok(await db.from('uebungen').update({ aufbau: a }).eq('id', id).select('id'));
      if (!ergaenzt.has(id)) { ergaenzt.add(id); n++; } melde(`Aufbau: ${++m} von ${aufbau.length}`);
    }
    /* Eine Liste zerlegt die Übung: im Training steht danach jede einzeln, am gleichen Ort. */
    const weniger = doppelt.map(([alt, neu]) => [alt, ...[neu].flat()]).filter(([alt, ...neu]) => da.has(alt) && neu.length && neu.every(x => da.has(x) && x !== alt)), teile = weniger.length ? await alle('training_teile', 'id, training_id, pos, block, minuten, uebung_id', 'id') : [], benutzt = new Set(teile.map(x => x.uebung_id));
    const wertungen = new Map(doppelt.length ? (await alle('bewertungen', 'uebung_id, sterne, favorit_kinder, favorit_jugend, kommentar', 'uebung_id')).map(w => [w.uebung_id, w]) : []);
    for (const [alt, neu, ...mehr] of weniger) {
      if (mehr.length) for (const x of teile.filter(x => x.uebung_id === alt)) {
        /* Nach einem Abbruch sind die weiteren schon da. */
        if (teile.some(y => y.training_id === x.training_id && y.pos === x.pos + 1 && y.uebung_id === mehr[0])) continue;
        for (const y of teile.filter(y => y.training_id === x.training_id && y.pos > x.pos)) ok(await db.from('training_teile').update({ pos: y.pos += mehr.length }).eq('id', y.id).select('id'));
        const dazu = mehr.map((uebung_id, i) => ({ id: neueId(), training_id: x.training_id, pos: x.pos + 1 + i, block: x.block, minuten: 0, uebung_id }));
        ok(await db.from('training_teile').insert(dazu), true); teile.push(...dazu);
      }
      if (benutzt.has(alt)) {
        if (!mehr.length) ok(await db.from('training_teile').update({ titel: da.get(alt).titel }).eq('uebung_id', alt).eq('titel', '').select('id'), true);
        ok(await db.from('training_teile').update({ uebung_id: neu }).eq('uebung_id', alt).select('id'), true);
      }
      const a = wertungen.get(alt), b = wertungen.get(neu);
      if (a) {
        const w = { uebung_id: neu, sterne: b?.sterne ?? a.sterne, favorit_kinder: !!(a.favorit_kinder || b?.favorit_kinder), favorit_jugend: !!(a.favorit_jugend || b?.favorit_jugend), kommentar: [...new Set([b?.kommentar, a.kommentar].filter(Boolean))].join('\n') };
        ok(await db.from('bewertungen').upsert({ person: bib.ich.id, ...w }, { onConflict: 'person,uebung_id' }), true); wertungen.set(neu, w);
      }
    }
    /* Erst löschen, wenn alles umgezogen ist. */
    for (let i = 0; i < weniger.length; i += 50) {
      weg += ok(await db.from('uebungen').delete().in('id', weniger.slice(i, i + 50).map(([alt]) => alt)).select('id')).length; melde(`Doppelte: ${weg} von ${weniger.length}`);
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
  return { n, weg };
}

function mehrZeigen() {
  const status = el('p', { role: 'status' });
  const datei = el('input', { id: 'datei', type: 'file', accept: '.json,application/json' });
  const knopf = el('button', { type: 'submit' }, 'Einlesen');
  const inhaber = bib.ich.rolle === 'inhaber';
  zeige(kopf('Mehr'), bib.uebungen.some(u => istGrundsatz(u) || istPrinzip(u)) ? el('a', { class: 'karte einfach', href: '#grundsaetze' }, icon('herz'), el('span', { class: 'text' }, el('strong', {}, 'Grundsätze'), el('span', { class: 'leise' }, 'Wie wir spielen, trainieren und verteidigen')), icon('rechts')) : null, teamsFeld(),
    inhaber && bib.quellen.size ? el('section', { class: 'kasten' }, el('h2', {}, 'Quellen sperren'),
      el('p', { class: 'leise' }, 'Gesperrte Quellen siehst nur du. Das zählt, sobald du jemanden einlädst.'),
      ...[...bib.quellen.values()].map(q => schalter(q.name, q.gesperrt, async an => {
        const { data, error } = await db.from('quellen').update({ gesperrt: an }).eq('id', q.id).select('id');
        if (!error && data.length) q.gesperrt = an;
        return error || (data.length ? null : {});
      }))) : null,
    inhaber ? el('section', { class: 'kasten' }, el('h2', {}, 'Übungen einlesen'),
      el('p', { class: 'leise' }, 'Vorhandene Übungen bleiben. Je nach Datei kommen Bilder und Videos dazu, und doppelte Einträge werden zusammengelegt. Lass die App offen, bis alles gespeichert ist.'),
      el('form', { onsubmit: async e => {
        e.preventDefault(); if (!datei.files[0]) { status.textContent = 'Wähle zuerst eine Datei.'; return; }
        knopf.disabled = datei.disabled = true; status.className = ''; status.textContent = 'Datei wird gelesen …';
        try {
          const vorher = new Set(bib.uebungen.map(u => u.id));
          const { n, weg } = await einlesen(datei.files[0], t => { status.textContent = t; });
          datenSetzen(await datenHolen(bib.ich)); merken();
          status.textContent = `Fertig. ${bib.uebungen.filter(u => !vorher.has(u.id)).length} neu, insgesamt ${bib.uebungen.length}. Vorlagen: ${bib.roh.trainings.filter(t => t.vorlage).length}.${n ? ` ${n} Übungen ergänzt.` : ''}${weg ? ` ${weg} doppelte entfernt.` : ''}`;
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
