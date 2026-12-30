// Prüft die Anmeldung im Browser gegen eine nachgestellte Datenbank: node tests/app.js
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

  async function lauf(name, { person, codeFalsch = false, unbekannt = false }, pruefe) {
    const seite = await browser.newPage({ viewport: { width: 390, height: 844 } }), fehler = [], anfragen = [];
    seite.setDefaultTimeout(8000);
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
    await seite.route('https://probe.supabase.co/**', r => {
      const u = new URL(r.request().url()), kopf = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: kopf });
      anfragen.push([u.pathname, r.request().postDataJSON?.()]);
      const json = (status, o, mehr = {}) => r.fulfill({ status, headers: { ...kopf, 'content-type': 'application/json', ...mehr }, body: JSON.stringify(o) });
      if (u.pathname.endsWith('/otp')) return unbekannt ? json(422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }) : json(200, {});
      if (u.pathname.endsWith('/verify')) return codeFalsch ? json(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
        : json(200, { access_token: token, refresh_token: 'x', token_type: 'bearer', expires_in: 3600, user: { id: ID, aud: 'authenticated', email: 'anna@test.ch' } });
      if (u.pathname.endsWith('/personen')) return json(200, person ? [person] : []);
      if (u.pathname.endsWith('/uebungen')) return json(200, [], { 'content-range': '*/3' });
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
    await s.getByRole('heading', { name: 'Hallo <b>Anna</b>' }).waitFor();
    await s.getByText('sind 3 Übungen').waitFor();
    const otp = anfragen.find(a => a[0].endsWith('/otp'))[1];
    assert.equal(otp.email, 'anna@test.ch'); assert.equal(otp.create_user, false, 'App darf keine neuen Logins anlegen');
    assert.equal(anfragen.find(a => a[0].endsWith('/verify'))[1].token, '123456');
    await s.reload(); await s.getByRole('heading', { name: /Hallo/ }).waitFor();
    await s.getByRole('button', { name: 'Abmelden' }).click(); await s.getByLabel('E-Mail-Adresse').waitFor();
  });
  await lauf('Ohne Einladung', { person: null }, async s => { await anmelden(s); await s.getByRole('heading', { name: 'Kein Zugang' }).waitFor(); });
  await lauf('Gesperrt', { person: { name: 'Ben', rolle: 'trainer', aktiv: false } }, async s => { await anmelden(s); await s.getByRole('heading', { name: 'Kein Zugang' }).waitFor(); });
  await lauf('Falscher Code', { codeFalsch: true }, async s => { await anmelden(s); await s.getByText('Der Code stimmt nicht').waitFor(); });
  await lauf('Unbekannte Adresse verrät nichts', { unbekannt: true }, async s => {
    await s.getByLabel('E-Mail-Adresse').fill('x@test.ch'); await s.getByRole('button', { name: 'Code anfordern' }).click(); await s.getByText('Falls x@test.ch eingeladen ist').waitFor();
  });
  server.leer = true;
  await lauf('Ohne Verbindung zur Datenbank', {}, async s => { await s.getByText('noch nicht mit der Datenbank verbunden').waitFor(); });
  await browser.close(); server.close();
})().catch(e => { console.error('FEHLER', e); process.exit(1); });
