'use strict';
/* Claude: Zugriff erlauben, verbundene Apps entfernen, Änderungen von Claude annehmen oder zurücknehmen.
   Erlaubt wird nur die Claude-App. Was sie darf, steht in supabase/migrations/0007_claude.sql. */
const CLAUDE = ['claude.ai', 'claude.com'], ANFRAGE = `trainer-${window.UMGEBUNG}-anfrage`;
/* Die Anmeldung schickt Claude mit einer Nummer hierher. Sie übersteht das Anmelden, aber nicht das Schliessen. */
(() => {
  const nr = new URLSearchParams(location.search).get('authorization_id'); if (!nr) return;
  try { sessionStorage.setItem(ANFRAGE, nr); } catch { /* dann ohne */ }
  history.replaceState(null, '', location.pathname + location.hash);
})();
const anfrageOffen = () => { try { return sessionStorage.getItem(ANFRAGE); } catch { return null; } };
const anfrageWeg = () => { try { sessionStorage.removeItem(ANFRAGE); } catch { /* nichts da */ } };
const istClaude = adresse => { try { const u = new URL(adresse); return u.protocol === 'https:' && CLAUDE.includes(u.hostname); } catch { return false; } };

async function freigabeZeigen() {
  const nr = anfrageOffen(), zurueck = () => { anfrageWeg(); location.hash = ''; seite(); };
  document.body.className = 'drin'; $('#leiste').hidden = true; zeige(el('p', {}, 'Wird geladen …'));
  const schluss = text => zeige(el('h1', {}, 'Claude verbinden'), meldung(text), el('button', { type: 'button', onclick: zurueck }, 'Zur App'));
  const { data, error } = await db.auth.oauth.getAuthorizationDetails(nr);
  if (error) return schluss(/fetch|network/i.test(error.message || '') ? fehlertext(error) : 'Diese Anfrage ist abgelaufen. Starte das Verbinden in Claude nochmals.');
  /* Schon einmal erlaubt: gleich weiter. */
  if (!data.authorization_id) { if (!istClaude(data.redirect_url)) return schluss('Diese Anfrage kommt nicht von Claude. Die App hat sie abgelehnt.'); anfrageWeg(); return location.assign(data.redirect_url); }
  if (!istClaude(data.redirect_uri)) { db.auth.oauth.denyAuthorization(nr, { skipBrowserRedirect: true }); return schluss('Diese Anfrage kommt nicht von Claude. Die App hat sie abgelehnt.'); }
  const status = el('p', { role: 'status', class: 'meldung' });
  const antworten = ja => async e => {
    e.target.disabled = true; status.textContent = '';
    const { data: d, error: f } = await db.auth.oauth[ja ? 'approveAuthorization' : 'denyAuthorization'](nr, { skipBrowserRedirect: true });
    if (f || !istClaude(d.redirect_url)) { e.target.disabled = false; status.textContent = fehlertext(f || {}); return; }
    anfrageWeg(); location.assign(d.redirect_url);
  };
  zeige(el('h1', { tabindex: '-1' }, 'Claude verbinden'), el('p', { class: 'leise' }, `${data.client?.name || 'Claude'} · ${new URL(data.redirect_uri).hostname}`),
    el('section', { class: 'kasten' }, el('h2', {}, 'Claude darf'), el('ul', {}, ...['Übungen, Trainings und Vorlagen lesen', 'Trainingszeiten deiner Teams lesen', 'sehen, wer ins Training kommt, nur mit Vornamen (falls unter «Mehr» verbunden)', 'Trainings anlegen und ändern', 'neue eigene Übungen anlegen'].map(t => el('li', {}, t)))),
    el('section', { class: 'kasten' }, el('h2', {}, 'Claude darf nicht'), el('ul', {}, ...['etwas löschen', 'Notizen und Rückblicke sehen', 'Personen einladen oder sperren'].map(t => el('li', {}, t)))),
    el('p', {}, 'Jede Änderung von Claude kannst du in der App zurücknehmen. Unter «Mehr» trennst du Claude wieder.'),
    el('div', { class: 'stapel' }, el('button', { type: 'button', class: 'riesig', onclick: antworten(true) }, 'Erlauben'), el('button', { type: 'button', class: 'zweit', onclick: antworten(false) }, 'Ablehnen')), status);
  $('#ansicht h1').focus({ preventScroll: true });
}

/* Unter «Mehr»: erscheint erst, wenn etwas verbunden ist. */
function claudeFeld() {
  const feld = el('section', { class: 'kasten', hidden: true }); if (!darfAendern()) return feld;
  const laden = async () => {
    const { data, error } = await db.auth.oauth.listGrants(); if (error || !Array.isArray(data)) return;
    feld.hidden = !data.length; feld.replaceChildren(el('h2', {}, 'Mit Claude verbunden'), ...data.map(g => el('div', { class: 'passkey' }, el('p', {}, g.client?.name || 'Claude', el('br'), el('span', { class: 'leise' }, g.granted_at ? `seit ${new Date(g.granted_at).toLocaleDateString('de-CH')}` : '')),
      el('div', {}, loeschKnopf('Trennen', async () => { const { error: f } = await db.auth.oauth.revokeGrant({ clientId: g.client.id }); if (f) { status.textContent = fehlertext(f); return; } await laden(); }, 'Wirklich trennen?')))), status);
  };
  const status = el('p', { role: 'status', class: 'meldung' }); laden(); return feld;
}

/* Öffnet Claude mit einer fertigen Frage. Nur der Tag steht im Link, keine Inhalte und keine Namen. */
const claudeLink = (tag, aendern) => `https://claude.ai/new?q=${encodeURIComponent(`${aendern ? 'Ändere' : 'Plane'} mit mir das Training vom ${datumLang(tag)} ${tag.slice(0, 4)} in der Trainer-App. Lies zuerst dort nach, welche Teams, Zeiten und Trainings ich habe. Frag mich danach nur, was dort nicht steht, zum Beispiel ${aendern ? 'was anders sein soll' : 'das Thema'}.`)}`;

/* Hinweis beim Training, bis man die Änderung annimmt. */
function claudeHinweis(t, danach) {
  if (!t.aus_claude || !meins(t) || !darfAendern()) return null;
  const status = el('p', { role: 'status', class: 'meldung' });
  const zurueck = async e => {
    e.target.disabled = true; if (offen.size && !await speichereAlles()) { e.target.disabled = false; return; }
    const { error } = await db.rpc('training_zurueck', { kennung: t.id });
    if (error) { e.target.disabled = false; status.textContent = fehlertext(error); return; }
    datenSetzen(await datenHolen(bib.ich)); merken(); bau = { id: null }; danach();
  };
  return el('section', { class: 'kasten claude' }, el('p', {}, el('strong', {}, t.vorher_id ? 'Von Claude geändert' : 'Von Claude angelegt'), ` am ${new Date(t.aus_claude).toLocaleString('de-CH', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`),
    el('div', { class: 'paar' }, el('button', { type: 'button', onclick: () => { aendere('trainings', t, { aus_claude: null, vorher: null }); delete t.vorher; t.vorher_id = null; danach(); } }, 'Passt so'),
      t.vorher_id ? el('button', { type: 'button', class: 'zweit', onclick: zurueck }, 'Zurücknehmen') : null), status);
}
