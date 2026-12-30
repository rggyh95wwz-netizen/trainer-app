// Prüft Anmeldung, Übungen und Einlesen im Browser gegen eine nachgestellte Datenbank: node tests/app.js
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const APP = path.join(__dirname, '..', 'app'), ID = '00000000-0000-0000-0000-0000000000aa';
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ID, exp: 4e9, aud: 'authenticated' })}.eA`;

(async () => {
  const server = http.createServer((q, a) => {
    const f = path.join(APP, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0]));
    if (!f.startsWith(APP) || !fs.existsSync(f)) return a.writeHead(404).end();
    let inhalt = fs.readFileSync(f);
    if (f.endsWith('konfig.js')) inhalt = String(inhalt).replace(/test: \{[^}]*\}/, server.leer ? "test: { url: '', schluessel: '' }" : "test: { url: 'https://probe.supabase.co', schluessel: 'sb_publishable_probe' }");
    a.writeHead(200, { 'content-type': TYP[path.extname(f)] || 'text/plain' }).end(inhalt);
  }).listen(0);
  const adresse = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();

  async function lauf(name, { person, codeFalsch = false, unbekannt = false, uebungen = [], quellen = [], bewertungen = [], schreibfehler = false }, pruefe) {
    const seite = await browser.newPage({ viewport: { width: 390, height: 844 } }), fehler = [], anfragen = [];
    seite.setDefaultTimeout(8000);
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
    await seite.route('https://probe.supabase.co/**', r => {
      const u = new URL(r.request().url()), kopf = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: kopf });
      let inhalt; try { inhalt = r.request().postDataJSON(); } catch { /* Datei */ }
      anfragen.push([u.pathname, inhalt, r.request().method()]);
      const json = (status, o, mehr = {}) => r.fulfill({ status, headers: { ...kopf, 'content-type': 'application/json', ...mehr }, body: JSON.stringify(o) });
      if (u.pathname.endsWith('/otp')) return unbekannt ? json(422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }) : json(200, {});
      if (u.pathname.endsWith('/verify')) return codeFalsch ? json(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
        : json(200, { access_token: token, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, user: { id: ID, aud: 'authenticated', email: 'anna@test.ch' } });
      if (u.pathname.endsWith('/personen')) return json(200, person ? [person] : []);
      const tabelle = { uebungen, quellen, bewertungen }[u.pathname.split('/').pop()];
      if (u.pathname.startsWith('/rest/') && tabelle) {
        const art = r.request().method(), daten = r.request().postDataJSON?.();
        if (art === 'GET') { const ab = +(u.searchParams.get('offset') || 0), teil = tabelle.slice(ab, ab + 1000); return json(200, teil, { 'content-range': `${ab}-${ab + teil.length - 1}/${tabelle.length}` }); }
        if (schreibfehler) return json(403, { code: '42501', message: 'permission denied' });
        if (art === 'PATCH') { const z = tabelle.find(x => `eq.${x.id}` === u.searchParams.get('id')); Object.assign(z, daten); return json(200, [{ id: z.id }]); }
        if (tabelle !== bewertungen) for (const z of daten) if (!tabelle.some(x => x.id === z.id)) tabelle.push(z);
        return json(201, []);
      }
      if (u.pathname.endsWith('/object/list/skizzen')) return json(200, server.skizzen.map(name => ({ name: name.split('/')[1], id: name })));
      if (u.pathname.endsWith('/object/sign/skizzen')) return json(200, r.request().postDataJSON().paths.map(path => ({ path, error: null, signedURL: `/object/sign/skizzen/${path}?token=x` })));
      if (u.pathname.includes('/object/sign/')) return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: kopf, body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#4d8"/></svg>' });
      if (u.pathname.includes('/object/skizzen/')) { server.skizzen.push(decodeURIComponent(u.pathname.split('/object/skizzen/')[1])); return json(200, { Key: 'x' }); }
      return json(204, {});
    });
    await seite.goto(adresse);
    await pruefe(seite, anfragen);
    assert.deepStrictEqual(fehler, [], name);
    assert.doesNotMatch(await seite.locator('body').innerText(), /\b(null|undefined|NaN)\b/, name);
    assert.ok(await seite.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: Seite scrollt seitlich`);
    await seite.close(); console.log('ok', name);
  }
  const anmelden = async s => {
    await s.getByLabel('E-Mail-Adresse').fill(' Anna@Test.ch ');
    await s.getByRole('button', { name: 'Code anfordern' }).click();
    await s.getByLabel('Code').fill('123 456'); await s.getByRole('button', { name: 'Anmelden' }).click();
  };

  await lauf('Anmelden, neu laden und abmelden', { person: { name: '<b>Anna</b>', rolle: 'inhaber', aktiv: true } }, async (s, anfragen) => {
    await anmelden(s);
    await s.getByText('Die Bibliothek ist noch leer').waitFor();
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
  const uebung = (id, mehr) => ({ id, person: null, quelle: 'v', titel: `Übung ${id}`, teil: 'ue', fokus: 'TE', gruppe: null, typ: null, spielphase: null, feld: null, beschreibung: '', organisation: '', coaching: '', variationen: '', skizzen: [], video: null, gesperrt: false, ...mehr });
  const viele = () => [
    uebung('a', { titel: 'Rondo 1 gegen 1 <img src=x onerror=alert(1)>', teil: 'sf', fokus: 'TA', skizzen: ['bibliothek/a.svg', 'bibliothek/b.svg'], beschreibung: 'Zeile eins\nZeile zwei', coaching: 'Kopf hoch\nTempo', video: 'https://video.test/1' }),
    uebung('b', { titel: 'Grosses Spiel 11 gegen 11', quelle: 'w' }), uebung('c', { titel: 'Pässe in die Tiefe', beschreibung: 'Danach 1:1 auf das Tor' }),
    ...Array.from({ length: 1100 }, (_, i) => uebung(`m${i}`, { titel: `Muster ${i} Slalom` }))];
  const quellen = () => [{ id: 'v', name: 'Verband', gesperrt: false }, { id: 'w', name: 'Eigene Sammlung', gesperrt: false }];
  const inhaber = { name: 'Anna', rolle: 'inhaber', aktiv: true };
  server.skizzen = [];

  await lauf('Suchen, filtern, Übung ansehen und bewerten', { person: inhaber, uebungen: viele(), quellen: quellen(), bewertungen: [{ uebung_id: 'b', sterne: 3, favorit_kinder: false, favorit_jugend: true, kommentar: '' }] }, async (s, anfragen) => {
    await anmelden(s);
    const status = s.getByRole('status'), karten = s.locator('.karte');
    await s.getByText('1103 Übungen', { exact: true }).waitFor(); assert.equal(await karten.count(), 30);
    await s.getByRole('button', { name: 'Mehr anzeigen' }).click(); assert.equal(await karten.count(), 60);
    await s.getByLabel('Suchen').fill('1v1'); await s.getByText('2 Übungen', { exact: true }).waitFor();
    assert.match(await karten.first().innerText(), /Rondo/, 'Titel zählt mehr als Text');
    await s.getByLabel('Suchen').fill('PASSE tiefe'); await s.getByText('1 Übung', { exact: true }).waitFor();
    await s.getByLabel('Suchen').fill('gibtesnicht'); await s.getByText('Nichts gefunden').waitFor();
    await s.getByRole('button', { name: 'leeren' }).click(); await s.getByText('1103 Übungen', { exact: true }).waitFor();
    await s.getByLabel('Meine Auswahl').selectOption('jugend'); await s.getByText('1 Übung', { exact: true }).waitFor(); assert.match(await karten.innerText(), /11 gegen 11/);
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
    await s.getByRole('button', { name: 'leeren' }).click(); await s.evaluate(() => scrollTo(0, 1500)); await s.waitForTimeout(100);
    await karten.nth(15).click(); await s.getByRole('heading', { name: 'Ablauf' }).or(s.getByRole('heading', { name: 'Meine Bewertung' })).first().waitFor();
    await s.goBack(); await karten.nth(15).waitFor(); assert.ok(Math.abs(await s.evaluate(() => scrollY) - 1500) < 250, 'Liste bleibt an derselben Stelle');
  });
  await lauf('Trainer kann nicht sperren, Fehler beim Speichern wird gezeigt', { person: { ...inhaber, rolle: 'trainer' }, uebungen: viele().slice(0, 3), quellen: quellen(), schreibfehler: true }, async s => {
    await anmelden(s); await s.locator('.karte').first().click(); await s.getByRole('button', { name: '4 Sterne' }).click(); await s.getByText('Das hat nicht geklappt').waitFor();
    assert.equal(await s.getByRole('button', { name: '4 Sterne' }).getAttribute('aria-pressed'), 'false');
    assert.equal(await s.getByText('Für andere gesperrt').count(), 0);
    await s.getByRole('link', { name: 'Übungen' }).click(); await s.getByRole('link', { name: 'Mehr' }).click(); await s.getByRole('heading', { name: 'Konto' }).waitFor(); assert.equal(await s.getByText('einlesen').count(), 0);
  });
  await lauf('Übungen einlesen', { person: inhaber }, async (s, anfragen) => {
    await anmelden(s); await s.getByText('noch leer').waitFor(); await s.getByRole('link', { name: 'Mehr' }).first().click();
    const lies = async o => { await s.getByLabel('Datei').setInputFiles({ name: 'u.json', mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) }); await s.getByRole('button', { name: 'Einlesen' }).click(); };
    await lies('kein json'); await s.getByText('Diese Datei passt nicht.').waitFor();
    const paket = { format: 'trainer-app-uebungen-1', quellen: [{ id: 'v', name: 'Verband', fremd: true }], uebungen: [{ id: 'x1', quelle: 'v', titel: 'Neu', teil: 'ue', fokus: 'TE', skizzen: ['bibliothek/1.svg'] }], skizzen: {} };
    await lies(paket); await s.getByText('In der Datei fehlen Skizzen.').waitFor();
    paket.skizzen['bibliothek/1.svg'] = 'data:image/svg+xml;base64,PHN2Zy8+';
    await lies(paket); await s.getByText('Fertig. 1 neu, insgesamt 1.').waitFor(); assert.deepEqual(server.skizzen, ['bibliothek/1.svg']);
    await lies(paket); await s.getByText('Fertig. 0 neu').waitFor(); assert.equal(server.skizzen.length, 1, 'Skizze nicht doppelt laden');
    assert.equal(anfragen.find(a => a[0].endsWith('/uebungen') && a[2] === 'POST')[1][0].person, null);
    if (process.env.BILDER) await s.screenshot({ path: `${process.env.BILDER}/mehr.png`, fullPage: true });
    await s.getByRole('link', { name: 'Übungen' }).click(); await s.getByText('1 Übung', { exact: true }).waitFor();
  });
  server.leer = true;
  await lauf('Ohne Verbindung zur Datenbank', {}, async s => { await s.getByText('noch nicht mit der Datenbank verbunden').waitFor(); });
  await browser.close(); server.close();
})().catch(e => { console.error('FEHLER', e); process.exit(1); });
