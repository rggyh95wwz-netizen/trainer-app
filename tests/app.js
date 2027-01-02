// Prüft Anmeldung, Übungen, Trainings und den Betrieb ohne Netz im Browser gegen eine nachgestellte Datenbank: node tests/app.js
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const APP = path.join(__dirname, '..', 'app'), ID = '00000000-0000-0000-0000-0000000000aa';
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ID, exp: 4e9, aud: 'authenticated' })}.eA`;

(async () => {
  const huelle = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  for (const m of fs.readFileSync(path.join(APP, 'index.html'), 'utf8').matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(huelle.includes(`'${m[1]}'`), `${m[1]} fehlt in sw.js`);
  for (const m of fs.readFileSync(path.join(APP, 'app.css'), 'utf8').matchAll(/url\(([^)]+)\)/g)) assert.ok(huelle.includes(`'${m[1]}'`), `${m[1]} fehlt in sw.js`);
  const nummern = [...fs.readFileSync(path.join(APP, 'neu.js'), 'utf8').matchAll(/\{ pr: (\d+),/g)].map(m => +m[1]);
  assert.deepEqual(nummern, [...new Set(nummern)].sort((a, b) => b - a), 'neu.js: neuster Pull Request zuoberst');
  if (process.env.PR_NR) assert.equal(nummern[0], +process.env.PR_NR, 'Eintrag für diesen Pull Request fehlt zuoberst in app/neu.js');
  const server = http.createServer((q, a) => {
    const f = path.join(APP, q.url.split('?')[0] === '/' ? 'index.html' : path.normalize(q.url.split('?')[0]));
    if (!f.startsWith(APP) || !fs.existsSync(f)) return a.writeHead(404).end();
    let inhalt = fs.readFileSync(f);
    if (f.endsWith('konfig.js')) inhalt = String(inhalt).replace(/test: \{[^}]*\}/, server.leer ? "test: { url: '', schluessel: '' }" : "test: { url: 'https://probe.supabase.co', schluessel: 'sb_publishable_probe' }");
    if (server.version && /(konfig|sw)\.js$/.test(f)) inhalt = String(inhalt).replace(/VERSION = 'Entwicklung'/, `VERSION = '${server.version}'`);
    a.writeHead(200, { 'content-type': TYP[path.extname(f)] || 'text/plain' }).end(inhalt);
  }).listen(0);
  const adresse = `http://localhost:${server.address().port}/`;
  server.passkeys = []; server.oauth = { grants: [] };
  const browser = await chromium.launch();

  const bild = async (s, name, ganz = false) => { if (process.env.BILDER) { await s.waitForTimeout(300); await s.screenshot({ path: `${process.env.BILDER}/${name}.png`, fullPage: ganz }); } };
  /* NUR=Text führt nur passende Fälle aus, TEIL=1/4 jeden vierten ab dem ersten. */
  const [teilNr, teilVon] = (process.env.TEIL || '1/1').split('/').map(Number); let fallNr = 0;
  async function lauf(name, { person, codeFalsch = false, unbekannt = false, uebungen = [], quellen = [], bewertungen = [], trainings = [], training_teile = [], teams = [], verein_zugang = [], platz_notizen = [], schreibfehler = false, huelle = false, uhr, gross = false, dunkel = false }, pruefe) {
    if (process.env.NUR && !name.includes(process.env.NUR) || fallNr++ % teilVon !== teilNr - 1) return;
    const kontext = await browser.newContext({ viewport: gross ? { width: 1280, height: 800 } : { width: 390, height: 844 }, colorScheme: dunkel ? 'dark' : 'light', serviceWorkers: huelle ? 'allow' : 'block' }), seite = await kontext.newPage(), fehler = [], anfragen = [], tabellen = { uebungen, quellen, bewertungen, trainings, training_teile, teams, verein_zugang, platz_notizen };
    if (uhr) await seite.clock.install({ time: new Date(uhr) });
    seite.setDefaultTimeout(8000);
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) fehler.push(m.text()); });
    await kontext.route('https://probe.supabase.co/**', r => {
      const u = new URL(r.request().url()), kopf = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: kopf });
      let inhalt; try { inhalt = r.request().postDataJSON(); } catch { /* Datei */ }
      anfragen.push([u.pathname, inhalt, r.request().method()]);
      const json = (status, o, mehr = {}) => r.fulfill({ status, headers: { ...kopf, 'content-type': 'application/json', ...mehr }, body: JSON.stringify(o) });
      if (u.pathname.includes('/auth/v1/passkeys')) {
        const da = server.passkeys, haut = { challenge: b64('probe'), timeout: 60000, rpId: 'localhost' };
        if (u.pathname.endsWith('/registration/options')) return json(200, { challenge_id: 'c1', options: { challenge: b64('probe'), rp: { id: 'localhost', name: 'Probe' }, user: { id: b64(ID), name: 'anna@test.ch', displayName: 'Anna' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' } } });
        if (u.pathname.endsWith('/registration/verify')) { da.push({ id: '00000000-0000-4000-8000-0000000000bb', friendly_name: 'iCloud-Schlüsselbund', created_at: '2027-01-01T08:00:00Z' }); return json(200, da[0]); }
        if (u.pathname.endsWith('/authentication/options')) return json(200, { challenge_id: 'c2', options: { ...haut, userVerification: 'required' } });
        if (u.pathname.endsWith('/authentication/verify')) return da.length ? json(200, { access_token: token, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, user: { id: ID, aud: 'authenticated', email: 'anna@test.ch' } }) : json(400, { code: 400, error_code: 'webauthn_credential_not_found', msg: 'x' });
        if (r.request().method() === 'DELETE') { da.length = 0; return json(200, {}); }
        return json(200, da);
      }
      if (u.pathname.includes('/oauth/')) {
        const o = server.oauth;
        if (u.pathname.endsWith('/user/oauth/grants')) { if (r.request().method() === 'DELETE') o.grants = []; return json(200, o.grants); }
        if (u.pathname.endsWith('/consent')) { o.antwort = inhalt.action; return json(200, { redirect_url: 'https://claude.ai/api/mcp/auth_callback?code=1' }); }
        return json(200, { authorization_id: 'nr1', redirect_uri: o.adresse, client: { id: 'c', name: 'Claude' }, user: { id: ID, email: 'anna@test.ch' }, scope: 'email' });
      }
      if (u.pathname.endsWith('/rpc/training_zurueck')) { Object.assign(trainings.find(t => t.id === inhalt.kennung), { titel: 'Vorher', aus_claude: null, vorher_id: null }); return json(204, null); }
      if (u.pathname.endsWith('/otp')) return unbekannt ? json(422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }) : json(200, {});
      if (u.pathname.endsWith('/verify')) return codeFalsch ? json(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
        : json(200, { access_token: token, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, user: { id: ID, aud: 'authenticated', email: 'anna@test.ch' } });
      if (u.pathname.endsWith('/personen')) return json(200, person ? [person] : []);
      const tabelle = tabellen[u.pathname.split('/').pop()];
      if (seite.ohneNetz) return r.abort();
      if (u.pathname.startsWith('/rest/') && tabelle) {
        const art = r.request().method(), daten = r.request().postDataJSON?.();
        if (art === 'GET') { const ab = +(u.searchParams.get('offset') || 0), teil = tabelle.slice(ab, ab + 1000); return json(200, teil, { 'content-range': `${ab}-${ab + teil.length - 1}/${tabelle.length}` }); }
        if (schreibfehler) return json(403, { code: '42501', message: 'permission denied' });
        const z = tabelle.find(x => `eq.${x.id}` === u.searchParams.get('id'));
        if (art === 'PATCH' && u.searchParams.has('uebung_id')) { const da = tabelle.filter(x => `eq.${x.uebung_id}` === u.searchParams.get('uebung_id') && (!u.searchParams.has('titel') || `eq.${x.titel}` === u.searchParams.get('titel'))); da.forEach(x => Object.assign(x, daten)); return json(200, da.map(x => ({ id: x.id }))); }
        if (art === 'PATCH') { Object.assign(z, daten); return json(200, [{ id: z?.id }]); }
        if (art === 'DELETE' && /^in\./.test(u.searchParams.get('id'))) { const ids = u.searchParams.get('id').slice(4, -1).split(','), da = tabelle.filter(x => ids.includes(x.id)); da.forEach(x => tabelle.splice(tabelle.indexOf(x), 1)); return json(200, da.map(x => ({ id: x.id }))); }
        if (art === 'DELETE') { tabelle.splice(tabelle.indexOf(z), 1); if (tabelle === trainings) tabellen.training_teile = tabellen.training_teile.filter(x => x.training_id !== z.id); return json(200, [{ id: z?.id }]); }
        if (tabelle !== bewertungen) for (const n of [daten].flat()) if (!tabelle.some(x => x.id === n.id)) tabelle.push(n);
        return json(201, []);
      }
      if (u.pathname.endsWith('/object/list/skizzen')) return json(200, server.skizzen.map(name => ({ name: name.split('/')[1], id: name })));
      if (u.pathname.endsWith('/object/sign/skizzen')) return json(200, r.request().postDataJSON().paths.map(path => ({ path, error: null, signedURL: `/object/sign/skizzen/${path}?token=x` })));
      if (u.pathname.includes('/object/sign/')) return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: kopf, body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#4d8"/></svg>' });
      if (u.pathname.includes('/object/skizzen/')) { server.skizzen.push(decodeURIComponent(u.pathname.split('/object/skizzen/')[1])); return json(200, { Key: 'x' }); }
      return json(204, {});
    });
    await kontext.route('https://sudpqpimuisvokekmdoz.supabase.co/**', r => seite.ohneNetz ? r.abort() : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify({ heute: '2027-01-05', plaene: [{ art: 'winter', von: '2026-11-01', bis: '2027-03-31', pausen: [{ von: '2026-12-14', bis: '2027-01-06', grund: 'Winterpause' }], trainings: [
      { team: 'FF14', name: 'Juniorinnen FF14', tag: 3, von: '18:00', bis: '19:30', ort: 'Halle Nord', raum: 'oben' }, { team: 'FF14', name: 'Juniorinnen FF14', tag: 5, von: '17:30', bis: '19:00', ort: 'Kunstrasen', raum: '1' }, { team: 'FF14', name: 'Juniorinnen FF14', tag: 5, von: '17:30', bis: '19:00', ort: 'Kunstrasen', raum: '2' }, { team: 'H1', name: '1. Mannschaft (2. Liga)', tag: 4, von: '19:00', bis: '20:30', ort: 'Kunstrasen' }] }] }) }));
    await kontext.route('https://sudpqpimuisvokekmdoz.supabase.co/functions/**', r => {
      const kopf = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, a = { team: 'FF14', datum: '2027-01-08', von: '17:30', bis: '19:00', dabei: ['Lea', 'Mia K.', 'Mia L.'], verfuegbar: [], abgemeldet: ['Nora'], offen: ['Zoe'], weitere: 0, staff: 2 };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: kopf });
      const gut = r.request().headers()['x-zugang'] === `fcf_${'a1'.repeat(32)}`; return r.fulfill({ status: gut ? 200 : 401, headers: kopf, contentType: 'application/json', body: JSON.stringify(gut ? { trainings: [a] } : {}) });
    });
    await seite.goto(adresse);
    await pruefe(seite, anfragen, tabellen);
    assert.deepStrictEqual(fehler, [], name);
    assert.doesNotMatch(await seite.locator('body').innerText(), /\b(null|undefined|NaN)\b/, name);
    assert.ok(await seite.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: Seite scrollt seitlich`);
    await kontext.close(); console.log('ok', name);
  }
  const zuUebungen = s => s.getByRole('link', { name: 'Übungen', exact: true }).click();
  const anmelden = async s => {
    await s.getByLabel('E-Mail-Adresse').fill(' Anna@Test.ch ');
    await s.getByRole('button', { name: 'Code anfordern' }).click();
    await s.getByLabel('Code').fill('123 456'); await s.getByRole('button', { name: 'Anmelden' }).click();
  };

  await lauf('Mit Passkey anmelden', { person: { name: 'Anna', rolle: 'trainer', aktiv: true } }, async (s, anfragen) => {
    const cdp = await s.context().newCDPSession(s); await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
    const schnell = s.getByRole('button', { name: 'Mit Face ID oder Fingerabdruck' });
    await schnell.waitFor(); await bild(s, 'anmelden'); await anmelden(s);
    await s.getByRole('link', { name: 'Mehr' }).first().click(); await s.getByRole('button', { name: 'Auf diesem Gerät einrichten' }).click();
    await s.getByText('Eingerichtet.').waitFor(); await s.getByText('iCloud-Schlüsselbund · seit').waitFor(); await bild(s, 'passkey', true);
    await s.getByRole('button', { name: 'Abmelden' }).click(); await schnell.click(); await s.getByRole('link', { name: 'Mehr' }).first().waitFor();
    assert.equal(anfragen.filter(a => a[0].endsWith('/otp')).length, 1, 'zweites Mal ohne Code');
    s.on('dialog', d => d.accept()); await s.getByRole('button', { name: 'Entfernen' }).click(); await s.getByText('Entfernt.').waitFor();
    await s.getByRole('button', { name: 'Abmelden' }).click(); await schnell.click(); await s.getByText('Dieser Passkey gehört nicht zu').waitFor();
  });

  await lauf('Was ist neu', { person: { name: 'Anna', rolle: 'trainer', aktiv: true } }, async s => {
    const zeile = s.locator('#version'); await s.getByLabel('E-Mail-Adresse').waitFor();
    assert.match(await zeile.innerText(), new RegExp(`^Testversion · PR ${nummern[0]}`)); assert.equal(await zeile.locator('a').count(), 0);
    await anmelden(s); await zeile.getByRole('link').click(); await s.getByRole('heading', { name: 'Was ist neu' }).first().waitFor();
    assert.equal(await s.locator('.kasten ul').count(), nummern.length); await bild(s, 'neu');
    await s.getByRole('link', { name: 'Mehr' }).first().click(); await s.getByRole('link', { name: 'Änderungen ansehen' }).click(); await s.getByRole('heading', { name: 'Dieser Stand' }).waitFor();
  });

  await lauf('Anmelden, neu laden und abmelden', { person: { name: '<b>Anna</b>', rolle: 'inhaber', aktiv: true } }, async (s, anfragen) => {
    await anmelden(s);
    await s.getByRole('heading', { name: 'Kein Training geplant' }).waitFor();
    await s.getByRole('link', { name: 'Mehr' }).first().click(); await s.getByText('Angemeldet als <b>Anna</b>, Inhaber').waitFor();
    const otp = anfragen.find(a => a[0].endsWith('/otp'))[1];
    assert.equal(otp.email, 'anna@test.ch'); assert.equal(otp.create_user, false, 'App darf keine neuen Logins anlegen');
    assert.equal(anfragen.find(a => a[0].endsWith('/verify'))[1].token, '123456');
    await s.reload(); await s.getByRole('heading', { name: 'Mehr' }).waitFor();
    await s.getByRole('button', { name: 'Abmelden' }).click(); await s.getByLabel('E-Mail-Adresse').waitFor();
  });
  await lauf('Ohne Einladung', { person: null }, async s => { await anmelden(s); await s.getByRole('heading', { name: 'Kein Zugang' }).waitFor(); });
  await lauf('Gesperrt', { person: { name: 'Ben', rolle: 'trainer', aktiv: false } }, async s => { await anmelden(s); await s.getByRole('heading', { name: 'Kein Zugang' }).waitFor(); });
  await lauf('Falscher Code', { codeFalsch: true }, async s => { await anmelden(s); await s.getByText('Der Code stimmt nicht').waitFor(); });
  await lauf('Unbekannte Adresse verrät nichts', { unbekannt: true }, async s => {
    await s.getByLabel('E-Mail-Adresse').fill('x@test.ch'); await s.getByRole('button', { name: 'Code anfordern' }).click(); await s.getByText('Falls x@test.ch eingeladen ist').waitFor();
  });

  /* Übungen */
  const uebung = (id, mehr) => ({ id, person: null, quelle: 'v', titel: `Übung ${id}`, teil: 'ue', fokus: 'TE', gruppe: null, typ: null, spielphase: null, feld: null, beschreibung: '', organisation: '', coaching: '', variationen: '', skizzen: [], video: null, video_ab: null, video_bis: null, video_extern: false, video_kommentar: null, varianten: [], gesperrt: false, aufstellung: null, gruppe_a: null, gruppe_b: null, material: '', ...mehr });
  const viele = () => [
    uebung('a', { titel: 'Rondo 1 gegen 1 <img src=x onerror=alert(1)>', teil: 'sf', fokus: 'TA', skizzen: ['bibliothek/a.svg', 'bibliothek/b.svg'], beschreibung: 'Zeile eins\nZeile zwei', coaching: 'Kopf hoch\nTempo', video: 'https://video.test/1' }),
    uebung('b', { titel: 'Grosses Spiel 11 gegen 11', quelle: 'w' }), uebung('c', { titel: 'Pässe in die Tiefe', beschreibung: 'Danach 1:1 auf das Tor' }),
    ...Array.from({ length: 1100 }, (_, i) => uebung(`m${i}`, { titel: `Muster ${i} Slalom` }))];
  const quellen = () => [{ id: 'v', name: 'Verband', gesperrt: false }, { id: 'w', name: 'Eigene Sammlung', gesperrt: false }];
  const inhaber = { name: 'Anna', rolle: 'inhaber', aktiv: true };
  server.skizzen = [];

  await lauf('Suchen, filtern, Übung ansehen und bewerten', { person: inhaber, uebungen: viele(), quellen: quellen(), bewertungen: [{ uebung_id: 'b', sterne: 3, favorit_kinder: false, favorit_jugend: true, kommentar: '' }] }, async (s, anfragen) => {
    await anmelden(s); await zuUebungen(s);
    const karten = s.locator('.karte');
    await s.getByText('1103 Übungen', { exact: true }).waitFor(); await s.getByRole('heading', { name: 'Favoriten Jugend' }).waitFor(); assert.ok(await karten.count() < 15, 'Wand zeigt nur eine Auswahl'); await bild(s, 'wand');
    await s.getByRole('button', { name: 'Alle 1103 Übungen anzeigen' }).click(); assert.equal(await karten.count(), 30);
    await s.getByRole('button', { name: 'Mehr anzeigen' }).click(); assert.equal(await karten.count(), 60);
    await s.getByLabel('Suchen').fill('1v1'); await s.getByText('2 Übungen', { exact: true }).waitFor();
    assert.match(await karten.first().innerText(), /Rondo/, 'Titel zählt mehr als Text');
    await s.getByLabel('Suchen').fill('PASSE tiefe'); await s.getByText('1 Übung', { exact: true }).waitFor();
    await s.getByLabel('Suchen').fill('gibtesnicht'); await s.getByText('Nichts gefunden').waitFor();
    await s.getByRole('button', { name: 'leeren' }).click(); await s.getByText('1103 Übungen', { exact: true }).waitFor();
    await s.getByText('Filter', { exact: true }).click(); await s.getByLabel('Meine Auswahl').selectOption('jugend'); await s.getByText('1 Übung', { exact: true }).waitFor(); assert.match(await karten.innerText(), /11 gegen 11/);
    await s.getByLabel('Meine Auswahl').selectOption(''); await s.getByLabel('Teil').selectOption('sf'); await s.getByLabel('Quelle').selectOption('v'); await s.getByText('1 Übung', { exact: true }).waitFor();
    if (process.env.BILDER) await s.screenshot({ path: `${process.env.BILDER}/liste.png` });
    await karten.click(); await s.getByRole('heading', { name: 'Rondo 1 gegen 1 <img src=x onerror=alert(1)>' }).waitFor();
    await s.waitForFunction(() => [...document.querySelectorAll('.skizzen img')].filter(b => b.naturalWidth).length === 2);
    assert.equal(await s.getByRole('link', { name: 'Video ansehen' }).getAttribute('rel'), 'noopener noreferrer');
    await s.getByRole('button', { name: '4 Sterne' }).click(); await s.getByText('Gespeichert.').waitFor();
    await s.getByRole('button', { name: 'Favorit Kinder' }).click(); await s.getByLabel('Notiz, nur für dich').fill('Gut'); await s.getByLabel('Notiz, nur für dich').blur();
    await s.waitForFunction(() => document.querySelector('.kasten [role=status]').textContent === 'Gespeichert.');
    const wertungen = anfragen.filter(a => a[0].endsWith('/bewertungen') && a[2] === 'POST');
    assert.deepEqual(wertungen.at(-1)[1], { person: ID, uebung_id: 'a', sterne: 4, favorit_kinder: true, favorit_jugend: false, kommentar: 'Gut' });
    await s.getByLabel('Für andere gesperrt').check(); await s.locator('.schalter').getByText('Gespeichert.').waitFor();
    if (process.env.BILDER) await s.screenshot({ path: `${process.env.BILDER}/uebung.png`, fullPage: true });
    await s.goBack(); await s.getByText('1 Übung', { exact: true }).waitFor(); assert.match(await karten.innerText(), /Gesperrt/, 'Filter und Änderung bleiben');
    await s.getByRole('button', { name: 'leeren' }).click(); await s.getByRole('button', { name: 'Alle 1103 Übungen anzeigen' }).click(); await s.evaluate(() => scrollTo(0, 1500)); await s.waitForTimeout(100);
    await karten.nth(15).click(); await s.getByRole('heading', { name: 'Ablauf' }).or(s.getByRole('heading', { name: 'Meine Bewertung' })).first().waitFor();
    await s.goBack(); await karten.nth(15).waitFor(); assert.ok(Math.abs(await s.evaluate(() => scrollY) - 1500) < 250, 'Liste bleibt an derselben Stelle');
  });
  /* Nachgestellter Player: meldet sich wie der echte erst nach «listening», kennt seekTo und zählt die Zeit auf Zuruf weiter. */
  const nachbau = `<script>let an = false, t = 0; const sag = (event, info) => an && parent.postMessage(JSON.stringify({ event, info }), '*');
    window.weiter = s => { t = s; sag('infoDelivery', { currentTime: t }); }; window.ende = () => sag('infoDelivery', { playerState: 0 }); window.fehler = nr => sag('onError', nr); window.springe = [];
    addEventListener('message', e => { const m = JSON.parse(e.data); if (m.event === 'listening') { an = true; sag('onReady'); } if (m.func === 'seekTo') { springe.push(m.args[0]); weiter(m.args[0]); } });</script>`;
  const mitVideo = mehr => [uebung('y', { titel: 'Rondo', video: 'https://youtu.be/abcdefghijk?rel=0', ...mehr }), uebung('z', { titel: 'Anderes', video: 'https://youtube.com.boese.test/watch?v=abcdefghijk' })];
  await lauf('Video abspielen und Ausschnitt festlegen', { person: inhaber, uebungen: mitVideo(), quellen: quellen() }, async (s, anfragen) => {
    const aufrufe = []; await s.context().route('https://www.youtube-nocookie.com/**', r => { aufrufe.push([new URL(r.request().url()), r.request().headers().referer]); return r.fulfill({ contentType: 'text/html', body: nachbau }); });
    await anmelden(s); await zuUebungen(s); await s.locator('.karte', { hasText: 'Rondo' }).click();
    await s.getByText('Ganzes Video', { exact: true }).waitFor(); assert.equal(aufrufe.length, 0, 'Vor dem Tippen geht nichts an YouTube'); await bild(s, 'video-vorher');
    await s.getByRole('button', { name: 'Video abspielen' }).click(); const ab = s.getByRole('button', { name: 'Ab hier' }), bis = s.getByRole('button', { name: 'Bis hier' });
    await s.waitForFunction(() => !document.querySelector('.video .paar button').disabled);
    assert.equal(aufrufe[0][0].pathname, '/embed/abcdefghijk'); assert.equal(aufrufe[0][0].searchParams.has('start'), false); assert.equal(aufrufe[0][1], adresse, 'YouTube braucht die Herkunft, sonst Fehler 153');
    const rahmen = s.frames().find(f => f.url().includes('nocookie')), weiter = async z => { await rahmen.evaluate(x => weiter(x), z); await s.waitForTimeout(50); };
    await weiter(12.7); await ab.click(); await s.getByText('Ausschnitt ab 0:12').waitFor();
    await weiter(5); await bis.click(); await s.getByText('muss nach «Ab hier» liegen').waitFor();
    await weiter(74.2); await bis.click(); await s.getByText('Ausschnitt 0:12 bis 1:15').waitFor();
    await s.waitForTimeout(50); assert.deepEqual(await rahmen.evaluate(() => springe), [12], 'Nach «Bis hier» läuft der Ausschnitt von vorne');
    await weiter(74.5); assert.equal(await rahmen.evaluate(() => springe.length), 1); await weiter(75.1); assert.deepEqual(await rahmen.evaluate(() => springe), [12, 12], 'Am Ende zurück zum Anfang');
    await weiter(90); await weiter(91); assert.equal(await rahmen.evaluate(() => springe.length), 2, 'Selber weiter hinten schauen geht');
    await rahmen.evaluate(() => ende()); await s.waitForTimeout(50); assert.equal(await rahmen.evaluate(() => springe.length), 3);
    await s.getByText('Gespeichert.', { exact: true }).waitFor(); await bild(s, 'video', true);
    const gespeichert = Object.assign({}, ...anfragen.filter(a => a[0].endsWith('/uebungen') && a[2] === 'PATCH').map(a => a[1])); assert.deepEqual(gespeichert, { video_ab: 12, video_bis: 75 });
    await s.reload(); await s.getByText('Ausschnitt 0:12 bis 1:15').waitFor(); await s.getByRole('button', { name: 'Video abspielen' }).click(); await s.waitForFunction(() => !document.querySelector('.video .paar button').disabled);
    assert.deepEqual(['start', 'end'].map(k => aufrufe.at(-1)[0].searchParams.get(k)), ['12', '75']);
    await s.getByRole('button', { name: 'Ganzes Video zeigen' }).click(); await s.getByText('Ganzes Video', { exact: true }).waitFor();
    await s.frames().find(f => f.url().includes('nocookie')).evaluate(() => fehler(5)); await s.getByText('nicht abspielen').waitFor();
    assert.equal(await s.getByRole('link', { name: 'Auf YouTube öffnen' }).getAttribute('rel'), 'noopener noreferrer');
    /* Nur auf YouTube erlaubt: Link statt Player, mit Startzeit */
    await s.frames().find(f => f.url().includes('nocookie')).evaluate(() => fehler(150)); const link = s.getByRole('link', { name: 'Video auf YouTube ansehen' }); await link.waitFor(); assert.equal(await s.locator('iframe').count(), 0);
    const start = s.getByLabel('Start ohne Vorspann'); await start.fill('abc'); await s.getByText('Schreib die Zeit so').waitFor(); await start.fill('1:05'); await s.getByText('Gespeichert.', { exact: true }).waitFor(); await bild(s, 'video-extern');
    assert.equal(await link.getAttribute('href'), 'https://www.youtube.com/watch?v=abcdefghijk&t=65s');
    await s.reload(); await link.waitFor(); assert.equal(await start.inputValue(), '1:05'); await start.fill(''); assert.equal(await link.getAttribute('href'), 'https://youtu.be/abcdefghijk?rel=0');
    await zuUebungen(s); await s.locator('.karte', { hasText: 'Anderes' }).click(); await s.getByRole('link', { name: 'Video ansehen' }).waitFor(); assert.equal(await s.getByRole('button', { name: 'Video abspielen' }).count(), 0, 'Fremde Adresse bleibt ein Link');
  });
  await lauf('Kommentar der Trainer getrennt vom Video', { person: inhaber, uebungen: [uebung('k', { titel: 'Rondo', coaching: 'Kopf hoch', video: 'https://youtu.be/abcdefghijk', video_kommentar: 'https://www.youtube.com/watch?v=kommentar11&t=90s' }), uebung('n', { titel: 'Nur Kommentar', video_kommentar: 'https://video.test/k' })], quellen: quellen() }, async s => {
    const aufrufe = []; await s.context().route('https://www.youtube-nocookie.com/**', r => { aufrufe.push(new URL(r.request().url())); return r.fulfill({ contentType: 'text/html', body: nachbau }); });
    await anmelden(s); await zuUebungen(s); await s.locator('.karte').nth(1).waitFor(); assert.equal(await s.locator('.videozeichen').count(), 1, 'Ein Kommentar zählt nicht als Video der Übung');
    await s.locator('.karte', { hasText: 'Rondo' }).click(); await s.getByRole('heading', { name: 'Kommentar der Trainer' }).waitFor(); await bild(s, 'kommentar', true);
    await s.getByRole('button', { name: 'Kommentar abspielen' }).click(); await s.getByTitle('Kommentar zu Rondo').waitFor(); await s.waitForTimeout(50);
    assert.deepEqual([aufrufe.length, aufrufe[0].pathname, aufrufe[0].searchParams.get('mute'), aufrufe[0].searchParams.get('start')], [1, '/embed/kommentar11', '0', '90']);
    assert.equal(await s.getByRole('button', { name: 'Ab hier' }).count(), 0); assert.equal(await s.getByRole('button', { name: 'Video abspielen' }).count(), 1);
    await zuUebungen(s); await s.locator('.karte', { hasText: 'Nur Kommentar' }).click(); assert.equal(await s.getByRole('link', { name: 'Kommentar ansehen' }).getAttribute('href'), 'https://video.test/k');
  });
  await lauf('Nach Video filtern', { person: inhaber, uebungen: [...mitVideo(), uebung('e', { titel: 'Extern', video: 'https://youtu.be/abcdefghijk', video_extern: true }), uebung('k', { titel: 'Planke', skizzen: ['bibliothek/clip-1.webp', 'bibliothek/1.svg'], video: 'https://youtu.be/abcdefghijk' }), uebung('n', { titel: 'Nichts' })], quellen: quellen() }, async s => {
    await anmelden(s); await zuUebungen(s); await s.getByText('Filter', { exact: true }).click(); const titel = async v => { await s.getByLabel('Video', { exact: true }).selectOption(v); return (await s.locator('.karte strong').allInnerTexts()).sort(); };
    assert.deepEqual(await titel('mit'), ['Anderes', 'Extern', 'Planke', 'Rondo']); await bild(s, 'video-filter');
    assert.deepEqual(await s.locator('.karte').evaluateAll(k => k.map(x => `${x.querySelector('strong').textContent}:${x.querySelector('.videozeichen').textContent}`).sort()), ['Anderes:Link', 'Extern:YouTube', 'Planke:Clip', 'Rondo:Video']);
    assert.deepEqual(await titel('clip'), ['Planke']); assert.deepEqual(await titel('app'), ['Rondo']); assert.deepEqual(await titel('link'), ['Anderes', 'Extern']); assert.deepEqual(await titel('ohne'), ['Nichts']); assert.equal(await s.locator('.videozeichen').count(), 0);
    await s.getByRole('button', { name: 'leeren' }).click(); assert.equal(await s.getByLabel('Video', { exact: true }).inputValue(), '');
  });
  await lauf('Video für Trainer ohne Knöpfe', { person: { ...inhaber, rolle: 'trainer' }, uebungen: mitVideo({ video_ab: 3 }), quellen: quellen() }, async s => {
    await s.context().route('https://www.youtube-nocookie.com/**', r => r.fulfill({ contentType: 'text/html', body: nachbau }));
    await anmelden(s); await zuUebungen(s); await s.locator('.karte', { hasText: 'Rondo' }).click(); await s.getByRole('button', { name: 'Video abspielen' }).click();
    await s.locator('iframe').waitFor(); await s.getByText('Ausschnitt ab 0:03').waitFor(); assert.equal(await s.getByRole('button', { name: 'Ab hier' }).count(), 0);
    await s.context().setOffline(true); await s.goBack(); await s.locator('.karte', { hasText: 'Rondo' }).click(); await s.getByRole('button', { name: 'Video abspielen' }).click(); await s.getByText('braucht Internet').waitFor();
  });
  await lauf('Trainer kann nicht sperren, Fehler beim Speichern wird gezeigt', { person: { ...inhaber, rolle: 'trainer' }, uebungen: viele().slice(0, 3), quellen: quellen(), schreibfehler: true }, async s => {
    await anmelden(s); await zuUebungen(s); await s.locator('.karte').first().click(); await s.getByRole('button', { name: '4 Sterne' }).click(); await s.getByText('Das hat nicht geklappt').waitFor();
    assert.equal(await s.getByRole('button', { name: '4 Sterne' }).getAttribute('aria-pressed'), 'false');
    assert.equal(await s.getByText('Für andere gesperrt').count(), 0);
    await s.getByRole('link', { name: 'Übungen' }).click(); await s.getByRole('link', { name: 'Mehr' }).click(); await s.getByRole('heading', { name: 'Konto' }).waitFor(); assert.equal(await s.getByText('einlesen').count(), 0);
  });
  await lauf('Übungen einlesen', { person: inhaber }, async (s, anfragen, db) => {
    await anmelden(s); await zuUebungen(s); await s.getByText('noch leer').waitFor(); await s.getByRole('link', { name: 'Mehr' }).first().click();
    const lies = async o => { await s.getByLabel('Datei').setInputFiles({ name: 'u.json', mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) }); await s.getByRole('button', { name: 'Einlesen' }).click(); };
    await lies('kein json'); await s.getByText('Diese Datei passt nicht.').waitFor();
    const paket = { format: 'trainer-app-uebungen-1', quellen: [{ id: 'v', name: 'Verband', fremd: true }], uebungen: [{ id: 'x1', quelle: 'v', titel: 'Neu', aufstellung: 'gruppe', gruppe_a: 6, video: 'https://x.test/v', teil: 'ue', fokus: 'TE', skizzen: ['bibliothek/1.svg'] }], vorlagen: [{ id: 'v1', code: 'T-1', titel: 'Start', minuten: 60, fokus: ['TE'], teile: [{ id: 'vt1', block: 'h1', uebung_id: 'x1', minuten: 60 }] }], skizzen: {} };
    await lies(paket); await s.getByText('In der Datei fehlen Skizzen.').waitFor();
    paket.skizzen['bibliothek/1.svg'] = 'data:image/svg+xml;base64,PHN2Zy8+';
    await lies(paket); await s.getByText('Fertig. 1 neu, insgesamt 1. Vorlagen: 1.').waitFor(); assert.deepEqual(server.skizzen, ['bibliothek/1.svg']);
    await lies(paket); await s.getByText('Fertig. 0 neu').waitFor(); assert.equal(server.skizzen.length, 1, 'Skizze nicht doppelt laden');
    assert.equal(anfragen.find(a => a[0].endsWith('/uebungen') && a[2] === 'POST')[1][0].person, null); assert.equal(db.uebungen[0].gruppe_a, 6);
    const mehr = { ...paket, uebungen: [], vorlagen: [], bilder: { x1: { vorne: ['bibliothek/clip-1.webp', 'bibliothek/schritte-1.jpg'], extern: true }, fehlt: { vorne: [] } }, skizzen: { 'bibliothek/clip-1.webp': 'data:image/webp;base64,UklG', 'bibliothek/schritte-1.jpg': 'data:image/jpeg;base64,/9j/' } };
    for (let i = 0; i < 2; i++) { await lies(mehr); await s.getByText('1 Übungen ergänzt.').waitFor(); assert.deepEqual(db.uebungen[0].skizzen, ['bibliothek/clip-1.webp', 'bibliothek/schritte-1.jpg', 'bibliothek/1.svg']); assert.equal(db.uebungen[0].video_extern, true); }
    const teile = anfragen.filter(a => a[0].endsWith('/training_teile') && a[2] === 'POST'); assert.equal(teile.length, 1, 'Vorlage nicht doppelt füllen'); assert.equal(teile[0][1][0].training_id, 'v1');
    if (process.env.BILDER) await s.screenshot({ path: `${process.env.BILDER}/mehr.png`, fullPage: true });
    await zuUebungen(s); await s.getByText('1 Übung', { exact: true }).waitFor(); assert.equal(await s.locator('.bildkarte img').first().getAttribute('data-pfad'), 'bibliothek/1.svg', 'ruhige Skizze in der Liste');
    await s.locator('.bildkarte').first().click(); await s.getByRole('img', { name: 'Bewegtes Bild zu Neu' }).waitFor(); assert.equal(await s.getByRole('img', { name: 'Schritt für Schritt: Neu' }).count(), 1); assert.equal(await s.getByText('Video ansehen').count(), 0);
  });
  const yt = nr => `https://www.youtube.com/watch?v=${nr}`;
  await lauf('Videos zuordnen und Doppelte zusammenlegen', { person: inhaber, quellen: quellen(),
    uebungen: [uebung('ziel', { video: yt('aaaaaaaaaaa') }), uebung('falsch', { video: yt('bbbbbbbbbbb'), video_ab: 3 }), uebung('eigen', { video: yt('ccccccccccc'), video_ab: 7, video_bis: 9 }), uebung('V-1', { video: yt('ddddddddddd') }), uebung('V-2', { video_kommentar: yt('ggggggggggg') })],
    bewertungen: [{ uebung_id: 'V-1', sterne: 4, favorit_kinder: true, favorit_jugend: false, kommentar: 'Gut' }, { uebung_id: 'ziel', sterne: 2, favorit_kinder: false, favorit_jugend: true, kommentar: 'Alt' }],
    trainings: [{ id: 't1', person: ID, vorlage: false, titel: 'T', datum: '2027-01-02', beginn: null, minuten: 60, fokus: [], ziele: '', rueckblick: '' }], training_teile: [{ id: 'y1', training_id: 't1', pos: 1, block: 'h1', uebung_id: 'V-1', titel: '', minuten: 15, notiz: '', material: '' }, { id: 'y2', training_id: 't1', pos: 2, block: 'h2', uebung_id: 'V-1', titel: 'Meiner', minuten: 15, notiz: '', material: '' }] }, async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Mehr' }).first().click();
    const lies = async () => { await s.getByLabel('Datei').setInputFiles({ name: 'u.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'trainer-app-uebungen-1', quellen: [], uebungen: [], videos: { ziel: { video: yt('ddddddddddd'), ab: 5, extern: true }, falsch: null, eigen: { video: yt('ccccccccccc'), ab: 1, bis: 2 }, gibtesnicht: null }, kommentare: { ziel: yt('eeeeeeeeeee'), 'V-2': yt('fffffffffff'), gibtesnicht: yt('fffffffffff') }, texte: { ziel: { titel: 'Zusammen', variationen: '3 gegen 3' }, gibtesnicht: { titel: 'x' } }, doppelt: { 'V-1': 'ziel', 'V-2': 'gibtesnicht' } })) }); await s.getByRole('button', { name: 'Einlesen' }).click(); };
    await lies(); await s.getByText('0 neu, insgesamt 4. Vorlagen: 0. 3 Übungen ergänzt. 1 doppelte entfernt.').waitFor();
    const u = id => db.uebungen.find(x => x.id === id), v = id => [u(id).video, u(id).video_ab, u(id).video_bis, u(id).video_extern];
    assert.deepEqual(v('ziel'), [yt('ddddddddddd'), 5, null, true]); assert.deepEqual(v('falsch'), [null, null, null, false]);
    assert.deepEqual(v('eigen'), [yt('ccccccccccc'), 7, 9, false], 'eigener Ausschnitt bleibt');
    assert.deepEqual([u('ziel').video_kommentar, u('V-2').video_kommentar], [yt('eeeeeeeeeee'), yt('ggggggggggg')], 'vorhandener Kommentar bleibt');
    assert.ok(!u('V-1') && u('V-2'), 'nur mit Ziel entfernen'); assert.deepEqual(db.training_teile.map(x => [x.uebung_id, x.titel]), [['ziel', 'Übung V-1'], ['ziel', 'Meiner']], 'der bisherige Titel bleibt im Training stehen');
    assert.deepEqual([u('ziel').titel, u('ziel').variationen, u('ziel').beschreibung], ['Zusammen', '3 gegen 3', '']);
    const w = anfragen.find(a => a[0].endsWith('/bewertungen') && a[2] === 'POST')[1]; assert.deepEqual([w.uebung_id, w.sterne, w.favorit_kinder, w.favorit_jugend, w.kommentar], ['ziel', 2, true, true, 'Alt\nGut']);
    await lies(); await s.getByText('3 Übungen ergänzt.', { exact: false }).waitFor(); await s.getByText('1 doppelte entfernt').waitFor({ state: 'detached' });
  });
  await lauf('Übung erfassen, ändern und löschen', { person: inhaber, uebungen: viele().slice(0, 3), quellen: quellen(), trainings: [{ id: 't9', person: ID, vorlage: false, titel: 'Alt', datum: '2026-12-01', beginn: null, minuten: 60, fokus: [], ziele: '', rueckblick: '' }] }, async (s, anfragen, db) => {
    server.skizzen = []; await anmelden(s); await zuUebungen(s); await s.getByRole('link', { name: 'Neue Übung' }).click();
    await s.getByLabel('Titel').fill(' Dreieck '); await s.getByLabel('Für welchen Teil').selectOption('p1'); await s.getByRole('button', { name: 'Weiter' }).click(); await s.getByLabel('Ablauf').waitFor();
    const u = db.uebungen.at(-1); assert.deepEqual([u.titel, u.teil, u.person, u.quelle], ['Dreieck', 'p1', ID, null]);
    await s.getByLabel('Coaching').fill('Flach passen\nNachlaufen'); await s.getByRole('button', { name: 'Technik' }).click(); await s.getByLabel('Video der Übung').fill('http://x.test'); await s.getByText('muss mit https:// beginnen').waitFor();
    await s.getByLabel('Video mit Kommentar').fill('https://x.test/k');
    await s.getByLabel('Titel').fill(''); await s.getByText('bleibt der alte stehen').waitFor(); await s.getByLabel('Titel').fill('Dreieck gross'); await s.locator('.speicher').getByText('Gespeichert.').waitFor();
    assert.deepEqual([u.titel, u.coaching, u.fokus, u.video, u.video_kommentar], ['Dreieck gross', 'Flach passen\nNachlaufen', 'TE', null, 'https://x.test/k']);
    const png = Buffer.from(await s.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    await s.getByLabel('Skizze oder Foto').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await s.getByText('kann die App nicht lesen').waitFor();
    await s.getByLabel('Skizze oder Foto').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: png }); await s.getByText('Skizze gespeichert.').waitFor();
    assert.equal(u.skizzen.length, 1); assert.match(u.skizzen[0], /^bibliothek\/[\w-]+\.jpg$/); assert.deepEqual(server.skizzen, u.skizzen); await bild(s, 'erfassen', true);
    await s.getByLabel('In der Bibliothek').check(); await s.locator('.schalter').getByText('Gespeichert.').waitFor(); assert.equal(u.person, null); await s.getByLabel('In der Bibliothek').uncheck(); await s.waitForFunction(() => !document.querySelector('.schalter input').disabled); assert.equal(u.person, ID);
    await s.getByRole('button', { name: 'Änderungen zurücknehmen' }).click(); await s.waitForFunction(() => document.querySelector('#e-titel').value === 'Dreieck'); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.deepEqual([u.titel, u.coaching, u.skizzen.length], ['Dreieck', '', 1]);
    await s.getByRole('button', { name: 'Skizze entfernen' }).click(); await s.getByRole('button', { name: 'Wirklich löschen?' }).click(); await s.getByText('Skizze entfernt.').waitFor(); assert.ok(anfragen.some(a => a[2] === 'DELETE' && a[0].endsWith('/object/skizzen')), 'eigenes Bild ist ganz weg');
    await s.getByRole('link', { name: 'Übung', exact: true }).click(); await s.getByRole('button', { name: 'Als eigene kopieren' }).click(); await s.getByRole('heading', { name: 'Dreieck (Kopie)' }).waitFor(); assert.equal(db.uebungen.length, 5);
    await s.getByRole('button', { name: 'Übung löschen' }).click(); await s.getByRole('button', { name: 'Wirklich löschen?' }).click(); await s.getByText('4 Übungen', { exact: true }).waitFor(); assert.equal(db.uebungen.length, 4);
    await s.getByText('Filter', { exact: true }).click(); await s.getByLabel('Meine Auswahl').selectOption('eigene'); await s.getByText('1 Übung', { exact: true }).waitFor(); await bild(s, 'eigene');
    await s.goto(`${adresse}#erfassen/a`); await s.getByLabel('Ablauf').fill('Neu'); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.uebungen[0].beschreibung, 'Neu');
  });
  await lauf('Trainer ändert nur eigene Übungen', { person: { ...inhaber, rolle: 'trainer' }, uebungen: [...viele().slice(0, 2), uebung('meine', { person: ID, quelle: null })], quellen: quellen(), training_teile: [{ id: 'x1', training_id: 't9', pos: 1, block: 'h1', minuten: 20, uebung_id: 'meine', titel: '', material: '', notiz: '' }], trainings: [{ id: 't9', person: ID, vorlage: false, titel: 'Alt', datum: '2026-12-01', beginn: null, minuten: 60, fokus: [], ziele: '', rueckblick: '' }] }, async (s, anfragen, db) => {
    await anmelden(s); await zuUebungen(s); await s.goto(`${adresse}#uebung/a`); await s.getByRole('button', { name: 'Als eigene kopieren' }).waitFor(); assert.equal(await s.getByRole('link', { name: 'Übung ändern' }).count(), 0);
    await s.goto(`${adresse}#erfassen/a`); await s.getByText('kannst du nicht ändern').waitFor();
    await s.goto(`${adresse}#uebung/meine`); await s.getByRole('link', { name: 'Übung ändern' }).click(); await s.getByText('Die Übung steht in 1 Training').waitFor(); assert.equal(await s.getByText('In der Bibliothek').count(), 0);
    await s.getByRole('button', { name: 'Übung löschen' }).click(); await s.getByRole('button', { name: 'Wirklich löschen?' }).click(); await s.getByText('2 Übungen', { exact: true }).waitFor(); assert.equal(db.training_teile[0].titel, 'Übung meine', 'Titel bleibt im Training');
  });
  /* Trainings. Die Uhr steht auf Dienstag, 5. Januar 2027, 18:10. */
  const jetzt = '2027-01-05T18:10:00';
  const training = (id, mehr) => ({ id, person: ID, team_id: null, vorlage: false, fuer_alle: false, code: null, titel: '', datum: '2027-01-05', beginn: '18:00:00', minuten: 90, anzahl: null, fokus: [], ziele: '', rueckblick: '', ...mehr });
  const teil = (id, training_id, pos, block, minuten, mehr) => ({ id, training_id, pos, block, minuten, uebung_id: null, titel: '', organisation: null, beschreibung: null, coaching: null, variationen: null, material: '', notiz: '', ...mehr });
  const plan = () => ({ person: inhaber, uebungen: viele().slice(0, 3), quellen: quellen(), uhr: jetzt,
    trainings: [training('t1', { titel: 'Umschalten' }), training('alt', { datum: '2026-12-01' }), training('v1', { vorlage: true, fuer_alle: true, person: 'x', code: 'FCF-1', titel: 'Vorlage eins', datum: null, beginn: null })],
    training_teile: [teil('p1', 't1', 1, 'p1', 12, { titel: 'Fangen', material: 'Hütchen, Leibchen' }), teil('p2', 't1', 2, 'h1', 20, { uebung_id: 'a', notiz: 'Laut sein' }), teil('p3', 't1', 3, 'h1', 0, { uebung_id: 'c' }), teil('p4', 't1', 4, 'au', 5), teil('q1', 'v1', 1, 'h1', 30, { uebung_id: 'b', coaching: 'Eigener Text' })] });

  await lauf('Start mit Woche', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('heading', { name: 'Januar' }).waitFor(); await s.getByRole('heading', { name: 'Umschalten' }).waitFor(); await s.getByText('18:00 bis 18:37').waitFor();
    assert.equal(await s.locator('.tag[aria-pressed=true]').getAttribute('aria-label'), 'Dienstag, 5. Januar, heute, 1 Training'); await s.getByText('1 Übung fehlt').waitFor(); await bild(s, 'start');
    await s.getByRole('button', { name: 'Donnerstag, 7. Januar' }).click(); await s.getByRole('heading', { name: 'Kein Training geplant' }).waitFor(); await bild(s, 'start-frei');
    await s.getByRole('button', { name: 'Woche zurück' }).click(); await s.getByRole('heading', { name: 'Dezember 2026' }).waitFor(); await s.getByRole('button', { name: 'Heute' }).click(); await s.getByRole('heading', { name: 'Umschalten' }).waitFor();
    await s.getByRole('button', { name: 'Donnerstag, 7. Januar' }).click(); await s.getByRole('button', { name: 'Training planen' }).click(); await s.locator('.stand').waitFor(); assert.equal(db.trainings.at(-1).datum, '2027-01-07', 'neues Training am gewählten Tag');
    await s.getByRole('link', { name: 'Trainings' }).click(); await s.getByRole('button', { name: 'Donnerstag, 7. Januar, 1 Training' }).and(s.locator('[aria-pressed=true]')).waitFor(); await s.getByText('7 Übungen fehlen').waitFor();
    const thema = () => s.evaluate(() => document.documentElement.dataset.thema); assert.equal(await thema(), 'hell'); await s.getByRole('link', { name: 'Mehr', exact: true }).click(); await s.getByRole('button', { name: 'Hell oder dunkel' }).click(); assert.equal(await thema(), 'dunkel'); await s.getByRole('link', { name: 'Trainings', exact: true }).click(); await s.locator('.ort-start .woche').waitFor(); await bild(s, 'start-dunkel');
    await s.reload(); await s.getByRole('heading', { name: 'Umschalten' }).waitFor(); assert.equal(await thema(), 'dunkel', 'Wahl bleibt');
    await s.getByRole('link', { name: 'Alle Trainings' }).click(); await s.getByRole('heading', { name: 'Vergangen' }).waitFor();
  });
  await lauf('Big 4 einzeln statt als Set', (() => {
    const p = plan(), b4 = [1, 2].flatMap(n => ['FU', 'KN', 'HÜ', 'HA'].map(b => `B4-${b}${n}`));
    p.uebungen.push(...['B4-SET-A', ...b4].map(id => uebung(id, { teil: 'p1' }))); p.training_teile.splice(1, 0, teil('s1', 't1', 2, 'p1', 0, { uebung_id: 'B4-SET-A' })); p.training_teile.filter(x => x.training_id === 't1').forEach((x, i) => { x.pos = i + 1; });
    return p;
  })(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Mehr' }).first().click();
    const erste = ['B4-FU1', 'B4-KN1', 'B4-HÜ1', 'B4-HA1'], lies = async () => { await s.getByLabel('Datei').setInputFiles({ name: 'u.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'trainer-app-uebungen-1', quellen: [], uebungen: [], doppelt: { 'B4-SET-A': erste, 'B4-FU1': ['gibtesnicht', 'B4-KN1'] } })) }); await s.getByRole('button', { name: 'Einlesen' }).click(); };
    const vonT1 = () => db.training_teile.filter(x => x.training_id === 't1').sort((a, b) => a.pos - b.pos);
    await lies(); await s.getByText('1 doppelte entfernt').waitFor();
    assert.deepEqual(vonT1().map(x => [x.pos, x.uebung_id, x.titel || '']), [[1, null, 'Fangen'], ...erste.map((x, i) => [i + 2, x, '']), [6, 'a', ''], [7, 'c', ''], [8, null, '']]);
    assert.ok(!db.uebungen.some(u => u.id === 'B4-SET-A') && db.uebungen.some(u => u.id === 'B4-FU1'));
    await lies(); await s.getByText('1 doppelte entfernt').waitFor({ state: 'detached' }); await s.getByText('Fertig.', { exact: false }).waitFor(); assert.equal(vonT1().length, 8, 'zweites Mal ändert nichts');
    await s.getByRole('link', { name: 'Trainings' }).click(); await s.getByRole('button', { name: /Donnerstag, 7. Januar/ }).click(); await s.getByRole('button', { name: 'Training planen' }).click(); await s.locator('.stand').waitFor();
    const neu = db.training_teile.filter(x => x.training_id === db.trainings.at(-1).id && x.uebung_id).sort((a, b) => a.pos - b.pos);
    assert.deepEqual(neu.map(x => [x.block, x.uebung_id, x.minuten]), ['B4-FU2', 'B4-KN2', 'B4-HÜ2', 'B4-HA2'].map(x => ['p1', x, 0])); await bild(s, 'big4', true);
  });
  await lauf('Training planen', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('button', { name: 'Weiteres Training' }).click(); await s.locator('.stand').waitFor();
    await s.getByText('85 von 90 Minuten').waitFor();
    const neu = db.trainings.at(-1), z = n => s.locator('.zeitzeile').nth(n); assert.equal(neu.datum, '2027-01-05'); assert.equal(neu.person, ID); assert.equal(db.training_teile.filter(x => x.training_id === neu.id).length, 7);
    await s.getByLabel('Team', { exact: true }).selectOption('neu'); await s.getByLabel('Name des Teams').fill('FF-14'); await s.getByRole('button', { name: 'Team anlegen' }).click();
    await s.getByLabel('Thema').fill('Passen'); await s.getByLabel('Beginn').fill('18:30'); await s.getByLabel('Beginn').blur(); await s.getByRole('button', { name: 'Technik' }).click(); await s.getByText('Passen · SFV Jugend').waitFor(); await s.getByText('FF-14 · Anzahl fehlt · 18:30').waitFor(); await s.getByText('0 von 7 geplant').waitFor();
    await z(3).getByRole('button', { name: 'Hauptteil 1' }).click(); await s.getByRole('dialog', { name: 'Hauptteil 1' }).getByRole('link', { name: 'Alle passenden Übungen' }).click(); await s.getByRole('heading', { name: 'Übung wählen' }).waitFor();
    await s.getByText('1 Übung', { exact: true }).waitFor(); await bild(s, 'waehlen'); await s.locator('.karte').click(); await s.getByRole('button', { name: 'Diese Übung nehmen' }).click();
    await z(3).getByText('Rondo 1 gegen 1').waitFor(); await z(3).getByText('Noch nie').waitFor(); await s.getByText('1 von 7 geplant').waitFor(); await z(3).getByRole('button', { name: 'Hauptteil 1' }).click(); await z(3).getByRole('button', { name: 'Eine Minute mehr' }).click(); await s.getByText('86 von 90 Minuten').waitFor(); await bild(s, 'planen');
    await z(3).getByText('Anpassen').click(); await z(3).getByLabel('Minuten').fill('30'); await s.getByText('100 von 90 Minuten, 10 zu viel').waitFor();
    await z(3).getByLabel('Material').fill('4 Tore'); await z(3).getByLabel('Coaching').fill('Nur heute');
    await z(3).getByRole('button', { name: 'Nach oben' }).click(); await z(2).getByText('Rondo').waitFor();
    await s.getByRole('button', { name: 'Teil hinzufügen' }).click(); await s.getByRole('group', { name: 'Neuer Teil' }).getByRole('button', { name: 'Ausklang' }).click(); await s.waitForFunction(() => document.querySelectorAll('.zeitzeile').length === 8);
    await z(7).getByText('Anpassen').click(); await z(7).getByRole('button', { name: 'Teil löschen' }).click(); await z(7).getByRole('button', { name: 'Wirklich löschen?' }).click(); await s.waitForFunction(() => document.querySelectorAll('.zeitzeile').length === 7);
    await s.clock.runFor(2000); await s.locator('.speicher').getByText('Gespeichert.').waitFor();
    const teile = db.training_teile.filter(x => x.training_id === neu.id).sort((a, b) => a.pos - b.pos);
    assert.deepEqual(teile.map(x => x.pos), [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual([teile[2].uebung_id, teile[2].minuten, teile[2].material, teile[2].coaching, teile[2].beschreibung], ['a', 30, '4 Tore', 'Nur heute', null]);
    assert.deepEqual([neu.titel, neu.beginn, neu.fokus, neu.team_id], ['Passen', '18:30', ['TE'], db.teams[0].id]);
    await s.goto(`${adresse}#training/${neu.id}`); await s.getByText('18:30 bis 20:10').waitFor(); await s.getByText('Rondo 1 gegen 1').click(); await s.getByText('Nur heute').waitFor(); await bild(s, 'training', true);
    await s.getByRole('button', { name: 'Als Vorlage speichern' }).click(); await s.getByRole('heading', { name: 'Passen' }).waitFor(); assert.equal(db.trainings.at(-1).vorlage, true); assert.equal(db.trainings.at(-1).fuer_alle, false);
  });
  await lauf('Vorschläge ändern das Training und lassen sich zurücknehmen', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('button', { name: 'Weiteres Training' }).click(); await s.getByText('85 von 90 Minuten').waitFor();
    const id = db.trainings.at(-1).id, minuten = async () => { await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); return db.training_teile.filter(x => x.training_id === id).sort((a, b) => a.pos - b.pos).map(x => x.minuten); };
    await s.getByRole('button', { name: 'Mehr Spiel' }).click(); assert.deepEqual(await minuten(), [12, 8, 10, 10, 10, 30, 5]); await s.getByText('Spiel: 30 statt 20').waitFor(); assert.equal(await s.locator('.teil.neu').count(), 3); await bild(s, 'vorschlag');
    await s.getByRole('button', { name: 'Auf 90 Min. bringen' }).click(); assert.deepEqual(await minuten(), [12, 8, 10, 10, 10, 35, 5]); assert.equal(await s.getByRole('button', { name: 'Auf 90 Min. bringen' }).count(), 0);
    await s.getByRole('button', { name: '15 Min. kürzer' }).click(); assert.equal((await minuten()).reduce((a, b) => a + b), 75); assert.equal(db.trainings.at(-1).minuten, 75); await s.getByText('75 von 75 Minuten').waitFor();
    for (let i = 0; i < 3; i++) await s.getByRole('button', { name: 'Rückgängig' }).click();
    assert.deepEqual(await minuten(), [12, 8, 10, 15, 15, 20, 5]); assert.equal(db.trainings.at(-1).minuten, 90); assert.equal(await s.getByRole('button', { name: 'Rückgängig' }).count(), 0);
  });
  await lauf('Planen am Computer', { ...plan(), gross: true }, async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Ändern' }).click(); await s.getByRole('heading', { name: 'Dienstag, 5. Januar' }).waitFor();
    await s.getByRole('heading', { name: 'Ausklang' }).first().waitFor(); const training = s.getByRole('region', { name: 'Training' }), uebungen = s.getByRole('region', { name: 'Übungen' });
    await uebungen.getByLabel('Suchen').fill('Pässe'); await uebungen.getByRole('button', { name: /Pässe in die Tiefe/ }).click(); await training.locator('.zeitzeile').nth(3).getByText('Pässe in die Tiefe').waitFor(); await s.getByText('Alles geplant').waitFor();
    await training.locator('.teilkopf').nth(1).click(); await uebungen.getByRole('heading', { name: 'Hauptteil 1' }).waitFor(); await s.getByRole('region', { name: 'Teil anpassen' }).getByRole('button', { name: 'Eine Minute mehr' }).waitFor(); await bild(s, 'computer');
    await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.training_teile.find(x => x.id === 'p4').uebung_id, 'c'); await s.getByRole('button', { name: 'Rückgängig' }).click(); await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.training_teile.find(x => x.id === 'p4').uebung_id, null);
  });
  await lauf('Einpacken', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Einpacken' }).click(); await s.getByText('Noch 2 von 2').waitFor(); await s.getByRole('button', { name: 'Hütchen', exact: true }).click(); await s.getByText('Noch 1 von 2').waitFor();
    await s.getByRole('button', { name: 'Pumpe' }).click(); await s.getByLabel('Dazu packen').fill('10 Bälle'); await s.getByRole('button', { name: 'Hinzufügen' }).click(); await s.getByText('Noch 3 von 4').waitFor(); await bild(s, 'einpacken');
    await s.getByRole('button', { name: 'Leibchen entfernen' }).click(); await s.getByText('Noch 2 von 3').waitFor(); await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.training_teile[0].material, 'Hütchen\nPumpe\n10 Bälle');
    await s.reload(); await s.getByText('Noch 2 von 3').waitFor(); assert.equal(await s.getByRole('button', { name: 'Hütchen', exact: true }).getAttribute('aria-pressed'), 'true', 'Haken bleibt');
  });
  await lauf('Aufstellen', (() => { const p = plan(); p.uebungen[2].titel = '4 gegen 2 im Quadrat'; p.uebungen[2].material = '4 Hütchen, Pumpe'; p.uebungen[1].titel = 'Passfolge'; p.training_teile[3].uebung_id = 'b'; return p; })(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Aufstellen' }).click(); await s.getByRole('heading', { name: 'Fangen' }).waitFor(); await s.getByText('keine Übung aus der Sammlung').waitFor();
    const text = s.locator('#tafel-text'), weiter = () => s.getByRole('link', { name: 'Nächster Teil' }).click(), gut = async t => { await s.waitForFunction(x => document.querySelector('#tafel-text')?.textContent === x, t); };
    await weiter(); await gut('7 Felder, niemand steht draussen'); await s.getByText('Aus dem Titel geschätzt').waitFor(); await s.getByRole('button', { name: 'Eine Person mehr' }).click(); await gut('7 Felder, 1 wechselt ab'); await bild(s, 'tafel-viele');
    await weiter(); await gut('2 Felder, 3 wechseln ab'); await s.getByText('Material: 8 Hütchen, Pumpe').waitFor(); await s.getByRole('button', { name: 'Eine Person mehr' }).click(); await gut('3 Felder, niemand steht draussen'); await bild(s, 'tafel-ring');
    await weiter(); await s.getByRole('button', { name: '4 gegen 4' }).click(); await gut('2 Felder, niemand steht draussen'); assert.equal(await s.locator('.tafel circle').count(), 16); await bild(s, 'tafel-spiel');
    await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.deepEqual([db.trainings[0].anzahl, db.uebungen[1].aufstellung, db.uebungen[1].gruppe_a, db.uebungen[1].gruppe_b], [16, 'spiel', 4, 4]);
    await s.goto(`${adresse}#einpacken/t1`); await s.getByText('Gerechnet für 16 Personen').waitFor(); await s.getByRole('button', { name: '12 Hütchen' }).waitFor(); assert.equal(await s.getByRole('button', { name: 'Hütchen', exact: true }).count(), 0); await bild(s, 'einpacken-tafel');
    await s.goto(`${adresse}#erfassen/b`); await s.getByLabel('Aufstellung').selectOption('lauf'); await s.getByLabel('Gruppe oder Team A').fill('5'); await s.getByText('mit 14 Personen aus: 2 Bahnen').waitFor(); await s.getByLabel('Material pro Feld').fill('5 Stangen'); await bild(s, 'tafel-angaben', true);
    await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.deepEqual([db.uebungen[1].aufstellung, db.uebungen[1].gruppe_a, db.uebungen[1].material], ['lauf', 5, '5 Stangen']);
    await s.goto(`${adresse}#einpacken/t1`); await s.getByRole('button', { name: '15 Stangen' }).waitFor();
  });
  await lauf('Varianten einer Spielidee', (() => {
    const p = plan(), v = (n, tore, bild) => ({ titel: `${n} gegen ${n} auf ${tore}`, spieler: `${n} gegen ${n}`, tore, a: n, b: n, feld: `F und E: ${n * 5} × 15 m`, skizzen: [bild] });
    p.uebungen.push(uebung('idee', { titel: 'Freies Spiel', teil: 'sf', skizzen: ['bibliothek/bewegt-x.svg', 'bibliothek/v3.jpg'], varianten: [v(2, 'Tore', 'bibliothek/v2.jpg'), v(3, 'Tore', 'bibliothek/v3.jpg'), v(3, 'Minitore', 'bibliothek/v3m.jpg'), v(4, 'Minitore', 'bibliothek/v4m.jpg')] }));
    return p; })(), async (s, anfragen, db) => {
    await anmelden(s); await zuUebungen(s); await s.evaluate(() => { location.hash = 'uebung/idee'; }); const knopf = n => s.getByRole('button', { name: n, exact: true });
    await s.getByRole('heading', { name: 'Freies Spiel' }).waitFor(); assert.equal(await knopf('3 gegen 3').getAttribute('aria-pressed'), 'true'); await bild(s, 'variante', true);
    await knopf('4 gegen 4').click(); await s.getByText('20 × 15 m').waitFor(); assert.equal(await knopf('Minitore').getAttribute('aria-pressed'), 'true', 'Tore wechseln mit'); assert.deepEqual(await s.locator('.skizzen img').evaluateAll(l => l.map(b => b.dataset.pfad)), ['bibliothek/bewegt-x.svg', 'bibliothek/v4m.jpg']);
    await knopf('Tore').click(); await s.getByText('10 × 15 m').waitFor(); assert.equal(await knopf('2 gegen 2').getAttribute('aria-pressed'), 'true');
    await s.evaluate(() => { const x = bib.roh.teile.find(y => meins(trainingVon(y.training_id)) && !trainingVon(y.training_id).vorlage); trainingVon(x.training_id).anzahl = 12; window.teil = x.id; location.hash = `planen/${x.training_id}/${x.id}/idee`; });
    await knopf('Diese Übung nehmen').waitFor(); assert.equal(await knopf('3 gegen 3').getAttribute('aria-pressed'), 'true', '12 Personen: 3 gegen 3');
    await knopf('Minitore').click(); await knopf('Diese Übung nehmen').click(); await s.waitForFunction(() => bib.roh.teile.find(y => y.id === window.teil).titel === '3 gegen 3 auf Minitore');
    assert.deepEqual(await s.evaluate(() => { const x = bib.roh.teile.find(y => y.id === window.teil); return [uebungImTeil(x).skizzen, tafelAngabe(uebungImTeil(x)).a]; }), [['bibliothek/bewegt-x.svg', 'bibliothek/v3m.jpg'], 3]);
    await s.locator('.teil.neu .teilkopf').click(); await knopf('4 gegen 4').first().click(); await s.waitForFunction(() => bib.roh.teile.find(y => y.id === window.teil).titel === '4 gegen 4 auf Minitore'); await bild(s, 'variante-planen', true);
    for (let i = 0; i < 40 && !db.training_teile.some(x => x.titel === '4 gegen 4 auf Minitore'); i++) await s.waitForTimeout(50);
    assert(db.training_teile.some(x => x.titel === '4 gegen 4 auf Minitore'), 'gespeichert');
  });
  await lauf('Kurzhilfe beim Planen', (() => { const p = plan(); p.uebungen.push(uebung('d', { titel: '5 gegen 5 auf Tore' }), uebung('e', { titel: 'Passen zu zweit', aufstellung: 'gruppe', gruppe_a: 2 }), uebung('f', { titel: 'Rondo klein', teil: 'sf' }), uebung('g', { titel: '4 gegen 4 auf Tore' })); p.uebungen[2].titel = '4 gegen 2 im Quadrat'; p.trainings[0].anzahl = 12; p.training_teile.splice(1, 0, teil('p5', 't1', 2, 'sp', 30, { uebung_id: 'd' })); p.training_teile.slice(0, 5).forEach((x, i) => { x.pos = i + 1; }); return p; })(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Ändern' }).click(); const feld = s.getByLabel('Was ist anders?'), karte = s.getByRole('region', { name: 'Vorschlag' }), frage = async t => { await feld.fill(t); await feld.press('Enter'); }, ja = () => s.getByRole('button', { name: 'Übernehmen' }).click();
    await frage('es sind leider nur acht da'); await karte.getByText('Angepasst auf 8 Personen').waitFor(); await karte.getByText('12 auf 8').waitFor(); await karte.getByText('Statt 5 gegen 5 auf Tore').waitFor(); await bild(s, 'kurzhilfe'); assert.equal(db.trainings[0].anzahl, 12, 'erst nach dem Übernehmen');
    await ja(); await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.trainings[0].anzahl, 8); assert.equal(db.training_teile.find(x => x.id === 'p5').uebung_id, 'g', 'ein Spiel wird durch ein Spiel ersetzt');
    await s.getByRole('button', { name: 'Rückgängig' }).click(); await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.deepEqual([db.trainings[0].anzahl, db.training_teile.find(x => x.id === 'p5').uebung_id], [12, 'd']);
    await frage('2 fehlen'); await karte.getByText('12 auf 10').waitFor(); await s.getByRole('button', { name: 'Verwerfen' }).click(); assert.equal(await karte.count(), 0);
    await frage('Nur 60 Minuten'); await karte.getByText('Neu 60 Minuten').waitFor(); await ja(); await s.getByText('60 von 60 Minuten').waitFor();
    await frage('15 Minuten kürzer'); await karte.getByText('Neu 45 Minuten').waitFor(); await frage('mehr Spiel bitte'); await karte.getByRole('heading', { name: 'Mehr Spiel' }).waitFor();
    await frage('andere Übung'); await s.getByText('Tippe zuerst den Teil an').waitFor(); await s.locator('[data-teil=p2] .teilkopf').click(); await frage('andere Übung'); await karte.getByText('Eine Übung tauschen').waitFor(); await ja(); await s.clock.runFor(1500); await s.waitForFunction(() => !offen.size && !laeuft); assert.ok(!['a', null].includes(db.training_teile.find(x => x.id === 'p2').uebung_id));
    await frage('mach es lustiger'); await s.getByRole('link', { name: 'Mit Claude besprechen' }).waitFor(); await bild(s, 'kurzhilfe-claude');
  });
  await lauf('Trainings vom FC Frauenfeld', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Mehr' }).first().click(); await s.getByLabel('Welches Team trainierst du?').selectOption('FF14'); await s.getByText('Mi 18:00, Fr 17:30').waitFor(); assert.deepEqual([db.teams[0].name, db.teams[0].fcf_team], ['FF14', 'FF14']); await bild(s, 'verein-mehr', true);
    await s.getByRole('link', { name: 'Trainings' }).click(); await s.getByRole('button', { name: 'Mittwoch, 6. Januar' }).click(); await s.getByText('FC Frauenfeld: Winterpause bis Mittwoch, 6. Januar.').waitFor(); await s.getByRole('heading', { name: 'Kein Training geplant' }).waitFor();
    await s.getByRole('button', { name: 'Freitag, 8. Januar, 1 noch zu planen' }).click(); await s.getByRole('heading', { name: 'FF14' }).waitFor(); await s.getByText('17:30 bis 19:00 · Kunstrasen · FC Frauenfeld').waitFor(); await bild(s, 'verein-start');
    await s.getByRole('button', { name: 'Training planen' }).click(); await s.locator('.stand').waitFor(); const neu = db.trainings.at(-1); assert.deepEqual([neu.datum, neu.team_id, neu.beginn, neu.minuten], ['2027-01-08', db.teams[0].id, '17:30:00', 90]);
    await s.getByRole('link', { name: 'Trainings' }).click(); await s.getByRole('button', { name: 'Freitag, 8. Januar, 1 Training' }).waitFor(); assert.equal(await s.getByText('Noch nicht geplant.').count(), 0);
    await s.getByRole('link', { name: 'Mehr' }).first().click(); await s.getByRole('button', { name: 'Entfernen' }).click(); await s.getByRole('button', { name: 'Wirklich entfernen?' }).click(); await s.getByText('Entfernt.').waitFor(); assert.equal(db.teams[0].fcf_team, null);
  });
  await lauf('Wer kommt ins Training', { ...plan(), teams: [{ id: 'v1', person: ID, name: 'FF14', fcf_team: 'FF14' }] }, async (s, anfragen, db) => {
    const mehr = () => s.getByRole('link', { name: 'Mehr' }).first().click(), code = t => s.getByLabel('Code', { exact: true }).fill(t), verbinden = () => s.getByRole('button', { name: 'Verbinden' }).click();
    await anmelden(s); await mehr(); await code('falsch'); await verbinden(); await s.getByText('Das ist kein Code').waitFor(); assert.equal(db.verein_zugang.length, 0); await bild(s, 'anmeldung-mehr', true);
    await code(`fcf_${'b'.repeat(64)}`); await verbinden(); await s.getByText('Der Code gilt nicht mehr').waitFor(); await s.getByRole('button', { name: 'Entfernen' }).last().click(); await s.getByRole('button', { name: 'Wirklich entfernen?' }).click(); db.verein_zugang.length = 0;
    await code(`fcf_${'a1'.repeat(32)}`); await verbinden(); await s.getByText('Verbunden. 1 Trainings gefunden.').waitFor();
    await s.getByRole('link', { name: 'Trainings' }).click(); await s.getByRole('button', { name: 'Freitag, 8. Januar, 1 noch zu planen' }).click(); await s.getByText('3 kommen · 1 abgemeldet · 1 offen · 2 Trainer').click(); await s.getByText('Dabei: Lea, Mia K., Mia L.').waitFor(); await bild(s, 'anmeldung-start');
    await s.getByRole('button', { name: 'Training planen' }).click(); await s.locator('.stand').waitFor(); assert.equal(db.trainings.at(-1).anzahl, 3);
    await s.getByText('FF14 · 3 Personen · 2 Trainer · 17:30').click(); await s.getByLabel('Anzahl Personen').fill('12'); await s.getByLabel('Anzahl Personen').blur(); await s.getByRole('button', { name: 'Mit 3 Personen planen' }).click(); assert.equal(await s.getByLabel('Anzahl Personen').inputValue(), '3'); await bild(s, 'anmeldung-planen');
    await s.clock.runFor(3000); await s.locator('.speicher').getByText('Gespeichert.').waitFor();
    await s.evaluate(id => { location.hash = `umbau/${id}`; }, db.trainings.at(-1).id); await s.getByRole('button', { name: '2 Trainer sind angemeldet', pressed: true }).waitFor(); await s.getByRole('button', { name: '¼ Platz' }).click(); await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.trainings.at(-1).platz.trainer, undefined, 'folgt der Anmeldung');
    assert.ok(!await s.evaluate(async () => { let t = JSON.stringify(localStorage); for (const n of await caches.keys()) { const c = await caches.open(n); for (const k of await c.keys()) t += await (await c.match(k)).text(); } return /Mia K|fcf_a1/.test(t); }), 'Namen und Code bleiben nicht auf dem Gerät');
  });
  await lauf('Claude verbinden und trennen', plan(), async (s, anfragen) => {
    server.oauth = { adresse: 'https://boese.test/x', grants: [{ client: { id: 'c', name: 'Claude' }, scopes: [], granted_at: '2027-01-01T08:00:00Z' }] };
    await s.context().route('https://claude.ai/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Claude</title>' }));
    await s.goto(`${adresse}?authorization_id=nr1`); await anmelden(s); await s.getByText('kommt nicht von Claude').waitFor(); assert.equal(server.oauth.antwort, 'deny'); assert.ok(!s.url().includes('authorization_id')); await s.getByRole('button', { name: 'Zur App' }).click(); await s.getByRole('heading', { name: 'Umschalten' }).waitFor();
    server.oauth.adresse = 'https://claude.ai/api/mcp/auth_callback'; await s.goto(`${adresse}?authorization_id=nr1`); await s.getByRole('heading', { name: 'Claude darf nicht' }).waitFor(); await bild(s, 'claude-erlauben', true);
    await s.getByRole('button', { name: 'Erlauben' }).click(); await s.waitForURL('https://claude.ai/**'); assert.equal(server.oauth.antwort, 'approve');
    await s.goto(adresse); await s.getByRole('link', { name: 'Mehr' }).first().click(); await s.getByRole('heading', { name: 'Mit Claude verbunden' }).waitFor(); await bild(s, 'claude-mehr', true); await s.getByRole('button', { name: 'Trennen' }).click(); await s.getByRole('button', { name: 'Wirklich trennen?' }).click(); await s.getByRole('heading', { name: 'Mit Claude verbunden' }).waitFor({ state: 'hidden' });
  });
  await lauf('Änderung von Claude annehmen oder zurücknehmen', (() => { const p = plan(); Object.assign(p.trainings[0], { aus_claude: '2027-01-05T17:00:00Z', vorher_id: 't1' }); Object.assign(p.trainings[1], { datum: '2027-01-06', aus_claude: '2027-01-05T17:00:00Z', vorher_id: null }); return p; })(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByText('Von Claude geändert').waitFor(); await bild(s, 'claude-start'); await s.getByRole('button', { name: 'Zurücknehmen' }).click(); await s.getByRole('heading', { name: 'Vorher' }).waitFor(); assert.equal(await s.getByText('Von Claude').count(), 0);
    await s.getByRole('button', { name: 'Mittwoch, 6. Januar, 1 Training' }).click(); await s.getByText('Von Claude angelegt').waitFor(); assert.equal(await s.getByRole('button', { name: 'Zurücknehmen' }).count(), 0); await s.getByRole('button', { name: 'Passt so' }).click(); await s.clock.runFor(1500); await s.waitForFunction(() => !offen.size && !laeuft); assert.equal(db.trainings[1].aus_claude, null); assert.equal(await s.getByText('Von Claude').count(), 0);
    await s.getByRole('button', { name: 'Donnerstag, 7. Januar' }).click(); assert.match(decodeURIComponent(await s.getByRole('link', { name: 'Mit Claude' }).getAttribute('href')), /^https:\/\/claude\.ai\/new\?q=Plane mit mir das Training vom Donnerstag, 7\. Januar 2027/); await bild(s, 'claude-frei');
  });
  await lauf('Aus Vorlage starten und löschen', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('button', { name: 'Freitag, 8. Januar' }).click(); await s.getByRole('link', { name: 'Aus Vorlage' }).click(); await s.getByText('Vorlage eins').click(); assert.equal(await s.getByRole('link', { name: 'Ändern' }).count(), 0, 'fremde Vorlage nicht ändern');
    await s.getByRole('button', { name: /^Training für Fr.* daraus machen$/ }).click(); await s.getByRole('heading', { name: 'Vorlage eins' }).waitFor(); await s.getByText('30 von 90 Minuten').waitFor();
    const neu = db.trainings.at(-1); assert.deepEqual([neu.vorlage, neu.fuer_alle, neu.person, neu.beginn, neu.code, neu.datum], [false, false, ID, '18:00:00', null, '2027-01-08']); assert.equal(db.training_teile.at(-1).coaching, 'Eigener Text'); assert.notEqual(db.training_teile.at(-1).id, 'q1');
    await s.getByRole('link', { name: 'Trainings' }).click(); await s.getByRole('link', { name: 'Ansehen' }).click(); await s.getByRole('button', { name: 'Training löschen' }).click(); await s.getByRole('button', { name: 'Wirklich löschen?' }).click();
    await s.getByRole('heading', { name: 'Kein Training geplant' }).waitFor(); assert.ok(!db.trainings.includes(neu));
  });
  await lauf('Auf dem Platz mit Uhr, dann Rückblick', { ...plan(), dunkel: true }, async (s, anfragen, db) => {
    await s.evaluate(() => { window.gesagt = []; Object.defineProperty(window, 'speechSynthesis', { value: { speak: a => gesagt.push(a.text), cancel() {}, getVoices: () => [] } }); });
    await anmelden(s); await s.getByRole('link', { name: 'Auf den Platz' }).click(); const knopf = n => s.getByRole('button', { name: n, exact: true }), teil = n => s.getByRole('button', { name: `${n} Teil` }), rest = async () => { const [m, k] = (await s.getByRole('timer').innerText()).split(':').map(Number); return m * 60 + k; };
    await s.getByRole('heading', { name: 'Fangen' }).waitFor(); await s.getByText('Teil 1 von 3').waitFor(); assert.match(await s.getByRole('timer').innerText(), /^0[12]:/); assert.equal(await s.getByText('Tippe einmal').count(), 0, 'Das Tippen auf «Auf den Platz» schaltet den Ton frei');
    /* Eine Minute vor dem Wechsel kommt die Ansage, genau einmal. */
    for (let k = 0; k < 13; k++) await s.clock.runFor(10000); await s.getByRole('heading', { name: 'Rondo 1 gegen 1' }).waitFor(); const gesagt = (await s.evaluate(() => window.gesagt)).filter(x => x.trim()); assert.equal(gesagt.length, 1); assert.match(gesagt[0], /^Noch eine Minute\. Danach: .*Rondo 1 gegen 1/);
    /* Eine Karte pro Übung: mit dem Pfeil oder durch Wischen. */
    await s.getByText('Übung 1 von 2').waitFor(); await s.getByText('Laut sein').waitFor(); await s.getByRole('link', { name: 'Video ansehen' }).waitFor(); await bild(s, 'platz');
    await knopf('Nächste Übung').click(); await s.getByText('Übung 2 von 2').waitFor(); await s.waitForFunction(() => { const k = document.querySelectorAll('.platzkarte')[1].getBoundingClientRect(); return Math.abs(k.left - 16) < 3; }); await s.getByRole('heading', { name: 'Pässe in die Tiefe' }).waitFor();
    await s.evaluate(() => document.querySelector('.karten').scrollTo({ left: 0, behavior: 'instant' })); await s.waitForTimeout(100); await s.clock.runFor(500); await s.getByText('Übung 1 von 2').waitFor();
    for (const [breite, hoehe] of [[375, 667], [844, 390], [390, 844]]) { await s.setViewportSize({ width: breite, height: hoehe }); await s.waitForTimeout(150); assert.ok(await s.evaluate(() => document.documentElement.scrollHeight - innerHeight) <= 1, `${breite} × ${hoehe} passt auf einen Bildschirm`); await bild(s, `platz-${breite}`); }
    await knopf('Pause').click(); await knopf('Weiterlaufen').waitFor(); const steht = await rest(); await s.clock.runFor(5000); assert.equal(await rest(), steht); await knopf('Weiterlaufen').click(); await s.clock.runFor(1000); assert.ok(steht - await rest() <= 3, 'läuft nach der Pause weiter');
    /* Blättern hält die Uhr nicht an. */
    const davor = await rest(); await teil('Nächster').click(); await s.getByRole('heading', { name: 'Ausklang' }).waitFor(); await s.getByText('Jetzt läuft:').waitFor(); await s.clock.runFor(10000); const danach = davor - await rest(); assert.ok(danach >= 9 && danach <= 14, `Uhr läuft weiter: ${danach}`);
    await knopf('Zurück zu jetzt').click(); await s.getByRole('heading', { name: 'Rondo 1 gegen 1' }).waitFor();
    await teil('Nächster').click(); await knopf('Ab hier weiter').click(); await s.getByText('früher als geplant').waitFor(); assert.ok(await rest() > 290); await bild(s, 'platz-verschoben');
    await knopf('Der Uhrzeit folgen').click(); await s.getByRole('heading', { name: 'Rondo 1 gegen 1' }).waitFor();
    await teil('Nächster').click(); await s.getByRole('link', { name: 'Zum Rückblick' }).click(); await s.getByRole('heading', { name: 'Wie war es?' }).waitFor();
    await s.getByRole('group', { name: /Rondo/ }).getByRole('button', { name: '5 Sterne' }).click(); await s.getByText('Gespeichert.').waitFor(); assert.equal(anfragen.filter(a => a[0].endsWith('/bewertungen') && a[2] === 'POST').at(-1)[1].sterne, 5);
    await s.getByLabel('Rückblick, nur für dich').fill('Mehr Bälle'); await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); await bild(s, 'rueckblick'); assert.equal(db.trainings[0].rueckblick, 'Mehr Bälle');
  });
  await lauf('Merken auf dem Platz, auch ohne Netz', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Auf den Platz' }).click(); const knopf = n => s.getByRole('button', { name: n, exact: true }), plus = () => knopf('Merken und mehr').click(); await s.getByRole('heading', { name: 'Fangen' }).waitFor();
    await plus(); await s.getByText('Zu: Aufwärmen, Fangen').waitFor(); await bild(s, 'merken'); await knopf('Feld grösser').click(); await s.getByText('Notiert: Feld grösser').waitFor(); await s.waitForFunction(() => !wartend.size); assert.deepEqual([db.platz_notizen[0].text, db.platz_notizen[0].teil, db.platz_notizen[0].uebung_id], ['Feld grösser', 'Aufwärmen, Fangen', null]); await bild(s, 'merken-hinweis');
    await knopf('Zurücknehmen').click(); await s.waitForFunction(() => !bib.roh.notizen.length); await s.waitForTimeout(100); assert.equal(db.platz_notizen.length, 0);
    /* Die Notiz gehört zur Übung, die zu sehen ist. */
    await s.getByRole('button', { name: 'Nächster Teil' }).click(); await plus(); await s.getByText('Zu: Hauptteil 1, Rondo 1 gegen 1').waitFor(); await knopf('Notiz').click(); await s.getByLabel('Notiz').fill('Mehr <b>Tore</b>'); await knopf('Sichern').click(); await s.waitForFunction(() => !wartend.size); assert.deepEqual([db.platz_notizen[0].text, db.platz_notizen[0].uebung_id], ['Mehr <b>Tore</b>', 'a']);
    /* Ohne Netz bleibt alles auf dem Gerät, auch das Bild. */
    s.ohneNetz = true; await plus(); await knopf('Zu schwer').click(); await plus(); await s.getByLabel('Bild vom Aufbau').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }); await s.getByText('Notiert: Bild').waitFor();
    await s.waitForFunction(() => wartend.size === 2); assert.equal(db.platz_notizen.length, 1); assert.equal(await s.evaluate(async () => { wartend.clear(); const r = await notizenDazu({ ich: bib.ich }); return r.notizen.length; }), 2, 'übersteht einen Neustart');
    s.ohneNetz = false; await s.clock.runFor(21000); await s.waitForFunction(() => !wartend.size); assert.equal(db.platz_notizen.length, 3); const mitBild = db.platz_notizen.find(n => n.bild); assert.equal(mitBild.bild, `${ID}/platz-${mitBild.id}.jpg`);
    await s.evaluate(() => { location.hash = 'rueckblick/t1'; }); await s.getByRole('heading', { name: 'Notizen vom Platz' }).waitFor(); await s.getByText('Mehr <b>Tore</b>').waitFor(); await s.getByRole('img', { name: /^Bild vom Platz/ }).waitFor(); await bild(s, 'merken-rueckblick', true);
    await knopf('Löschen: Zu schwer').click(); await s.getByText('Nochmals tippen').waitFor(); assert.equal(db.platz_notizen.length, 3); await knopf('Wirklich löschen?').click(); await s.getByText('Zu schwer').waitFor({ state: 'detached' }); await s.waitForTimeout(100); assert.equal(db.platz_notizen.length, 2);
    await s.evaluate(() => { location.hash = 'uebung/a'; }); await s.getByRole('heading', { name: 'Deine Notizen vom Platz' }).waitFor(); await s.evaluate(() => { location.hash = 'training/t1'; }); await s.getByRole('heading', { name: 'Notizen vom Platz' }).waitFor();
  });
  const fuerWerke = plan(); fuerWerke.uebungen.push(uebung('SK-1', { titel: 'Schere', gruppe: 'Ballhandling/Skills · Finten' }), uebung('SK-2', { titel: 'Ticktack', gruppe: 'Ballhandling/Skills · Ballkontrolle' }), ...['FU', 'KN', 'HÜ', 'HA'].map((b, i) => uebung(`B4-${b}1`, { titel: `Big ${b}`, organisation: i ? '25 Sekunden' : '25 Sekunden pro Bein' })));
  await lauf('Helfer auf dem Platz', fuerWerke, async (s, anfragen, db) => {
    await s.evaluate(() => { window.gesagt = []; Object.defineProperty(window, 'speechSynthesis', { value: { speak: a => gesagt.push(a.text), cancel() {}, getVoices: () => [] } }); });
    await anmelden(s); await s.getByRole('link', { name: 'Auf den Platz' }).click(); const werk = s.locator('dialog.werk'), knopf = n => werk.getByRole('button', { name: n, exact: true }), auf = async n => { await s.getByRole('button', { name: 'Merken und mehr' }).click(); await s.locator('.merkblatt').getByRole('button', { name: n, exact: true }).click(); await werk.waitFor(); }, zu = async () => { await knopf('Schliessen').click(); await werk.waitFor({ state: 'detached' }); }, uhr = () => werk.getByRole('timer').innerText(), sagte = t => s.evaluate(x => gesagt.includes(x), t);
    await auf('Shotclock'); await bild(s, 'werk-wahl'); await werk.getByRole('group', { name: 'Team 2' }).getByRole('button', { name: 'Blau' }).click(); await werk.getByRole('group', { name: 'Team 1' }).getByRole('button', { name: 'Gelb', pressed: true }).waitFor(); await werk.getByRole('group', { name: 'Dauer in Minuten' }).getByRole('button', { name: '2' }).click(); await knopf('Anpfiff').click();
    await s.clock.runFor(3000); await knopf('Tor für Gelb').click(); await knopf('Tor für Blau').click(); await knopf('Tor für Blau').click(); assert.ok(await sagte('1 zu 2')); await knopf('Tor zurück').click(); await bild(s, 'werk-match'); await s.setViewportSize({ width: 844, height: 390 }); await bild(s, 'werk-quer'); assert.ok(await s.evaluate(() => { const f = document.querySelector('.werkflaeche'); return f.scrollHeight - f.clientHeight <= 1; }), 'quer ohne Scrollen'); await s.setViewportSize({ width: 390, height: 844 });
    await s.clock.runFor(10300); await werk.getByText('Ballwechsel').waitFor(); assert.ok(await sagte('Ballwechsel'));
    await knopf('Pause').click(); const steht = await uhr(); await s.clock.runFor(4000); assert.equal(await uhr(), steht); await knopf('Weiter').click();
    /* Wechselt der Teil im Hintergrund, bleibt das Spiel offen. */
    for (let k = 0; k < 12; k++) await s.clock.runFor(10000); await knopf('Neues Spiel').waitFor(); assert.ok(await sagte('Abpfiff. 1 zu 1')); assert.equal(await uhr(), '00:00'); await bild(s, 'werk-ende'); await zu();
    await s.getByText('Notiert: Shotclock: Gelb 1, Blau 1').waitFor(); await s.waitForFunction(() => !wartend.size); assert.equal(db.platz_notizen[0].text, 'Shotclock: Gelb 1, Blau 1');
    await auf('Kommando'); await knopf('Los').click(); await s.clock.runFor(5200); assert.ok(await s.evaluate(() => gesagt.filter(x => TEAMFARBEN.includes(x)).length) >= 2); await bild(s, 'werk-ruf'); await werk.getByText('Tippen: Stopp').click(); await zu();
    await auf('Stoppuhr'); await knopf('Start').click(); await s.clock.runFor(2500); await knopf('Stopp').click(); assert.match(await uhr(), /^[23],\d$/); await bild(s, 'werk-stoppuhr'); await zu();
    await auf('Skills'); await werk.getByRole('button', { name: 'Nächster Skill' }).click(); await s.clock.runFor(300); assert.ok(await sagte('Schere') && await sagte('Ticktack')); await bild(s, 'werk-skills'); await zu();
    await auf('Big 4'); await werk.getByText('1 von 4 · Seite 1 von 2').waitFor(); await knopf('Start').click(); await bild(s, 'werk-big4'); await s.clock.runFor(25500); await werk.getByText('Seite 2 von 2 · Bereit machen').waitFor(); assert.ok(await sagte('Seite wechseln')); await s.clock.runFor(31000); await werk.getByText('2 von 4').waitFor();
    for (let k = 0; k < 3; k++) await knopf('Nächste').click(); await s.clock.runFor(200); await werk.getByText('Alle vier sind gemacht.').waitFor();
    /* Zurück aus der Platzansicht: das Fenster geht mit zu. */
    await s.evaluate(() => { location.hash = ''; }); await werk.waitFor({ state: 'detached' });
  });
  const fuerUmbau = plan(), ecken = [['f', 0, 0, 20, 15], ['k', 0, 0, 'e'], ['k', 20, 0, 'e'], ['k', 0, 15, 'e'], ['k', 20, 15, 'e'], ['l', 10, 0, 10, 15], ['k', 10, 0, 'e'], ['k', 10, 15, 'e'], ['h', 15, 5]];
  Object.assign(fuerUmbau.uebungen.find(u => u.id === 'a'), { aufbau: { b: 20, h: 15, p: 4, e: [...ecken, ['m', 0, 7, 'l'], ['m', 20, 7, 'r'], ['p', 5, 5, 'r', 1]] } }); Object.assign(fuerUmbau.uebungen.find(u => u.id === 'c'), { aufbau: { b: 30, h: 20, p: 8, e: [['k', 10, 5, ''], ['k', 20, 5, 'y'], ['g', 30, 10, 'r']] } });
  Object.assign(fuerUmbau.trainings[0], { anzahl: 16, platz: null }); Object.assign(fuerUmbau.training_teile.find(x => x.id === 'p3'), { block: 'h2', minuten: 20 });
  await lauf('Umbau planen', fuerUmbau, async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Umbau' }).click(); await s.getByRole('heading', { name: 'Vor dem Training aufbauen' }).waitFor(); await bild(s, 'umbau', true);
    await s.getByText('Gummiteller').first().waitFor(); await s.getByText('gelbe Pylonen').first().waitFor(); await s.getByText('hohe Pylonen').first().waitFor(); await s.getByRole('button', { name: 'Ganzer Platz' }).click(); await s.getByText('Kein Umbau nötig.').waitFor();
    await s.locator('.umbauliste button').nth(2).click(); await s.getByText('Pylonentore statt Minitore').waitFor(); await s.getByText('4 Felder, 20 × 15 m, je 4 Personen').waitFor(); assert.deepEqual(await s.locator('.umbaubild .mass').allTextContents().then(l => l.sort()), ['15 m', '20 m']);
    await s.locator('.umbauliste button').nth(3).click(); await s.getByText('8 Personen').waitFor(); await s.getByRole('button', { name: '2 Trainer' }).click(); assert.equal(await s.getByText('Zweite Gruppe').count(), 0, 'geht auf');
    assert.match(await s.evaluate(() => { trainingVon('t1').anzahl = 13; const q = umbauPlan('t1').phasen.find(x => x.x.id === 'p3').bloecke; trainingVon('t1').anzahl = 16; return q.map(x => `${x.D.p}${x.zweite ? ' zweite' : ''}`).join(); }), /^8,5 zweite$/);
    await s.getByRole('button', { name: 'Zwei Gruppen' }).click(); await s.locator('.umbauliste button').nth(2).click(); await s.getByText('wechseln sie.').waitFor(); await bild(s, 'umbau-gruppen', true);
    await s.clock.runFor(1500); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.deepEqual(db.trainings[0].platz, { teil: 'ganz', zaun: 'kurz', tore: 4, mini: 4, trainer: 2, gruppen: true });
    await s.evaluate(() => { location.hash = 'platz/t1'; }); await s.getByRole('button', { name: 'Nächster Teil' }).click(); await s.getByText('Gruppe 1 ist hier').waitFor(); await s.getByRole('button', { name: 'Nächster Teil' }).click(); await s.getByText('Gruppen wechseln.').waitFor();
  });
  const fuerPassend = plan(), T11 = '00000000-0000-4000-8000-0000000000f2'; fuerPassend.teams = [{ id: T11, person: ID, name: 'FF11' }]; Object.assign(fuerPassend.trainings[0], { team_id: T11, anzahl: 14 });
  const POOL = [['fv', 20], ['eb', 10], ['sp', 15], ['tr', 5], ['sl', 15], ['sl', 15], ['sp', 20], ['au', 5]]; fuerPassend.training_teile = POOL.map(([block, minuten], i) => teil(`q${i}`, 't1', i + 1, block, minuten));
  fuerPassend.uebungen = [['fangen', 'Ketten-Fangis', 'ein', 'Vielseitigkeit'], ['kleinste', 'Reise', 'ein', 'Training G1'], ['ball', 'Ballwald', 'ein', 'Training E1'], ['warm', 'Warm-up: Passen', 'ein', 'Warm-up'], ['duell', '1 gegen 1 auf Linien', 'sf'], ['mehr', '3 gegen 2', 'sf'], ['kopf', 'Kopfball 1 gegen 1', 'sf'], ['drei', '3 gegen 3', 'sf'], ['sechs', '6 gegen 6', 'sf'], ['gross', '8 gegen 8', 'sf'], ['turnier', 'Turnier', 'spiel'], ['ende', 'Kreis', 'aus'], ['jugend', 'Passen', 'p1', 'Jugend Passen 1'], ['lernen', 'Endzone', 'sf', 'Training E3 · Fussball spielen lernen']].map(([id, titel, teil, gruppe]) => uebung(id, { titel, teil, gruppe: gruppe || null }));
  await lauf('Nur passende Übungen vorschlagen', fuerPassend, async s => {
    await anmelden(s); await s.evaluate(() => { location.hash = 'planen/t1'; }); await s.getByText('105 von').waitFor();
    const was = i => s.evaluate(i => passende(teileVon('t1')[i]).map(z => z.u.id).sort().join(), i);
    assert.deepEqual(await Promise.all([0, 1, 2, 4, 6, 7].map(was)), ['drei,duell', 'ball,fangen', 'drei', 'duell,lernen,mehr', 'sechs,turnier', 'ende']);
    assert.equal(await s.evaluate(() => { const u = { ...bib.nachId.get('mehr'), id: 'box', titel: 'Battlebox: 2 gegen 1', aufstellung: 'gruppe', gruppe_a: 6 }; bib.uebungen.push(u); const erste = passende(teileVon('t1')[0])[0].u.id; bib.uebungen.pop(); return erste; }), 'box', 'Battlebox zuerst beim freiwilligen Start');
    /* Älteres Team: Kopfball ja, Kinderfussball nur mit einem Ablauf für Kinder. */
    await s.evaluate(() => { bib.roh.teams[0].name = 'FF14'; }); assert.equal(await was(4), 'duell,lernen,mehr'); assert.deepEqual(await s.evaluate(() => { const t = trainingVon('t1'), n = ['kopf', 'lernen', 'jugend'].map(i => bib.nachId.get(i)), darf = () => n.map(u => passtAlter(u, artVon(u), t)), teile = bib.roh.teile; const pool = darf(); bib.roh.teile = teile.filter(x => x.training_id !== 't1'); const jugend = darf(); bib.roh.teile = teile; return [pool, jugend]; }), [[true, true, true], [true, false, true]]); await s.evaluate(() => { bib.roh.teams[0].name = 'FF11'; });
    await s.evaluate(() => { location.hash = 'planen/t1/q4'; }); await s.getByText('Für «Spielen lernen, Übung 1» mit 7 Kindern').waitFor(); assert.equal(await s.locator('.bildkarte').count(), 3); await bild(s, 'passend', true);
    await s.getByRole('button', { name: 'Überzahl · 1' }).click(); await s.getByText('1 Übung', { exact: true }).waitFor(); await s.getByRole('button', { name: 'Alle Übungen' }).first().click(); await s.getByRole('button', { name: 'Alle 14 Übungen anzeigen' }).waitFor();
    await s.getByRole('button', { name: 'Passend', exact: true }).click(); await s.locator('.bildkarte').nth(2).waitFor(); await s.getByLabel('Suchen', { exact: true }).fill('Turnier'); await s.getByText('Nichts Passendes gefunden').waitFor(); await s.getByRole('button', { name: 'Alle Übungen' }).click(); await s.locator('.bildkarte').filter({ hasText: 'Turnier' }).click();
    await s.evaluate(() => { location.hash = 'uebungen'; }); await s.getByRole('heading', { name: 'Übungen' }).waitFor(); assert.equal(await s.locator('.passend').count(), 0);
  });
  /* Grundsätze und Prinzipien: Texte kommen aus der Sammlung, hier erfunden. */
  const fuerBasis = plan(); fuerBasis.uebungen = [uebung('g0', { titel: 'Leitsatz', typ: 'Leitsatz', gruppe: 'Grundsätze', teil: null, beschreibung: 'Ball ist rund' }), uebung('g1', { titel: 'So spielen wir', typ: 'Grundsatz', gruppe: 'Grundsätze', teil: null, beschreibung: 'Satz eins\nSatz zwei' }),
    uebung('p1', { titel: 'Prinzip A', typ: 'Prinzip', gruppe: 'Prinzipien · Verteidigen', coaching: '- Wort: erklärt\n- Zweites: auch erklärt' }), uebung('v1', { titel: 'Zu zweit', gruppe: 'Prinzipien · Verteidigen' }), uebung('box', { titel: 'Battlebox: 1 gegen 1', teil: 'sf', aufstellung: 'gruppe', gruppe_a: 6 }), uebung('pass', { titel: 'Passen' })];
  fuerBasis.training_teile = [teil('b1', 't1', 1, 'h1', 15, { uebung_id: 'v1' }), teil('b2', 't1', 2, 'h2', 15, { uebung_id: 'pass' })];
  await lauf('Grundsätze und Prinzipien', fuerBasis, async s => {
    await anmelden(s); await s.locator('.tageskarte .grundsatz').click(); await s.getByRole('heading', { name: 'Grundsätze' }).waitFor(); await s.getByText('Ball ist rund').waitFor(); assert.equal(await s.locator('.prinzip li').count(), 2); assert.equal(await s.getByRole('link', { name: /Zu zweit/ }).count(), 1); await bild(s, 'grundsaetze', true);
    assert.deepEqual(await s.evaluate(() => { const t = trainingVon('t1'), alt = { ...t, id: 'alt', datum: '2000-01-01' }, a = grundsatzFuer(t); bib.roh.trainings.push(alt); const b = grundsatzFuer(t); bib.roh.trainings.pop(); return a !== b; }), true, 'nächstes Training, nächster Grundsatz');
    assert.deepEqual(await s.evaluate(() => [treffer().map(u => u.id).sort().join(), artVon(bib.nachId.get('p1')), prinzipFuer(bib.nachId.get('pass')), prinzipFuer(bib.nachId.get('box')).id, aufteilen(tafelAngabe(bib.nachId.get('box')), 12).felder.length]), ['box,p1,pass,v1', 'prinzip', null, 'p1', 2]);
    await s.evaluate(() => { location.hash = 'platz/t1'; }); const karte = s.locator('.platzkarte').filter({ hasText: 'Zu zweit' }); await karte.getByRole('button', { name: /Prinzip A/ }).click(); await s.getByRole('dialog').getByText('auch erklärt').waitFor(); await s.getByRole('button', { name: 'Schliessen' }).click();
    assert.match(await s.evaluate(() => basisZeile(teileVon('t1')[1], bib.nachId.get('pass')).textContent), /^Satz/);
    await s.evaluate(() => { location.hash = 'mehr'; }); await s.getByRole('link', { name: /Wie wir spielen/ }).waitFor();
  });
  /* Das Blatt: was fehlt, wann zuletzt, Auswahl, Lücken füllen. Dazu ein Training, bei dem eine Big-4-Übung vorne steht. */
  const fuerBlatt = () => {
    const p = { ...fuerPassend, trainings: structuredClone(fuerPassend.trainings), training_teile: structuredClone(fuerPassend.training_teile), uebungen: [...fuerPassend.uebungen, ...['FU', 'KN', 'HÜ', 'HA'].map(k => uebung(`B4-${k}1`, { titel: `Big ${k}`, teil: 'p2', gruppe: 'Big 4' }))] };
    const T14 = '00000000-0000-4000-8000-0000000000f3'; p.teams = [...fuerPassend.teams, { id: T14, person: ID, name: 'FF14' }]; p.trainings[0].datum = '2027-01-12';
    /* FF11 vor 7 Tagen und im Dezember, FF14 am Tag davor. */
    [['2027-01-05', T11, 'duell', 'turnier'], ['2026-12-10', T11, 'duell', 'turnier'], ['2026-12-03', T11, 'mehr', 'turnier'], ['2027-01-11', T14, 'lernen', 'sechs']].forEach(([datum, team_id, a, c], n) => { p.trainings.push(training(`f${n}`, { datum, team_id })); p.training_teile.push(teil(`f${n}a`, `f${n}`, 1, 'sl', 15, { uebung_id: a }), teil(`f${n}b`, `f${n}`, 2, 'sp', 20, { uebung_id: c })); });
    p.training_teile = p.training_teile.filter(x => x.id !== 'q1'); p.training_teile.push(...['FU', 'KN', 'HÜ', 'HA'].map((k, n) => teil(`big${n}`, 't1', 2, 'eb', n ? 0 : 10, { uebung_id: `B4-${k}1` })));
    p.training_teile.filter(x => x.training_id === 't1').sort((a, b) => a.pos - b.pos).forEach((x, i) => { x.pos = i + 1; }); p.training_teile.find(x => x.id === 'q4').uebung_id = 'duell'; return p;
  };
  await lauf('Training auf einem Blatt', fuerBlatt(), async (s, anfragen, db) => {
    const teile = () => db.training_teile.filter(x => x.training_id === 't1').sort((a, b) => a.pos - b.pos), sichern = async () => { await s.clock.runFor(1500); await s.waitForFunction(() => !offen.size && !laeuft); }, blatt = s.getByRole('dialog');
    await anmelden(s); await s.evaluate(() => { location.hash = 'planen/t1'; }); await s.getByText('Die Big 4 laufen wieder neben dem Aufwärmen.').waitFor(); await sichern();
    assert.deepEqual(teile().slice(0, 6).map(x => [x.pos, x.minuten, x.uebung_id]), [[1, 20, null], [2, 10, null], [3, 0, 'B4-FU1'], [4, 0, 'B4-KN1'], [5, 0, 'B4-HÜ1'], [6, 0, 'B4-HA1']]);
    await s.getByText('1 von 6 geplant').waitFor(); await s.getByText('Es fehlt: Aufwärmen mit Spass, Spiel in Gruppen, Übung 2, Schlussspiel, Ausklang').waitFor(); await s.getByText('FF11 · 14 Kinder · 2 Trainer').waitFor(); assert.equal(await s.locator('.teil.fehlt').count(), 5);
    const eins = s.locator('[data-teil=q4]'); await eins.getByText('Vor 7 Tagen').waitFor(); assert.equal(await eins.locator('.vor.nah').count(), 1); await bild(s, 'blatt', true);
    await s.getByRole('button', { name: /^Big 4/ }).click(); await s.locator('[data-teil=big0]').waitFor(); await s.getByRole('button', { name: /^Big 4/ }).click(); assert.equal(await s.locator('[data-teil=big0]').count(), 0);
    /* Auswahl: pro Team gezählt, «lernen» war nur beim FF14 dran. */
    await s.getByRole('button', { name: 'Spielen lernen, Übung 2' }).click(); await blatt.getByText('Passt für 7 Kinder pro Gruppe').waitFor(); assert.deepEqual((await blatt.locator('li .vor').allInnerTexts()).sort(), ['Noch nie', 'Vor 5 Wochen']); await bild(s, 'blatt-auswahl');
    await blatt.getByRole('button', { name: 'Lange her' }).click(); assert.deepEqual(await blatt.locator('li .name').allInnerTexts(), ['3 gegen 2']);
    await blatt.getByRole('link', { name: '3 gegen 2 ansehen' }).click(); await s.getByText('Zuletzt gemacht: FF11 am').waitFor(); await s.getByRole('link', { name: 'Training', exact: true }).click(); await blatt.getByText('Passt für 7 Kinder').waitFor();
    await s.keyboard.press('Escape'); await s.waitForFunction(() => !document.querySelector('dialog')); await s.getByRole('button', { name: 'Spielen lernen, Übung 2' }).click(); await blatt.getByRole('button', { name: /3 gegen 2/ }).click(); await s.getByText('2 von 6 geplant').waitFor(); await s.locator('[data-teil=q5]').getByText('3 gegen 2').waitFor();
    await s.getByRole('button', { name: 'Schlussspiel' }).click(); await blatt.getByRole('button', { name: 'Minuten und Titel' }).click(); await s.locator('[data-teil=q6]').getByLabel('Minuten', { exact: true }).waitFor();
    /* Lücken füllen: keine Übung doppelt, nichts aus den letzten vier Wochen, wenn es anderes gibt. */
    await s.getByRole('button', { name: 'Lücken füllen' }).click(); await s.getByText('4 Übungen eingesetzt.').waitFor(); await s.getByText('Alles geplant').waitFor(); await s.getByRole('link', { name: 'Auf den Platz' }).waitFor(); await sichern(); const erst = teile().map(x => x.uebung_id), voll = erst.filter(Boolean); assert.equal(new Set(voll).size, voll.length); assert.equal(teile().find(x => x.id === 'q6').uebung_id, 'sechs'); await bild(s, 'blatt-voll', true); await s.evaluate(() => themaSetzen('dunkel')); await bild(s, 'blatt-dunkel'); await s.evaluate(() => themaSetzen('hell'));
    await s.getByRole('button', { name: 'Andere Vorschläge' }).click(); await sichern(); assert.notDeepEqual(teile().map(x => x.uebung_id), erst); assert.equal(teile().find(x => x.id === 'q5').uebung_id, 'mehr', 'selbst Gewähltes bleibt');
    await s.getByRole('button', { name: 'Rückgängig' }).click(); await s.getByRole('button', { name: 'Rückgängig' }).click(); await s.getByText('2 von 6 geplant').waitFor(); await sichern(); assert.equal(teile().find(x => x.id === 'q6').uebung_id, null);
    /* Nur mit Big 4 beim Aufwärmen bleibt der Teil beim Wechsel offen. */
    await s.evaluate(() => ablaufWechseln('t1', 'winterthurE')); await sichern(); const ei = teile().filter(x => x.block === 'ei'); assert.deepEqual(ei.map(x => [x.minuten, x.uebung_id]), [[10, null], [0, 'B4-FU1'], [0, 'B4-KN1'], [0, 'B4-HÜ1'], [0, 'B4-HA1']]);
  });
  await lauf('Rückblick am Computer', { ...fuerBlatt(), gross: true }, async (s, anfragen, db) => {
    await anmelden(s); await s.evaluate(() => { location.hash = 'planen/t1'; }); await s.getByText('Die Big 4 laufen wieder').waitFor(); const tabelle = s.getByRole('table');
    assert.deepEqual(await tabelle.locator('thead th').allInnerTexts(), ['Teil', '3. Dez.', '10. Dez.', '5. Jan.', 'Dieses Training']); await s.getByText('«Turnier» war in 3 der letzten 3 Trainings dran.').waitFor(); assert.equal(await tabelle.locator('.oft').count(), 3); await bild(s, 'rueckblick');
    await tabelle.getByRole('button', { name: /Schlussspiel/ }).click(); const rechts = s.getByRole('region', { name: 'Übungen' }); await rechts.getByRole('button', { name: 'Noch nie', exact: true }).click(); await rechts.locator('.bildkarte').filter({ hasText: '6 gegen 6' }).click(); await s.getByText('2 von 6 geplant').waitFor(); await bild(s, 'rueckblick-zwei', true);
  });
  const fuerAblauf = plan(), F11 = '00000000-0000-4000-8000-0000000000f1'; fuerAblauf.teams = [{ id: F11, person: ID, name: 'FF11' }]; Object.assign(fuerAblauf.trainings[0], { team_id: F11, anzahl: 19 });
  fuerAblauf.uebungen.push(...[1, 2, 3, 4, 5, 6, 7].map(n => uebung(`SK-${n}`, { titel: `Skill ${n}`, teil: 'ein', gruppe: `Ballhandling/Skills · ${['Ballkontrolle', 'Finten', 'Jonglieren'][n % 3]}` })));
  fuerAblauf.training_teile = [teil('p1', 't1', 1, 'p1', 12, { titel: 'Fangen' }), teil('big', 't1', 2, 'p1', 0, { uebung_id: 'b' }), teil('p2', 't1', 3, 'p2', 8, { titel: 'Aktiv' }), teil('p3', 't1', 4, 'h1', 15, { uebung_id: 'a', notiz: 'Laut sein' }), teil('p4', 't1', 5, 'h2', 15), teil('p5', 't1', 6, 'sp', 20, { uebung_id: 'c' }), teil('p6', 't1', 7, 'au', 5, { titel: 'Kreis' })];
  await lauf('Ablauf wählen und Gruppen', fuerAblauf, async (s, anfragen, db) => {
    const teile = id => db.training_teile.filter(x => x.training_id === id).sort((a, b) => a.pos - b.pos), kurz = id => teile(id).map(x => [x.pos, x.block, x.minuten, x.uebung_id || x.titel]), sichern = async () => { await s.clock.runFor(1500); await s.waitForFunction(() => !offen.size && !laeuft); };
    await anmelden(s); await s.getByRole('link', { name: 'Ändern' }).click(); await s.getByText('Ändern', { exact: true }).click(); await s.getByText('Ablauf: eigener', { exact: true }).click(); await bild(s, 'ablauf-wahl', true);
    await s.getByRole('button', { name: /^DFB/ }).click(); await s.getByText('ist dafür kein Platz: «Aktiv», «Kreis»').waitFor(); await s.getByRole('button', { name: 'Abbrechen' }).click(); assert.equal(teile('t1').length, 7, 'Abbrechen ändert nichts');
    await s.getByRole('button', { name: 'FCF Kinderfussball Pool' }).click(); await s.getByText('Ablauf: FCF Kinderfussball Pool', { exact: true }).waitFor(); await sichern();
    const TR = 'Wer fertig ist: Ballhandling/Skills', soll = [['fv', 20, 'Battlebox, Kinder kommen dazu'], ['eb', 10, 'Fangen'], ['eb', 0, 'b'], ['go', 0, 'Goalies Gruppe 1'], ['sp', 15, 'Aktiv'], ['tr', 5, TR], ['sl', 15, 'a'], ['go', 0, 'Goalies Gruppe 2'], ['sl', 15, ''], ['sp', 20, 'c'], ['au', 5, 'Kreis']], nummeriert = l => l.map((x, i) => [i + 1, ...x]);
    assert.deepEqual(kurz('t1'), nummeriert(soll)); assert.deepEqual([db.trainings[0].beginn, db.trainings[0].minuten, teile('t1')[6].notiz], ['17:45:00', 105, 'Laut sein']); await s.getByText('105 von 105 Minuten').waitFor();
    const g = n => s.getByRole('group', { name: 'Gruppen', exact: true }).getByRole('button', { name: String(n), exact: true }), gewaehlt = n => s.waitForFunction(n => document.querySelector(`#g-${n}`)?.getAttribute('aria-pressed') === 'true', n); await gewaehlt(2);
    /* Ein Trainer mehr: dritte Gruppe, aber weiterhin nur zwei Übungen. */
    await s.getByRole('button', { name: 'Ein Trainer mehr' }).click(); await gewaehlt(3); await sichern(); assert.deepEqual(kurz('t1'), nummeriert(soll)); await bild(s, 'ablauf-gruppen', true);
    /* Je zwei Gruppen tauschen, eine übrige bleibt. Jede macht zwei verschiedene Übungen, und kein Trainer hat zwei Gruppen gleichzeitig. Das Schlussspiel ist höchstens 6 gegen 6. */
    for (const n of [1, 2, 3, 4, 5]) { await g(n).click(); await gewaehlt(n); const q = await s.evaluate(() => gruppenPlan('t1')); assert.equal(q.gruppen.length, n); assert.equal(q.uebungen.length, 2); assert.equal(q.gruppen.reduce((a, x) => a + x.personen, 0), 19); for (const h of [0, 1, 2]) assert.equal(new Set(q.gruppen.map(x => x.trainer[h])).size, n); assert.deepEqual(q.gruppen.map(x => x.trainer.slice(1).join()), [[], ['1,1'], ['1,2', '2,1'], ['1,2', '2,1', '3,3'], ['1,2', '2,1', '3,4', '4,3'], ['1,2', '2,1', '3,4', '4,3', '5,5']][n]); const nr = await s.evaluate(() => { const G = gruppenPlan('t1'); return G.gruppen.flatMap(q => [uebungNr(G, q, 0), uebungNr(G, q, 1)]); }); assert.deepEqual(nr, ['1,2', '2,1', '1,2', '2,1', '1,2'].slice(0, n).join().split(',').map(Number)); }
    for (let k = 4; k <= 40; k++) { const f = await s.evaluate(k => schlussFelder(k), k); assert.equal(f.reduce((a, b) => a + b), k); assert.ok(f.every(p => p >= 4 && p <= 12), `${k}: ${f}`); }
    await s.getByText('Für 5 Gruppen fehlen 2 Trainer').waitFor(); await bild(s, 'ablauf-fuenf', true); await g(3).click(); await gewaehlt(3); await sichern(); assert.equal(teile('t1').length, 11); assert.deepEqual(db.trainings[0].platz, { stab: 3, gruppenzahl: 3 });
    /* Ohne Goalietrainer fällt das Goalietraining überall weg, bleibt aber gespeichert. */
    await s.getByRole('button', { name: 'Nicht da' }).click(); await s.locator('#g-goalie-nein[aria-pressed=true]').waitFor(); await sichern(); assert.deepEqual(db.trainings[0].platz, { stab: 3, gruppenzahl: 3, goalie: false }); assert.equal(await s.getByText('Goalies Gruppe').count(), 0); assert.equal(teile('t1').length, 11); await bild(s, 'ablauf-ohne-goalies', true);
    await s.evaluate(() => { location.hash = 'training/t1'; }); await s.getByRole('group', { name: 'Ablauf mit Gruppen' }).waitFor(); assert.equal(await s.getByText('Goalies Gruppe').count(), 0); await s.evaluate(() => { location.hash = 'planen/t1'; }); await s.getByRole('button', { name: 'Ist da' }).click(); await s.getByText('Goalies Gruppe 1').first().waitFor(); await sichern(); assert.equal(await s.locator('.gbild .goalies').count(), 2); assert.equal(await s.locator('.zeitachse').getByText(/Goalie/).count(), 0, 'Goalietraining steht nicht in der Liste');
    /* Ein Training aus einer früheren Version: zwei Teile am Anfang und feste Skills. Beim Öffnen wird daraus ein Teil ohne feste Skills. */
    await s.evaluate(async () => { const fv = teileVon('t1')[0], tr = teileVon('t1').find(x => x.block === 'tr'), dazu = [leererTeil('t1', 1.5, 'fs', { titel: 'Alle sind da', minuten: 5 }), leererTeil('t1', tr.pos + .5, 'tr', { uebung_id: 'SK-1', minuten: 0 })]; await db.from('training_teile').insert(dazu); bib.roh.teile.push(...dazu); aendere('training_teile', fv, { minuten: 15 }); location.hash = 'training/t1'; }); await sichern(); assert.equal(teile('t1').length, 13);
    assert.equal(await s.evaluate(() => ablaufVon('t1')), 'gruppen'); await s.evaluate(() => { location.hash = 'planen/t1'; }); await s.waitForFunction(() => teileVon('t1').length === 11); await sichern(); assert.deepEqual(kurz('t1'), nummeriert(soll)); await s.getByText('105 von 105 Minuten').waitFor();
    /* Start mit Skills: Nichts wird fest eingetragen, die Reihenfolge nimmt jeden Skill einmal. */
    await s.getByRole('button', { name: 'Ballhandling/Skills', exact: true }).click(); await s.locator('#g-start-skills[aria-pressed=true]').waitFor(); await sichern(); assert.deepEqual([teile('t1').length, teile('t1')[0].titel], [11, 'Ballhandling/Skills, Kinder kommen dazu']); await s.getByText('Freiwillig bis 18:00, dann sind alle da').waitFor(); await bild(s, 'ablauf-skills', true);
    const vorschlag = n => s.getByRole('region', { name: 'Skill-Vorschlag' }).getByRole('heading', { name: n, exact: true }).waitFor(), naechster = s.getByRole('button', { name: 'Nächster Skill' });
    await s.evaluate(() => { location.hash = 'platz/t1'; }); await s.getByRole('button', { name: 'Nächster Teil' }).waitFor(); await s.evaluate(() => { live.i = 0; live.folgt = false; platz('t1'); }); const reihe = await s.evaluate(() => live.skills.folge.map(u => u.titel)); assert.equal(new Set(reihe).size, 7); await vorschlag(reihe[0]); await bild(s, 'platz-skill', true);
    assert.equal(await s.locator('.uhrzeit .name').innerText(), await s.evaluate(() => { const d = new Date(); return uhr(d.getHours() * 60 + d.getMinutes()); }));
    /* Wechselt jede Minute, ohne dass die Zeit gestartet ist. Ein Klick beginnt die Minute neu. */
    await s.clock.runFor(50000); await vorschlag(reihe[0]); await s.clock.runFor(12000); await vorschlag(reihe[1]); await s.getByText(/^Nächster Skill in \d+ Sekunden$/).waitFor(); await naechster.click(); await vorschlag(reihe[2]); await s.clock.runFor(50000); await vorschlag(reihe[2]); await s.clock.runFor(11000); await vorschlag(reihe[3]);
    await s.evaluate(() => { platzEnde(); location.hash = 'planen/t1'; }); await s.locator('#g-start-box').waitFor(); await s.getByRole('button', { name: 'Battlebox' }).click(); await s.locator('#g-start-box[aria-pressed=true]').waitFor(); await sichern();
    await s.locator('.zeitzeile').getByRole('button', { name: 'Spielen lernen, Übung 2' }).click(); await s.locator('dialog, h1').getByText(/^(Übung wählen|Spielen lernen, Übung 2)$/).waitFor();
    await s.evaluate(() => { location.hash = 'platz/t1'; }); const weiter = s.getByRole('button', { name: 'Nächster Teil' }); await weiter.waitFor(); await s.evaluate(() => { live.i = 1; live.folgt = false; platz('t1'); }); await s.getByText('Goalies Gruppe 1: beim Goalietrainer').waitFor(); await weiter.click(); await s.getByText('Gruppe A, 7 Kinder: Trainer 1').waitFor(); await weiter.click(); const skill = s.getByRole('region', { name: 'Skill-Vorschlag' }); await skill.waitFor(); await weiter.click();
    await s.getByRole('heading', { name: 'Spielen lernen, Runde 1' }).waitFor(); await s.getByText('Gruppe B, 6 Kinder: Trainer 2, Übung 2').waitFor(); await s.getByText('Gruppe A, 7 Kinder: Trainer 1, Übung 1: Rondo').waitFor(); await s.getByText('Goalies Gruppe 2: beim Goalietrainer').waitFor(); await bild(s, 'ablauf-platz', true); await weiter.click(); await s.getByText('Gruppe B, 6 Kinder: Trainer 1, Übung 1: Rondo').waitFor(); await s.getByText('Wechsel: A und B tauschen das Feld. C bleibt, Trainer 3 stellt auf Übung 2 um.').waitFor(); await s.getByText('Gruppe C, 6 Kinder: Trainer 3, Übung 2').waitFor(); await bild(s, 'ablauf-wechsel', true); await weiter.click(); await s.getByText('Feld 2: 4 gegen 3, Trainer 2').waitFor();
    await s.evaluate(() => { location.hash = 'umbau/t1'; }); await s.getByRole('heading', { name: 'Vor dem Training aufbauen' }).waitFor(); await s.locator('.umbauliste button').filter({ hasText: 'Spielen lernen, Runde 1' }).last().click(); await s.getByText('Gruppe B, 6 Kinder: Trainer 2, Übung 2').waitFor(); await bild(s, 'ablauf-umbau', true); await s.locator('.umbauliste button').filter({ hasText: 'Spielen lernen, Runde 2' }).click(); await s.getByText('Kein Umbau: Hier steht schon alles bereit.').waitFor();
    /* Die übrige Gruppe bleibt auf ihrem Feld, nur dort wird auf Übung 2 umgestellt. */
    const um = await s.evaluate(() => { const id = 't1', G = gruppenPlan(id), feld = (h, farbe) => ({ b: 20, h, p: 6, e: [['f', 0, 0, 20, h], ['k', 0, 0, 'e'], ['k', 20, 0, 'e'], ['k', 0, h, 'e'], ['k', 20, h, 'e'], ['k', 10, h / 2, farbe]] }), us = bib.uebungen.filter(u => !istSkill(u)).slice(0, 2), vorher = G.uebungen.map(x => x.uebung_id), auf = us.map(u => u.aufbau);
      us.forEach((u, i) => { u.aufbau = feld(16 + i * 2, 'ry'[i]); G.uebungen[i].uebung_id = u.id; }); const ph = umbauPlan(id).phasen.filter(q => /Runde/.test(q.titel || '')), lage = ph.map(p => G.uebungen.map(x => p.bloecke.filter(q => q.x === x).flatMap(q => q.felder.map(c => `${c.x},${c.y}`))));
      us.forEach((u, i) => { u.aufbau = auf[i]; }); G.uebungen.forEach((x, i) => { x.uebung_id = vorher[i]; }); return { lage, sek: umbauSekunden(ph[1]) }; });
    const [[a1, a2], [b1, b2]] = um.lage; assert.deepEqual([a1.length, a2.length, b1, b2], [2, 1, [a1[0]], [a2[0], a1[1]]]); assert.ok(um.sek > 0 && um.sek < 90, um.sek);
    await s.evaluate(() => { location.hash = 'training/t1'; }); await s.getByRole('group', { name: 'Ablauf mit Gruppen' }).waitFor(); await bild(s, 'ablauf-training', true);
    /* Das nächste Training des Teams beginnt gleich, ab der Trainingszeit gerechnet, ohne feste Skills. */
    await s.evaluate(() => { location.hash = ''; }); await s.getByRole('button', { name: /Donnerstag, 7. Januar/ }).click(); await s.getByRole('button', { name: 'Training planen' }).click(); await s.getByText('Ändern', { exact: true }).click(); await s.getByText('Ablauf: FCF Kinderfussball Pool', { exact: true }).waitFor(); const neu = db.trainings.at(-1); assert.deepEqual([neu.beginn, neu.minuten, teile(neu.id).filter(x => x.minuten).length, teile(neu.id).filter(x => x.uebung_id).length], ['17:45:00', 105, 8, 0]); assert.ok(!neu.platz);
    /* Ohne Inhalt wechselt es sofort, und die Zeit stimmt wieder. */
    await s.getByText('Ablauf: FCF Kinderfussball Pool', { exact: true }).click(); await s.getByRole('button', { name: /^DFB/ }).click(); await s.getByText('Ablauf: DFB', { exact: true }).waitFor(); await sichern(); assert.deepEqual([neu.beginn, neu.minuten, teile(neu.id).map(x => [x.pos, x.block, x.minuten].join())], ['18:00:00', 90, ['1,p1,15', '2,sb,30', '3,zb,15', '4,sb,30']]);
    for (const k of ['winterthurE', 'winterthurF', 'kinder', 'baden', 'jugend']) { await s.locator('#p-ablauf summary').click(); await s.locator(`#ablauf-${k}`).click(); await s.locator(`#ablauf-${k}[aria-pressed=true]`).waitFor({ state: 'attached' }); }
  });
  await lauf('Speichern ohne Verbindung holt nach', plan(), async (s, anfragen, db) => {
    await anmelden(s); await s.getByRole('link', { name: 'Ändern' }).click();
    s.ohneNetz = true; await s.getByLabel('Thema').fill('Neu'); await s.clock.runFor(1000); await s.getByText('Keine Verbindung. Deine Änderungen').waitFor(); assert.equal(db.trainings[0].titel, 'Umschalten');
    s.ohneNetz = false; await s.clock.runFor(9000); await s.locator('.speicher').getByText('Gespeichert.').waitFor(); assert.equal(db.trainings[0].titel, 'Neu');
  });
  await lauf('Änderung vom andern Gerät', plan(), async (s, anfragen, db) => {
    const zurueck = async () => { await s.clock.runFor(6000); const n = anfragen.filter(a => a[0].endsWith('/trainings')).length; await s.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); for (let k = 0; anfragen.filter(a => a[0].endsWith('/trainings')).length === n; k++) { assert.ok(k < 50, 'Beim Zurückkommen wird nicht nachgeschaut'); await s.waitForTimeout(50); } await s.waitForTimeout(300); };
    await anmelden(s); await s.getByRole('heading', { name: 'Umschalten' }).waitFor();
    await s.evaluate(() => { document.querySelector('#ansicht').firstElementChild.dataset.alt = '1'; }); await zurueck();
    assert.equal(await s.locator('[data-alt]').count(), 1, 'Ohne Änderung bleibt die Seite stehen');
    db.trainings.find(t => t.id === 't1').titel = 'Vom Computer'; await zurueck(); await s.getByRole('heading', { name: 'Vom Computer' }).waitFor();
    /* Von Hand: Knopf oben, am Handy nach unten ziehen. */
    db.trainings.find(t => t.id === 't1').titel = 'Mit Knopf'; await s.getByRole('button', { name: 'Daten neu laden' }).click(); await s.getByRole('heading', { name: 'Mit Knopf' }).waitFor(); await s.getByText('Alles aktuell').waitFor(); await bild(s, 'laden'); await s.clock.runFor(2000); assert.equal(await s.locator('#laden').isVisible(), false);
    const ziehen = weit => s.evaluate(w => { const z = document.querySelector('#ansicht'), sende = (art, y) => { const e = new Event(art, { bubbles: true }); e.touches = art === 'touchend' ? [] : [{ clientX: 100, clientY: y }]; z.dispatchEvent(e); }; sende('touchstart', 200); sende('touchmove', 200 + w / 2); sende('touchmove', 200 + w); const text = document.querySelector('#laden').textContent; sende('touchend'); return text; }, weit);
    db.trainings.find(t => t.id === 't1').titel = 'Gezogen'; assert.equal(await ziehen(50), 'Weiter ziehen'); await s.waitForTimeout(200); await s.getByRole('heading', { name: 'Mit Knopf' }).waitFor();
    assert.equal(await ziehen(120), 'Loslassen zum Laden'); await s.getByRole('heading', { name: 'Gezogen' }).waitFor();
    s.ohneNetz = true; await s.getByRole('button', { name: 'Daten neu laden' }).click(); await s.getByText('Keine Verbindung.').waitFor(); await s.getByRole('heading', { name: 'Gezogen' }).waitFor(); s.ohneNetz = false;
  });
  const heute = plan(), d = new Date(); delete heute.uhr; heute.trainings[0].datum = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; heute.trainings[0].beginn = null;
  await lauf('Ohne Netz öffnen, beim Abmelden alles löschen', { ...heute, huelle: true }, async s => {
    await anmelden(s); await s.getByRole('heading', { name: 'Umschalten' }).waitFor();
    const abgelegt = () => s.evaluate(async () => { const c = await caches.open('trainer-test-daten'); return (await c.keys()).filter(r => r.url.includes('/skizze/')).length === 2 && !!(await navigator.serviceWorker.getRegistration())?.active; });
    for (let i = 0; !await abgelegt(); i++) { assert.ok(i < 60, 'Stand wird nicht abgelegt'); await s.waitForTimeout(100); }
    s.ohneNetz = true; await s.context().setOffline(true); await s.reload();
    await s.getByText('Ohne Netz. Stand vom').waitFor(); assert.equal(await s.getByRole('button', { name: 'Weiteres Training' }).count(), 0);
    await s.getByRole('link', { name: 'Auf den Platz' }).click(); await s.getByRole('button', { name: 'Nächster Teil' }).click(); await s.getByRole('heading', { name: 'Rondo 1 gegen 1' }).waitFor();
    const ganz = (wo, n) => s.waitForFunction(([wo, n]) => [...document.querySelectorAll(wo)].filter(b => b.src.startsWith('blob:') && b.naturalWidth).length === n, [wo, n]);
    await ganz('.kartenbild img', 1); await s.getByRole('button', { name: 'Ablauf und mehr' }).first().click(); await ganz('.auswahl .skizzen img', 1); await s.getByRole('button', { name: 'Schliessen', exact: true }).click();
    s.ohneNetz = false; await s.context().setOffline(false); await s.locator('#ohnenetz').waitFor({ state: 'hidden' });
    await s.evaluate(() => { location.hash = 'mehr'; }); await s.getByRole('button', { name: 'Abmelden' }).click(); await s.getByLabel('E-Mail-Adresse').waitFor();
    assert.deepEqual(await s.evaluate(async () => (await caches.keys()).filter(k => k.includes('daten'))), []);
  });
  await lauf('Neue Version anzeigen und aktualisieren', { ...heute, huelle: true }, async s => {
    await anmelden(s); await s.getByRole('heading', { name: 'Umschalten' }).waitFor(); await s.evaluate(() => navigator.serviceWorker.ready.then(() => { window.alt = true; }));
    await s.waitForFunction(() => navigator.serviceWorker.controller); await s.evaluate(() => { location.hash = 'neu'; });
    await s.getByText('Du hast die neuste Version.').waitFor(); assert.ok(await s.locator('#neueversion').isHidden(), 'erster Besuch ohne Hinweis');
    server.version = 'Test 2'; await s.evaluate(() => versionSuchen());
    const hinweis = s.locator('#neueversion'); await hinweis.getByText(`Neue Testversion mit PR ${nummern[0]} ist da.`).waitFor(); assert.equal(await s.locator('#versionsstand button').count(), 1); await bild(s, 'version-neu');
    await s.evaluate(() => { location.hash = 'platz/t1'; }); await s.getByRole('button', { name: 'Nächster Teil' }).waitFor(); assert.ok(await hinweis.isHidden(), 'nicht auf dem Platz');
    await s.evaluate(() => { location.hash = 'mehr'; }); await s.locator('#version').getByRole('button', { name: /aktualisieren$/ }).waitFor(); assert.ok(await s.evaluate(() => window.alt), 'lädt nie von selbst neu'); await bild(s, 'version-mehr', true);
    await hinweis.getByRole('button', { name: 'Aktualisieren' }).click(); await s.waitForFunction(() => !window.alt && window.VERSION === 'Test 2');
    await s.getByRole('heading', { name: 'Mehr' }).waitFor(); assert.ok(await hinweis.isHidden()); server.version = '';
  });
  server.leer = true;
  await lauf('Ohne Verbindung zur Datenbank', {}, async s => { await s.getByText('noch nicht mit der Datenbank verbunden').waitFor(); });
  await browser.close(); server.close();
})().catch(e => { console.error('FEHLER', e); process.exit(1); });
