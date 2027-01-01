'use strict';
/* Übungen erfassen und ändern. Gespeichert wird wie beim Planen: kurz nach jeder Änderung, ohne Knopf.
   Eigene Übungen ändert jede Person selbst, die Bibliothek nur der Inhaber. Die Datenbank prüft das nochmals. */
const darfUebung = u => darfAendern() && (u.person === bib.ich.id || !u.person && bib.ich.rolle === 'inhaber');
const neueUebungLink = auswahl => auswahl || !darfAendern() ? null : el('p', {}, el('a', { class: 'knopf', href: '#erfassen' }, icon('plus'), 'Neue Übung'));
const leereUebung = mehr => ({ id: neueId(), person: bib.ich.id, quelle: null, titel: '', teil: null, fokus: null, gruppe: null, typ: null, spielphase: null, feld: null, beschreibung: '', organisation: '', coaching: '', variationen: '', skizzen: [], video: null, gesperrt: false, aufstellung: null, gruppe_a: null, gruppe_b: null, material: '', ...mehr });

async function uebungAnlegen(u) {
  const { error } = await db.from('uebungen').insert(u);
  if (error) return error;
  bib.uebungen.push(u); bib.nachId.set(u.id, u); suchbar(u); merken(); return null;
}
/* Unten auf der Seite einer Übung. */
function aendernFeld(u) {
  if (!darfAendern()) return null;
  const status = el('p', { role: 'status', class: 'meldung' });
  return el('section', {}, el('div', { class: 'paar' }, darfUebung(u) ? el('a', { class: 'knopf', href: `#erfassen/${encodeURIComponent(u.id)}` }, 'Übung ändern') : null,
    el('button', { type: 'button', class: 'zweit', onclick: async e => {
      e.target.disabled = true;
      const k = leereUebung({ ...u, id: neueId(), person: bib.ich.id, quelle: null, gesperrt: false, titel: `${u.titel.slice(0, 190)} (Kopie)` }), fehler = await uebungAnlegen(k);
      if (fehler) { e.target.disabled = false; status.textContent = fehlertext(fehler); return; }
      location.hash = `erfassen/${k.id}`;
    } }, 'Als eigene kopieren')), status);
}

const teilWahl = (wert, tun) => { const s = el('select', { onchange: () => tun(s.value || null) }, el('option', { value: '' }, 'Noch offen'), ...Object.entries(TEILE).map(([k, n]) => el('option', { value: k, selected: k === wert }, n))); return s; };
function neueUebung() {
  let teil = null;
  const titel = el('input', { type: 'text', maxlength: 200, autocomplete: 'off', required: true }), status = el('p', { role: 'status', class: 'meldung' }), knopf = el('button', { type: 'submit', class: 'riesig' }, 'Weiter');
  zeige(kopf('Neue Übung', '#uebungen', 'Übungen'), el('form', { class: 'felder', onsubmit: async e => {
    e.preventDefault(); if (!titel.value.trim()) return titel.focus();
    knopf.disabled = true; const u = leereUebung({ titel: titel.value.trim(), teil }), fehler = await uebungAnlegen(u);
    if (fehler) { knopf.disabled = false; status.textContent = fehlertext(fehler); return; }
    location.replace(`#erfassen/${u.id}`);   // «Zurück» soll nicht wieder zum leeren Formular führen
  } }, beschriftet('e-titel', 'Titel', titel), beschriftet('e-teil', 'Für welchen Teil', teilWahl(null, t => { teil = t; })), knopf, status));
  titel.focus();
}

function erfassen(id) {
  if (!darfAendern()) return zeige(kopf('Übung', id ? `#uebung/${encodeURIComponent(id)}` : '#uebungen', id ? 'Übung' : 'Übungen'), el('p', {}, 'Ohne Netz kannst du Übungen nur ansehen.'));
  if (!id) return neueUebung();
  const u = bib.nachId.get(id);
  if (!u || !darfUebung(u)) return zeige(kopf('Übung', '#uebungen', 'Übungen'), el('p', {}, 'Diese Übung kannst du nicht ändern.'));
  const vorher = { ...u }, titel = el('h1', { tabindex: '-1' }, u.titel), oben = kopf('', `#uebung/${encodeURIComponent(id)}`, 'Übung'); oben.querySelector('h1').replaceWith(titel);
  const setze = felder => { aendere('uebungen', u, felder); suchbar(u); titel.textContent = u.titel; zurueck.hidden = false; };
  const zurueck = el('button', { type: 'button', class: 'text', hidden: true, onclick: () => {
    const felder = Object.fromEntries(Object.keys(vorher).filter(f => !['skizzen', 'person', 'gesperrt'].includes(f) && u[f] !== vorher[f]).map(f => [f, vorher[f]]));
    if (Object.keys(felder).length) aendere('uebungen', u, felder); suchbar(u); erfassen(id); $('#ansicht h1').focus({ preventScroll: true });
  } }, 'Änderungen zurücknehmen');
  const zeile = (feld, name, mehr = {}) => { const f = el('input', { type: 'text', maxlength: 200, autocomplete: 'off', oninput: () => setze({ [feld]: f.value.trim() || null }), ...mehr }); f.value = u[feld] ?? ''; return beschriftet(`e-${feld}`, name, f); };
  const text = (feld, name, tipp) => { const f = el('textarea', { rows: 4, maxlength: 8000, placeholder: tipp, oninput: () => setze({ [feld]: f.value }) }); f.value = u[feld]; return beschriftet(`e-${feld}`, name, f); };
  const name = el('input', { type: 'text', maxlength: 200, autocomplete: 'off', oninput: () => { const t = name.value.trim(); hinweis.textContent = t ? '' : 'Ohne Titel bleibt der alte stehen.'; if (t) setze({ titel: t }); } }); name.value = u.titel;
  const hinweis = el('p', { class: 'meldung', role: 'status' }), videoHinweis = el('p', { class: 'meldung', role: 'status' });
  const video = el('input', { type: 'url', maxlength: 500, autocomplete: 'off', placeholder: 'https://…', oninput: () => {
    const v = video.value.trim(), gut = !v || /^https:\/\/\S+$/.test(v); videoHinweis.textContent = gut ? '' : 'Der Link muss mit https:// beginnen.'; if (gut) setze({ video: v || null, ...(videoId(v) !== videoId(u.video) ? { video_ab: null, video_bis: null, video_extern: false } : {}) });
  } }); video.value = u.video ?? '';
  const kommentarHinweis = el('p', { class: 'meldung', role: 'status' }), kommentar = el('input', { type: 'url', maxlength: 500, autocomplete: 'off', placeholder: 'https://…', oninput: () => {
    const v = kommentar.value.trim(), gut = !v || /^https:\/\/\S+$/.test(v); kommentarHinweis.textContent = gut ? '' : 'Der Link muss mit https:// beginnen.'; if (gut) setze({ video_kommentar: v || null });
  } }); kommentar.value = u.video_kommentar ?? '';
  const fokus = el('div', { class: 'viere', role: 'group', 'aria-label': 'Fokus' }, ...Object.entries(FOKUS).map(([k, n]) => el('button', { type: 'button', class: 'wahl', 'data-k': k, 'aria-pressed': String(u.fokus === k), onclick: () => {
    setze({ fokus: u.fokus === k ? null : k }); for (const b of fokus.children) b.setAttribute('aria-pressed', String(b.dataset.k === u.fokus));
  } }, n)));
  zeige(oben, el('div', { class: 'zeile' }, speicherStatus(), zurueck), el('div', { class: 'felder' },
    beschriftet('e-titel', 'Titel', name), hinweis,
    el('div', { class: 'paar' }, beschriftet('e-teil', 'Für welchen Teil', teilWahl(u.teil, teil => setze({ teil }))), zeile('feld', 'Feldgrösse', { placeholder: '20 × 15 m' })),
    el('div', {}, el('span', { class: 'beschriftung' }, 'Fokus'), fokus), skizzenFeld(u), tafelFeld(u, setze),
    text('beschreibung', 'Ablauf'), text('organisation', 'Organisation', 'Gruppen, Feld, Material'), text('coaching', 'Coaching', 'Ein Punkt pro Zeile, das Wichtigste zuerst'), text('variationen', 'Variationen'),
    beschriftet('e-video', 'Video der Übung (Link)', video), videoHinweis, beschriftet('e-kommentar', 'Video mit Kommentar der Trainer (Link)', kommentar), kommentarHinweis,
    el('details', {}, el('summary', {}, 'Weitere Angaben'), zeile('gruppe', 'Gruppe'), zeile('spielphase', 'Spielphase'))),
  bib.ich.rolle === 'inhaber' && !u.quelle ? el('section', { class: 'kasten' }, schalter('In der Bibliothek, sichtbar für alle Eingeladenen', !u.person, async an => {
    const person = an ? null : bib.ich.id, { data, error } = await db.from('uebungen').update({ person }).eq('id', id).select('id');
    if (!error && data.length) { u.person = person; suchbar(u); merken(); }
    return error || (data.length ? null : {});
  })) : null, loeschFeld(u));
}

/* Löschen entfernt die Übung überall. In Trainings bleibt der Titel stehen. */
function loeschFeld(u) {
  const teile = bib.roh.teile.filter(x => x.uebung_id === u.id), n = new Set(teile.map(x => x.training_id)).size, status = el('p', { role: 'status', class: 'meldung' });
  return el('section', { class: 'kasten' }, el('h2', {}, 'Löschen'), n ? el('p', { class: 'leise' }, `Die Übung steht in ${n} ${n === 1 ? 'Training oder Vorlage' : 'Trainings oder Vorlagen'}. Dort bleibt nur der Titel.`) : null,
    loeschKnopf('Übung löschen', async () => {
      for (const x of teile) if (!x.titel && meins(trainingVon(x.training_id))) aendere('training_teile', x, { titel: u.titel });
      if (offen.size && !await speichereAlles()) return;
      const { data, error } = await db.from('uebungen').delete().eq('id', u.id).select('id');
      if (error || !data.length) { status.textContent = fehlertext(error || {}); return; }
      bib.roh.uebungen = bib.uebungen = bib.uebungen.filter(x => x !== u); bib.nachId.delete(u.id); bib.such.delete(u.id); bib.wertung.delete(u.id);
      bib.roh.wertung = bib.roh.wertung.filter(w => w.uebung_id !== u.id); teile.forEach(x => { x.uebung_id = null; }); merken();
      await dateienWeg(u, u.skizzen); location.hash = 'uebungen';
    }), status);
}
/* Dateien der Bibliothek bleiben liegen, denn jemand kann die Übung kopiert haben. Eigene Bilder verschwinden ganz. */
async function dateienWeg(u, pfade) {
  const weg = u.person ? pfade.filter(p => !bib.uebungen.some(x => x !== u && x.skizzen.includes(p))) : [];
  if (weg.length) await db.storage.from('skizzen').remove(weg).catch(() => {});
}

/* Verkleinert jedes Bild und macht ein JPEG daraus. Ort und Gerät aus dem Foto fallen dabei weg. */
async function alsJpeg(datei) {
  const adresse = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.src = adresse; await b.decode();
    const mass = Math.min(1, 1600 / Math.max(b.naturalWidth, b.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(b.naturalWidth * mass); c.height = Math.round(b.naturalHeight * mass);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
    return await new Promise((gut, schlecht) => { c.toBlob(x => x ? gut(x) : schlecht(new Error('Bild')), 'image/jpeg', .85); });
  } finally { URL.revokeObjectURL(adresse); }
}
function skizzenFeld(u) {
  const liste = el('div', { class: 'skizzen' }), status = el('p', { class: 'leise', role: 'status' });
  const speichern = async skizzen => {
    const { data, error } = await db.from('uebungen').update({ skizzen }).eq('id', u.id).select('id');
    if (error || !data.length) return error || {};
    u.skizzen = skizzen; merken(); return null;
  };
  const malen = () => {
    const bilder = u.skizzen.map((p, i) => skizze(p, `Skizze ${i + 1}`));
    liste.replaceChildren(...bilder.map((b, i) => el('div', {}, b, loeschKnopf(u.skizzen.length > 1 ? `Skizze ${i + 1} entfernen` : 'Skizze entfernen', async () => {
      const pfad = u.skizzen[i], fehler = await speichern(u.skizzen.filter((_, j) => j !== i));
      if (fehler) { status.textContent = fehlertext(fehler); return; }
      await dateienWeg(u, [pfad]); status.textContent = 'Skizze entfernt.'; malen();
    }))));
    skizzenZeigen(bilder);
  };
  const datei = el('input', { type: 'file', accept: 'image/*', onchange: async () => {
    const d = datei.files[0]; if (!d) return;
    datei.disabled = true; status.textContent = 'Wird geladen …';
    try {
      const blob = await alsJpeg(d).catch(() => { throw new Error('Bildformat'); });
      /* Der Inhaber legt alles im Ordner der Bibliothek ab. So kann er eine Übung später freigeben, ohne Dateien zu verschieben. */
      const pfad = `${bib.ich.rolle === 'inhaber' ? 'bibliothek' : bib.ich.id}/${neueId()}.jpg`;
      const { error } = await db.storage.from('skizzen').upload(pfad, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
      const fehler = await speichern([...u.skizzen, pfad]); if (fehler) { await db.storage.from('skizzen').remove([pfad]); throw fehler; }
      status.textContent = 'Skizze gespeichert.'; malen();
    } catch (f) { status.textContent = f.message === 'Bildformat' ? 'Dieses Bild kann die App nicht lesen. Versuche es mit JPG oder PNG.' : fehlertext(f); }
    datei.disabled = false; datei.value = '';
  } });
  malen(); return el('div', {}, liste, beschriftet('e-skizze', 'Skizze oder Foto hinzufügen', datei), status);
}
