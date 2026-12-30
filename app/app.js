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

async function abmelden() {
  if (offen.size && !await speichereAlles()) return;   // zuerst sichern, sonst wäre die letzte Änderung weg
  await vergessen(); await db.auth.signOut({ scope: 'local' });
}

const angemeldet = () => localStorage.getItem(`trainer-app-${window.UMGEBUNG}`) !== null;
/* Zeigt den Stand auf dem Gerät, wenn das Netz fehlt oder zu langsam ist. */
async function ausSpeicher() {
  const g = angemeldet() ? await gemerkt() : null;
  if (!g || bib) return !!bib;
  datenSetzen(g, g.stand); seite(); return true;
}
let sitzungJetzt = null, geladen = 0, lauf = 0;
async function start(sitzung) {
  const nr = ++lauf; sitzungJetzt = sitzung;
  if (!sitzung) {
    if (angemeldet() && await ausSpeicher()) return;   // nur keine Verbindung, nicht abgemeldet
    bib = null; band(); platzEnde(); document.body.classList.remove('drin');
    filter = { ...LEER }; links.clear(); plaetze.clear(); await vergessen(); return anmeldung();
  }
  if (bib && bib.ich.id !== sitzung.user.id) bib = null;
  if (!bib) zeige(el('p', {}, 'Wird geladen …'));
  try {
    const { data: ich, error } = await db.from('personen').select('name, rolle, aktiv').eq('id', sitzung.user.id).maybeSingle();
    if (error) throw error;
    if (nr !== lauf) return;
    if (!ich || !ich.aktiv) { bib = null; band(); await vergessen(); return zeige(el('h1', {}, 'Kein Zugang'), el('p', {}, 'Diese Adresse ist nicht eingeladen oder wurde gesperrt.'), el('button', { type: 'button', onclick: abmelden }, 'Abmelden')); }
    const roh = await datenHolen({ ...ich, id: sitzung.user.id });
    if (nr !== lauf || offen.size || laeuft) return;
    const erst = !bib || bib.ohneNetz; geladen = Date.now();
    datenSetzen(roh); merken();
    if (erst || !/^#(planen|mehr)/.test(location.hash)) seite();
  } catch (e) {
    if (nr !== lauf || await ausSpeicher()) return;
    zeige(el('h1', {}, 'Trainer-App'), meldung(fehlertext(e)), el('button', { type: 'button', onclick: () => start(sitzung) }, 'Nochmals versuchen'));
  }
}
/* Zurück in der App oder wieder am Netz: neu laden, was anderswo geändert wurde. Nicht mitten im Bearbeiten. */
function auffrischen(sofort) {
  if (!sitzungJetzt || offen.size || laeuft || document.visibilityState !== 'visible' || /^#planen/.test(location.hash) && !bib?.ohneNetz) return;
  if (sofort || bib?.ohneNetz || Date.now() - geladen > 6e5) { start(sitzungJetzt); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); }
}
document.addEventListener('visibilitychange', () => auffrischen());
addEventListener('online', () => auffrischen(true));
function band() {
  const b = $('#ohnenetz'), s = bib?.ohneNetz;
  b.hidden = !s; if (s) b.textContent = `Ohne Netz. Stand vom ${new Date(s).toLocaleString('de-CH', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} Uhr.`;
}

/* Kopf jeder Seite: Zurück oder Navigation, dann der Titel. */
const kopf = (titel, zurueck, wohin) => el('header', {},
  zurueck ? el('a', { class: 'zurueck', href: zurueck }, `‹ ${wohin}`) : el('nav', { 'aria-label': 'Bereiche' },
    ...[['#', 'Trainings'], ['#uebungen', 'Übungen'], ['#mehr', 'Mehr']].map(([h, t]) => el('a', { href: h, 'aria-current': t === titel ? 'page' : null }, t))),
  el('h1', { tabindex: '-1' }, titel));

const plaetze = new Map();   // Stelle, an der man in einer Liste war
function seite() {
  if (!bib) return;
  document.body.classList.add('drin'); band();
  const [ort, a, b, c] = location.hash.slice(1).split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  if (ort !== 'platz') platzEnde();
  if (ort === 'uebungen') listeZeigen();
  else if (ort === 'uebung') uebungZeigen(a);
  else if (ort === 'mehr') mehrZeigen();
  else if (ort === 'vorlagen') vorlagenListe();
  else if (ort === 'training') trainingZeigen(a);
  else if (ort === 'platz') platz(a);
  else if (ort === 'planen' && b && bib.roh.teile.some(x => x.id === b && x.training_id === a)) {
    const liste = `#planen/${a}/${b}`;
    if (c) uebungZeigen(c, { zurueck: liste, nehmen: () => uebungNehmen(a, b, c) }); else listeZeigen({ zurueck: `#planen/${a}`, wohin: `${liste}/` });
  } else if (ort === 'planen') planen(a);
  else trainingsListe();
  scrollTo(0, /^(uebungen|vorlagen|planen|)$/.test(ort) && !c ? plaetze.get(location.hash) || 0 : 0);
}
let ortJetzt = location.hash, neueVersion = false;
addEventListener('scroll', () => { if (bib && ortJetzt === location.hash) plaetze.set(ortJetzt, scrollY); }, { passive: true });
addEventListener('hashchange', async () => { seite(); ortJetzt = location.hash; if (neueVersion && (!offen.size || await speichereAlles())) location.reload(); });
history.scrollRestoration = 'manual';

if ('serviceWorker' in navigator) {
  const hatte = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  /* Neue Version: sofort übernehmen, aber nie mitten im Planen oder auf dem Platz. */
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hatte) return; if (/^#(planen|platz|mehr)/.test(location.hash) || offen.size) neueVersion = true; else location.reload(); });
}

let zuletzt;
if (!db) zeige(el('h1', {}, 'Trainer-App'), el('p', {}, 'Die App ist noch nicht mit der Datenbank verbunden.'));
else {
  if (angemeldet()) setTimeout(ausSpeicher, navigator.onLine ? 4000 : 0);
  /* Nicht im Rückruf auf die Datenbank warten, sonst blockiert sich die Bibliothek selbst. */
  db.auth.onAuthStateChange((ereignis, sitzung) => {
    const wer = sitzung ? sitzung.user.id : null;
    if (wer === zuletzt) return;
    zuletzt = wer; setTimeout(() => start(sitzung), 0);
  });
}
