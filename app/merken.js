'use strict';
/* Merken auf dem Platz: kurze Notizen und Bilder zum laufenden Training, für die Nachbearbeitung.
   Ohne Netz bleiben sie auf dem Gerät und gehen später von selbst hinaus. */
const MERKEN = [['Feld grösser', 'groesser'], ['Feld kleiner', 'kleiner'], ['Zu schwer', 'hoch'], ['Zu leicht', 'runter'], ['Mehr Bälle', 'ball'], ['Kommt gut an', 'herz']];
const wartend = new Map();   // id → { zeile, blob }, noch nicht in der Datenbank
let sendet = null, sendeUhr;
const notizenVon = id => bib.roh.notizen.filter(n => n.training_id === id).sort((a, b) => a.erstellt.localeCompare(b.erstellt));
const notizAblage = async (zeile, blob) => versuche(async c => { if (blob) await c.put(ablage(`notizbild/${zeile.id}`), new Response(blob)); await c.put(ablage(`notiz/${zeile.id}`), new Response(JSON.stringify(zeile))); });
const notizAblageWeg = id => versuche(async c => { await c.delete(ablage(`notiz/${id}`)); await c.delete(ablage(`notizbild/${id}`)); });

/* Was noch wartet, gehört zum Stand dazu, auch nach einem Neustart ohne Netz. */
async function notizenDazu(roh) {
  await versuche(async c => { for (const r of await c.keys()) { const id = r.url.startsWith(ablage('notiz/')) && r.url.split('/').pop(); if (!id || wartend.has(id)) continue; const zeile = await (await c.match(r)).json(); wartend.set(id, { zeile, blob: zeile.bild ? await (await c.match(ablage(`notizbild/${id}`)))?.blob() : null }); } });
  roh.notizen ||= [];
  for (const { zeile, blob } of wartend.values()) if (zeile.person === roh.ich.id) { if (!roh.notizen.some(n => n.id === zeile.id)) roh.notizen.push(zeile); if (blob && !bilderLokal.has(zeile.bild)) bilderLokal.set(zeile.bild, URL.createObjectURL(blob)); }
  return roh;
}
function notizenSenden() {
  clearTimeout(sendeUhr);
  return sendet ||= (async () => {
    for (const [id, { zeile, blob }] of [...wartend]) {
      if (!wartend.has(id)) continue;
      if (!trainingVon(zeile.training_id)) { wartend.delete(id); await notizAblageWeg(id); continue; }   // Training inzwischen gelöscht
      if (blob) { const { error } = await db.storage.from('skizzen').upload(zeile.bild, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error && !/exist|duplicate/i.test(error.message || '')) return false; }
      let { error } = await db.from('platz_notizen').insert(zeile);
      if (error?.code === '23503' && zeile.uebung_id) { zeile.uebung_id = null; ({ error } = await db.from('platz_notizen').insert(zeile)); }   // Übung inzwischen gelöscht
      if (error && error.code !== '23505') return false;
      wartend.delete(id); await notizAblageWeg(id);
    }
    return true;
  })().catch(() => false).finally(() => { sendet = null; if (bib && wartend.size) sendeUhr = setTimeout(notizenSenden, 20000); else if (bib) merken(); });
}
addEventListener('online', () => { if (bib && wartend.size) notizenSenden(); });

/* Ein laufendes Laden kennt die neue Notiz noch nicht und würde sie aus der Ansicht werfen: «lauf» bricht es ab. */
async function notizMerken(training_id, { uebung_id = null, teil = '' }, text, blob = null) {
  const id = neueId(), zeile = { id, person: bib.ich.id, training_id, uebung_id, teil: teil.slice(0, 300), text: text.slice(0, 2000), bild: blob ? `${bib.ich.id}/platz-${id}.jpg` : null, erstellt: new Date().toISOString() };
  if (blob) bilderLokal.set(zeile.bild, URL.createObjectURL(blob));
  lauf++; bib.roh.notizen.push(zeile); wartend.set(id, { zeile, blob }); notizHinweis(zeile); merken();
  await notizAblage(zeile, blob); notizenSenden();
}
async function notizWeg(n) {
  lauf++; bib.roh.notizen = bib.roh.notizen.filter(x => x.id !== n.id); merken();
  await sendet; const nieGesendet = wartend.delete(n.id); await notizAblageWeg(n.id);
  const { error } = nieGesendet ? {} : await db.from('platz_notizen').delete().eq('id', n.id);
  if (error) { bib?.roh.notizen.push(n); return error; }
  if (n.bild) await db.storage.from('skizzen').remove([n.bild]).catch(() => {});
}
/* Das Training ist gelöscht. Die Zeilen sind damit weg, die Bilder noch nicht. */
function notizenAufraeumen(training_id) {
  const weg = notizenVon(training_id), bilder = weg.map(n => n.bild).filter(Boolean); bib.roh.notizen = bib.roh.notizen.filter(n => n.training_id !== training_id);
  for (const n of weg) if (wartend.delete(n.id)) notizAblageWeg(n.id);
  if (bilder.length) db.storage.from('skizzen').remove(bilder).catch(() => {});
}

/* Kurz bestätigen, mit Zurücknehmen. */
let notizUhr;
function notizHinweis(n) {
  document.querySelector('.merkhinweis')?.remove(); clearTimeout(notizUhr);
  const h = el('div', { class: 'merkhinweis', role: 'status' }, icon('haken'), el('span', {}, `Notiert: ${n.text || 'Bild'}`), el('button', { type: 'button', onclick: async () => { h.remove(); if (await notizWeg(n)) ladeHinweis('Das hat nicht geklappt. Die Notiz ist noch da.', 4000); } }, 'Zurücknehmen'));
  document.body.append(h); notizUhr = setTimeout(() => h.remove(), 5000);
}

/* Das Blatt hinter dem Plus auf dem Platz. wo() sagt, welche Übung gerade zu sehen ist. Es hängt am Body, damit es einen Wechsel des Teils übersteht. */
function merkBlatt(id, wo) {
  const t = trainingVon(id), ort = wo(), eigen = !t.vorlage && meins(t), d = el('dialog', { class: 'auswahl merkblatt', 'aria-label': 'Merken und mehr', onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } });
  const merke = (text, blob) => { d.close(); notizMerken(id, ort, text, blob); }, taste = (name, zeichen, tun, klasse) => el('button', { type: 'button', class: klasse, onclick: tun }, icon(zeichen), el('span', {}, name));
  const status = el('p', { class: 'meldung', role: 'status' }), datei = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, 'aria-label': 'Bild vom Aufbau', onchange: async () => {
    const f = datei.files[0]; if (!f) return; status.textContent = '';
    try { merke('', await alsJpeg(f)); } catch { datei.value = ''; status.textContent = 'Dieses Bild kann die App nicht lesen.'; }
  } });
  const text = el('textarea', { rows: 2, maxlength: 2000, 'aria-label': 'Notiz', placeholder: 'Schreiben oder diktieren, ohne Namen' }), feld = el('form', { class: 'merkfeld', hidden: true, onsubmit: e => { e.preventDefault(); if (text.value.trim()) merke(text.value.trim()); } }, text, el('button', { type: 'submit' }, 'Sichern'));
  const schliessen = el('button', { type: 'button', class: 'rund', 'aria-label': 'Schliessen', onclick: () => d.close() }, icon('zu')), werkzeuge = werkzeugeFuer();
  d.append(el('div', { class: 'auswahl-innen' }, el('div', { class: 'zeile auswahl-kopf' }, el('h2', { class: 'gross' }, eigen ? 'Merken' : 'Spielen und üben'), schliessen),
    ...(eigen ? [ort.teil ? el('p', { class: 'leise' }, `Zu: ${ort.teil}`) : '', el('div', { class: 'tasten' }, ...MERKEN.map(([n, z]) => taste(n, z, () => merke(n))), taste('Notiz', 'stift', () => { feld.hidden = false; text.focus(); }, 'betont'), taste('Bild', 'kamera', () => datei.click(), 'betont')), feld, datei, status, el('h2', { class: 'gross' }, 'Spielen und üben')] : []),
    el('div', { class: 'tasten' }, ...werkzeuge.map(([n, z, auf]) => taste(n, z, () => { d.close(); auf(id, eigen ? text => notizMerken(id, ort, text) : null); })))));
  document.body.append(d); d.showModal();
}

/* Liste beim Training und im Rückblick. */
function notizenFeld(t) {
  const liste = notizenVon(t.id); if (!liste.length) return null;
  const status = el('p', { class: 'meldung', role: 'status' }), bilder = [];
  const feld = el('section', { class: 'kasten platznotizen' }, el('h2', {}, 'Notizen vom Platz'), ...liste.map(n => {
    const b = n.bild ? skizze(n.bild, `Bild vom Platz${n.teil ? `, ${n.teil}` : ''}`) : null; if (b) bilder.push(b);
    const e = el('div', { class: 'platznotizzeile' }, el('div', {}, el('span', { class: 'leise' }, [new Date(n.erstellt).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }), n.teil].filter(Boolean).join(' · ')), n.text ? el('p', { class: 'absatz' }, n.text) : null, b),
      el('button', { type: 'button', class: 'rund', 'aria-label': `Löschen: ${n.text || 'Bild'}`, onclick: async k => { const knopf = k.currentTarget; if (!knopf.classList.contains('sicher')) { knopf.classList.add('sicher'); knopf.setAttribute('aria-label', 'Wirklich löschen?'); status.textContent = 'Nochmals tippen zum Löschen.'; return; } knopf.disabled = true; const f = await notizWeg(n); status.textContent = f ? fehlertext(f) : ''; if (f) knopf.disabled = false; else if (e.parentElement.querySelectorAll('.platznotizzeile').length > 1) e.remove(); else feld.remove(); } }, icon('zu')));
    return e;
  }), status);
  skizzenZeigen(bilder); return feld;
}
/* Bei der Übung: was du bei früheren Trainings dazu notiert hast, das Neuste zuerst. */
function notizenZurUebung(u) {
  const l = bib.roh.notizen.filter(n => n.uebung_id === u.id && n.text).sort((a, b) => b.erstellt.localeCompare(a.erstellt)).slice(0, 5);
  return l.length ? el('section', {}, el('h2', {}, 'Deine Notizen vom Platz'), el('ul', {}, ...l.map(n => el('li', {}, `${datumKurz(tagText(new Date(n.erstellt)))}: ${n.text}`)))) : null;
}
