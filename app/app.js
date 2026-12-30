'use strict';
const $ = s => document.querySelector(s);
/* Baut Elemente ohne HTML-Text. Inhalte aus der Datenbank können so nie als Code laufen. */
function el(name, attribute = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(attribute)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kinder.filter(k => k != null));
  return e;
}
const zeige = (...teile) => $('#ansicht').replaceChildren(...teile.filter(t => t != null));
const meldung = text => el('p', { class: 'meldung', role: 'alert' }, text);

const konfig = window.KONFIG[window.UMGEBUNG];
$('#testband').hidden = window.UMGEBUNG !== 'test';
$('#version').textContent = `Version ${window.VERSION}`;

const db = konfig.url && window.supabase.createClient(konfig.url, konfig.schluessel, {
  auth: { storageKey: `trainer-app-${window.UMGEBUNG}` },
});

function fehlertext(e) {
  if (e.status === 429 || e.code === 'over_email_send_rate_limit') return 'Zu viele Versuche. Bitte warte eine Stunde und versuche es dann nochmals.';
  if (e.code === 'otp_expired') return 'Der Code stimmt nicht oder ist abgelaufen.';
  if (/fetch|network/i.test(e.message || '')) return 'Keine Verbindung. Bitte prüfe das Internet.';
  return 'Das hat nicht geklappt. Bitte versuche es nochmals.';
}

function anmeldung(hinweis) {
  const mail = el('input', { id: 'mail', type: 'email', autocomplete: 'email', required: true });
  const knopf = el('button', { type: 'submit' }, 'Code anfordern');
  zeige(el('h1', {}, 'Trainer-App'), hinweis ? meldung(hinweis) : null,
    el('form', { onsubmit: async ev => {
      ev.preventDefault(); knopf.disabled = true;
      const adresse = mail.value.trim().toLowerCase();
      const { error } = await db.auth.signInWithOtp({ email: adresse, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
      /* Ob es zu dieser Adresse einen Zugang gibt, verraten wir nicht. */
      if (error && !['otp_disabled', 'user_not_found', 'signup_disabled'].includes(error.code)) return anmeldung(fehlertext(error));
      codeEingabe(adresse);
    } }, el('label', { for: 'mail' }, 'E-Mail-Adresse'), mail, knopf),
    el('p', { class: 'leise' }, 'Zugang haben nur eingeladene Personen.'));
  mail.focus();
}

function codeEingabe(adresse, hinweis) {
  const code = el('input', { id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]{6,12}', required: true });
  const knopf = el('button', { type: 'submit' }, 'Anmelden');
  zeige(el('h1', {}, 'Schau in deine E-Mails'), hinweis ? meldung(hinweis) : null,
    el('p', {}, `Falls ${adresse} eingeladen ist, kommt gleich eine E-Mail. Gib den Code aus der E-Mail hier ein.`),
    el('form', { onsubmit: async ev => {
      ev.preventDefault(); knopf.disabled = true;
      const { error } = await db.auth.verifyOtp({ email: adresse, token: code.value.replace(/\D/g, ''), type: 'email' });
      if (error) codeEingabe(adresse, fehlertext(error));
    } }, el('label', { for: 'code' }, 'Code'), code, knopf),
    el('button', { class: 'text', type: 'button', onclick: () => anmeldung() }, 'Andere Adresse'));
  code.focus();
}

const abmelden = () => db.auth.signOut({ scope: 'local' });

async function start(sitzung) {
  bib = null; document.body.classList.remove('drin');
  if (!sitzung) { filter = { ...LEER }; links.clear(); listenplatz = 0; return anmeldung(); }
  const { data: ich, error } = await db.from('personen').select('name, rolle, aktiv').eq('id', sitzung.user.id).maybeSingle();
  if (error) return zeige(el('h1', {}, 'Trainer-App'), meldung(fehlertext(error)), el('button', { type: 'button', onclick: () => start(sitzung) }, 'Nochmals versuchen'));
  if (!ich || !ich.aktiv) return zeige(el('h1', {}, 'Kein Zugang'), el('p', {}, 'Diese Adresse ist nicht eingeladen oder wurde gesperrt.'), el('button', { type: 'button', onclick: abmelden }, 'Abmelden'));
  zeige(el('p', {}, 'Übungen werden geladen …'));
  try { await bibliothekLaden({ ...ich, id: sitzung.user.id }); } catch (e) {
    return zeige(el('h1', {}, 'Trainer-App'), meldung(fehlertext(e)), el('button', { type: 'button', onclick: () => start(sitzung) }, 'Nochmals versuchen'));
  }
  if (zuletzt === sitzung.user.id) seite(); else bib = null;   // inzwischen abgemeldet
}

/* Kopf jeder Seite: Zurück oder Navigation, dann der Titel. */
const kopf = (titel, zurueck) => el('header', {},
  zurueck ? el('a', { class: 'zurueck', href: zurueck }, '‹ Übungen') : el('nav', { 'aria-label': 'Bereiche' },
    ...[['#', 'Übungen'], ['#mehr', 'Mehr']].map(([h, t]) => el('a', { href: h, 'aria-current': t === titel ? 'page' : null }, t))),
  el('h1', { tabindex: '-1' }, titel));

function seite() {
  if (!bib) return;
  document.body.classList.add('drin');
  const [ort, id] = location.hash.slice(1).split('/');
  if (ort === 'uebung' && id) { let k = id; try { k = decodeURIComponent(id); } catch { /* bleibt */ } uebungZeigen(k); }
  else if (ort === 'mehr') { mehrZeigen(); scrollTo(0, 0); }
  else listeZeigen();
}
let ortJetzt = location.hash;
addEventListener('scroll', () => { if (bib && !/^#(uebung|mehr)/.test(location.hash) && ortJetzt === location.hash) listenplatz = scrollY; }, { passive: true });
addEventListener('hashchange', () => { seite(); ortJetzt = location.hash; });
history.scrollRestoration = 'manual';

let zuletzt;
if (!db) zeige(el('h1', {}, 'Trainer-App'), el('p', {}, 'Die App ist noch nicht mit der Datenbank verbunden.'));
else {
  /* Nicht im Rückruf auf die Datenbank warten, sonst blockiert sich die Bibliothek selbst. */
  db.auth.onAuthStateChange((ereignis, sitzung) => {
    const wer = sitzung ? sitzung.user.id : null;
    if (wer === zuletzt) return;
    zuletzt = wer; setTimeout(() => start(sitzung), 0);
  });
}
