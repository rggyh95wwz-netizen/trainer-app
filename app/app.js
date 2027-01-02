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
/* Zeichen aus einfachen Strichen. Gezeichnet, nicht als Text, damit sie überall gleich aussehen. */
const ZEICHEN = { links: 'M15 5l-7 7 7 7', rechts: 'M9 5l7 7-7 7', zu: 'M6 6l12 12M18 6L6 18', hoch: 'M12 19V5M6 11l6-6 6 6', runter: 'M12 5v14M6 13l6 6 6-6', plus: 'M12 5v14M5 12h14', spielen: 'M8 5l11 7-11 7z', minus: 'M5 12h14', haken: 'M5 12l5 5 9-10',
  pause: 'M9 6v12M15 6v12', laden: 'M20 11a8 8 0 1 0-2.300 6.300M20 4v7h-7', kalender: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4', feld: 'M3 5h18v14H3zM12 5v14M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0', mehr: 'M5 7h14M5 12h14M5 17h14', sonne: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', zurueck: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  groesser: 'M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6', kleiner: 'M10 4v6H4M14 20v-6h6M10 10L4 4M14 14l6 6', ball: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8l4 3-1.5 4.5h-5L8 11z', herz: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10', stift: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3M5 11a7 7 0 0 0 14 0M12 18v3', kamera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',
  match: 'M4 5h16v14H4zM12 5v14M7 10v4M17 10v4', stoppuhr: 'M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 10v4l3 2M9 2h6', rufen: 'M4 10v4h3l7 4V6l-7 4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11', hantel: 'M3 9v6M6 6v12M6 12h12M18 6v12M21 9v6' };
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ZEICHEN[name]); s.append(p); return s;
}
const themaKnopf = () => el('button', { type: 'button', class: 'rund', 'aria-label': 'Hell oder dunkel', onclick: themaWechseln }, icon('sonne'));
const ladeKnopf = () => el('button', { type: 'button', class: 'rund', 'aria-label': 'Daten neu laden', onclick: () => neuLaden() }, icon('laden'));
const zeige = (...teile) => $('#ansicht').replaceChildren(...teile.filter(t => t != null));
const meldung = text => el('p', { class: 'meldung', role: 'alert' }, text);

const konfig = window.KONFIG[window.UMGEBUNG];
$('#testband').hidden = window.UMGEBUNG !== 'test';
fuss(false);

const db = konfig.url && window.supabase.createClient(konfig.url, konfig.schluessel, {
  auth: { storageKey: `trainer-app-${window.UMGEBUNG}`, experimental: { passkey: true } },
});

function fehlertext(e) {
  if (e.status === 429 || e.code === 'over_email_send_rate_limit') return 'Zu viele Versuche. Bitte warte eine Stunde und versuche es dann nochmals.';
  if (e.code === 'otp_expired') return 'Der Code stimmt nicht oder ist abgelaufen.';
  if (/fetch|network/i.test(e.message || '')) return 'Keine Verbindung. Bitte prüfe das Internet.';
  return 'Das hat nicht geklappt. Bitte versuche es nochmals.';
}

function anmeldung(hinweis) {
  const mail = el('input', { id: 'mail', type: 'email', autocomplete: 'email', required: true });
  const knopf = el('button', { type: 'submit', class: kannPasskey() ? 'zweit' : null }, 'Code anfordern');
  const schnell = passkeyAnmelden();
  zeige(el('h1', {}, 'Trainer-App'), hinweis ? meldung(hinweis) : null, schnell, schnell ? el('p', { class: 'leise' }, 'Oder mit einem Code per E-Mail:') : null,
    el('form', { onsubmit: async ev => {
      ev.preventDefault(); knopf.disabled = true;
      const adresse = mail.value.trim().toLowerCase();
      const { error } = await db.auth.signInWithOtp({ email: adresse, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
      /* Ob es zu dieser Adresse einen Zugang gibt, verraten wir nicht. */
      if (error && !['otp_disabled', 'user_not_found', 'signup_disabled'].includes(error.code)) return anmeldung(fehlertext(error));
      codeEingabe(adresse);
    } }, el('label', { for: 'mail' }, 'E-Mail-Adresse'), mail, knopf),
    el('p', { class: 'leise' }, 'Zugang haben nur eingeladene Personen.'));
  if (!schnell) mail.focus();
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
  if (wartend.size && !await notizenSenden() && !confirm('Notizen vom Platz sind noch nicht gespeichert, weil das Netz fehlt. Trotzdem abmelden? Dann sind sie weg.')) return;
  await vergessen(); await db.auth.signOut({ scope: 'local' });
}

const angemeldet = () => localStorage.getItem(`trainer-app-${window.UMGEBUNG}`) !== null;
/* Zeigt den Stand auf dem Gerät, wenn das Netz fehlt oder zu langsam ist. */
async function ausSpeicher() {
  const g = angemeldet() ? await gemerkt() : null;
  if (!g || bib || anfrageOffen() && navigator.onLine) return !!bib;
  datenSetzen(await notizenDazu(g), g.stand); seite(); return true;
}
let sitzungJetzt = null, geladen = 0, lauf = 0;
async function start(sitzung) {
  const nr = ++lauf; sitzungJetzt = sitzung;
  if (!sitzung) {
    if (angemeldet() && await ausSpeicher()) return;   // nur keine Verbindung, nicht abgemeldet
    bib = null; band(); platzEnde(); document.body.className = ''; $('#leiste').hidden = true; tag = null;
    filter = { ...LEER }; links.clear(); plaetze.clear(); await vergessen(); return anmeldung();
  }
  if (bib && bib.ich.id !== sitzung.user.id) bib = null;
  if (!bib) zeige(el('p', {}, 'Wird geladen …'));
  try {
    const { data: ich, error } = await db.from('personen').select('name, rolle, aktiv').eq('id', sitzung.user.id).maybeSingle();
    if (error) throw error;
    if (nr !== lauf) return;
    if (!ich || !ich.aktiv) { bib = null; band(); fuss(false); $('#leiste').hidden = true; await vergessen(); return zeige(el('h1', {}, 'Kein Zugang'), el('p', {}, 'Diese Adresse ist nicht eingeladen oder wurde gesperrt.'), el('button', { type: 'button', onclick: abmelden }, 'Abmelden')); }
    const roh = await datenHolen({ ...ich, id: sitzung.user.id });
    if (nr !== lauf || offen.size || laeuft) return;
    const erst = !bib || bib.ohneNetz, neu = erst || Date.now() - geladen > 6e5 || JSON.stringify(bib.roh) !== JSON.stringify(roh), y = scrollY; geladen = Date.now();
    if (!neu) return merken();   // nichts geändert: Seite stehen lassen
    datenSetzen(roh); merken(); if (wartend.size) notizenSenden();
    if (anfrageOffen()) return freigabeZeigen();
    if (erst || !/^#(planen|erfassen|tafel|umbau|mehr|einpacken|rueckblick)/.test(location.hash)) { seite(); if (!erst) scrollTo(0, y); }
  } catch (e) {
    if (nr !== lauf || await ausSpeicher()) return;
    zeige(el('h1', {}, 'Trainer-App'), meldung(fehlertext(e)), el('button', { type: 'button', onclick: () => start(sitzung) }, 'Nochmals versuchen'));
  }
}
/* Zurück in der App oder wieder am Netz: neu laden, was anderswo geändert wurde. Nicht mitten im Bearbeiten. */
function auffrischen(sofort, ab = 5e3) {
  if (!sitzungJetzt || offen.size || laeuft || document.visibilityState !== 'visible' || /^#(planen|erfassen|tafel|umbau)/.test(location.hash) && !bib?.ohneNetz) return;
  if (sofort || bib?.ohneNetz || Date.now() - geladen > ab) { start(sitzungJetzt); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); }
}
/* Von Hand nachladen: Knopf oben oder nach unten ziehen. Nicht mitten im Bearbeiten und nicht auf dem Platz. */
const darfLaden = () => !!bib && !/^#(planen|erfassen|tafel|umbau|platz|rueckblick)/.test(location.hash);
let holt = false, hinweisUhr;
function ladeHinweis(text, dauer) {
  const p = $('#laden'); clearTimeout(hinweisUhr); p.hidden = !text; p.textContent = text;
  if (dauer) hinweisUhr = setTimeout(() => { p.hidden = true; }, dauer);
}
async function neuLaden() {
  if (holt || !sitzungJetzt) return;
  holt = true; ladeHinweis('Wird geladen …');
  const vorher = geladen; let gut = false;
  try {
    if (!offen.size || await speichereAlles()) { await start(sitzungJetzt); gut = geladen !== vorher; }
    navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
  } finally { holt = false; ladeHinweis(gut ? 'Alles aktuell' : 'Keine Verbindung. Bitte prüfe das Internet.', gut ? 1500 : 4000); }
}
const ZIEHEN = 80; let zug = null;
addEventListener('touchstart', e => { zug = e.touches.length === 1 && scrollY <= 0 && darfLaden() && !holt && !e.target.closest('dialog, input, textarea, select') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, weit: 0 } : null; }, { passive: true });
addEventListener('touchmove', e => {
  if (!zug) return;
  const x = e.touches[0].clientX - zug.x, y = e.touches[0].clientY - zug.y;
  if (e.touches.length > 1 || !zug.weit && Math.abs(x) > Math.abs(y) || scrollY > 0) { zug = null; return ladeHinweis(''); }
  zug.weit = y; ladeHinweis(y < 24 ? '' : y < ZIEHEN ? 'Weiter ziehen' : 'Loslassen zum Laden');
}, { passive: true });
addEventListener('touchend', () => { const weit = zug?.weit || 0; zug = null; if (weit >= ZIEHEN) neuLaden(); else if (weit) ladeHinweis(''); });
addEventListener('touchcancel', () => { if (zug?.weit) ladeHinweis(''); zug = null; });
document.addEventListener('visibilitychange', () => auffrischen());
addEventListener('online', () => auffrischen(true));
function band() {
  const b = $('#ohnenetz'), s = bib?.ohneNetz;
  b.hidden = !s; if (s) b.textContent = `Ohne Netz. Stand vom ${new Date(s).toLocaleString('de-CH', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} Uhr.`;
}

/* Kopf jeder Seite: Zurück, Titel, Daten neu laden, Hell oder dunkel. */
const kopf = (titel, zurueck, wohin) => el('header', { class: zurueck ? 'kopf unter' : 'kopf' },
  zurueck ? el('a', { class: 'zurueck', href: zurueck }, icon('links'), wohin) : null, el('h1', { tabindex: '-1' }, titel), darfLaden() ? ladeKnopf() : null, themaKnopf());
/* Die drei Bereiche unten. Auf Unterseiten steht oben «Zurück», dort braucht es sie nicht. */
function leiste(ort) {
  const hier = { '': 'Trainings', alle: 'Trainings', uebungen: 'Übungen', mehr: 'Mehr' }[ort], n = $('#leiste');
  n.hidden = !hier;
  if (hier) n.replaceChildren(...[['#', 'Trainings', 'kalender'], ['#uebungen', 'Übungen', 'feld'], ['#mehr', 'Mehr', 'mehr']].map(([h, t, z]) => el('a', { href: h, 'aria-current': t === hier ? 'page' : null }, icon(z), t)));
}

const breit = matchMedia('(min-width: 64rem)');
breit.addEventListener('change', () => { if (bib && /^#(planen|platz)/.test(location.hash)) seite(); });
const SEITEN = { uebungen: () => listeZeigen(), uebung: a => uebungZeigen(a), mehr: () => mehrZeigen(), erfassen: a => erfassen(a), neu: () => neuZeigen(), alle: () => trainingsListe(), vorlagen: () => vorlagenListe(), training: a => trainingZeigen(a),
  platz: a => platz(a), einpacken: a => einpacken(a), tafel: (a, b) => tafel(a, b), umbau: a => umbau(a), rueckblick: a => rueckblick(a), planen: (a, b, c) => planenOderWaehlen(a, b, c) };
const plaetze = new Map();   // Stelle, an der man in einer Liste war
function seite() {
  if (!bib) return;
  const [ort, a, b, c] = location.hash.slice(1).split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } }), bekannt = Object.hasOwn(SEITEN, ort) ? ort : '';
  document.body.className = `drin ort-${bekannt || 'start'}`; band(); leiste(bekannt); fuss(true);
  if (ort !== 'platz') platzEnde();
  const t = a && trainingVon(a); if (t && !t.vorlage) zuTag(t.datum);   // zurück am Start steht dieser Tag
  if (bekannt) SEITEN[bekannt](a, b, c); else startSeite();
  scrollTo(0, /^(uebungen|vorlagen|alle|planen|)$/.test(bekannt) && !c ? plaetze.get(location.hash) || 0 : 0);
}
let ortJetzt = location.hash, neueVersion = false;
addEventListener('scroll', () => { if (bib && ortJetzt === location.hash) plaetze.set(ortJetzt, scrollY); }, { passive: true });
addEventListener('hashchange', async () => { seite(); ortJetzt = location.hash; auffrischen(false, 6e4); if (neueVersion && (!offen.size || await speichereAlles())) location.reload(); });
history.scrollRestoration = 'manual';

if ('serviceWorker' in navigator) {
  const hatte = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  /* Neue Version: sofort übernehmen, aber nie mitten im Planen oder auf dem Platz. */
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hatte) return; if (/^#(planen|erfassen|tafel|umbau|platz|mehr)/.test(location.hash) || offen.size) neueVersion = true; else location.reload(); });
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
