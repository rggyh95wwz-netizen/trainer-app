// Prüft den Connector für Claude mit echter Datenbank und echter Schnittstelle. Zuerst scripts/datenbank_testen.sh ausführen.
// DB_URL=postgresql://…/trainer_app_test node tests/connector.js   (braucht «deno» und «postgrest» im Pfad)
const http = require('http'), { spawn, execFileSync } = require('child_process'), crypto = require('crypto'), assert = require('assert'), path = require('path');
const DB = process.env.DB_URL, GEHEIM = 'nur-fuer-tests-'.repeat(4), sql = b => execFileSync('psql', [DB, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-c', b], { encoding: 'utf8' }).trim();
const b64 = o => Buffer.from(o).toString('base64url');
const ausweis = (sub, mehr = {}) => { const t = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify({ sub, role: 'authenticated', exp: 4e9, client_id: 'claude', ...mehr }))}`; return `${t}.${crypto.createHmac('sha256', GEHEIM).update(t).digest('base64url')}`; };
const echt = t => { const [a, b, c] = t.split('.'); return c === crypto.createHmac('sha256', GEHEIM).update(`${a}.${b}`).digest('base64url'); };
const prozesse = [], ende = () => prozesse.forEach(p => p.kill());
const warte = async tun => { for (let i = 0; i < 75; i++) { try { return await tun(); } catch { await new Promise(r => setTimeout(r, 200)); } } throw new Error('Startet nicht'); };

(async () => {
  const PR = 54310, FN = 54311, CODE = `fcf_${'a1'.repeat(32)}`;
  /* Wie bei Supabase: Anmeldung und Datenbank unter einer Adresse. */
  const tor = http.createServer(async (q, a) => {
    const t = (q.headers.authorization || '').replace('Bearer ', '');
    if (q.url === '/verein/rest/v1/rpc/training_web') return a.writeHead(200).end(JSON.stringify({ plaene: [{ von: '2026-11-01', bis: '2027-03-31', pausen: [{ von: '2027-03-15', bis: '2027-03-21', grund: 'Ferien' }], trainings: [{ team: 'FF14', name: 'FF14', tag: 1, von: '18:00', bis: '19:30', ort: 'Halle', ab: null }, { team: 'FF14', name: 'FF14', tag: 3, von: '18:00', bis: '19:30', ort: 'Halle', ab: '2027-03-10' }, { team: 'H1', name: 'H1', tag: 1, von: '19:30', bis: '21:00', ort: 'Halle' }] }] }));
    if (q.url.startsWith('/verein/functions/v1/trainerapp')) {
      if (q.headers['x-zugang'] !== CODE) return a.writeHead(401).end('{}');
      assert.equal(q.url.split('?')[1], 'teams=FF14'); return a.writeHead(200).end(JSON.stringify({ trainings: [{ team: 'FF14', datum: '2027-03-08', von: '18:05', bis: '19:30', dabei: ['Mia K.', 'Mia L.'], verfuegbar: ['Lea'], abgemeldet: ['Nora'], offen: ['Zoe'], weitere: 2, staff: 1 }] }));
    }
    if (q.url === '/auth/v1/user') return a.writeHead(t && echt(t) ? 200 : 403).end('{}');
    const teile = []; for await (const c of q) teile.push(c);
    const r = await fetch(`http://127.0.0.1:${PR}${q.url.replace('/rest/v1', '')}`, { method: q.method, headers: { authorization: q.headers.authorization, 'content-type': 'application/json', ...(q.headers.prefer ? { prefer: q.headers.prefer } : {}) }, body: teile.length ? Buffer.concat(teile) : undefined });
    a.writeHead(r.status, { 'content-type': 'application/json', 'content-range': r.headers.get('content-range') || '' }).end(await r.text());
  }).listen(0);
  const umgebung = { ...process.env, PGRST_DB_URI: DB, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: GEHEIM, PGRST_SERVER_PORT: PR, PGRST_SERVER_HOST: '127.0.0.1', PGRST_LOG_LEVEL: 'error' };
  prozesse.push(spawn('postgrest', [], { env: umgebung, stdio: ['ignore', 'ignore', 'inherit'] }));
  prozesse.push(spawn('deno', ['run', '--allow-net', '--allow-env', 'index.ts'], { cwd: path.join(__dirname, '../supabase/functions/mcp'), stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${FN}`, SUPABASE_URL: `http://127.0.0.1:${tor.address().port}`, VEREIN_URL: `http://127.0.0.1:${tor.address().port}/verein`, SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_x"}' } }));
  const MCP = `http://127.0.0.1:${FN}/mcp`;
  await warte(() => fetch(`http://127.0.0.1:${PR}/`)); await warte(() => fetch(`${MCP}/oauth-protected-resource`));

  sql("insert into public.trainings (id, person, datum, titel, rueckblick) select '00000000-0000-0000-0000-0000000000d1', id, '2027-03-01', 'Bestehend', 'GEHEIMER RUECKBLICK' from public.personen where name = 'Cleo'; insert into public.training_teile (id, training_id, pos, block, minuten, uebung_id, notiz) values ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', 1, 'h1', 20, 'frei', 'GEHEIME NOTIZ'); update public.uebungen set titel = 'Rondo 4 gegen 2', coaching = 'Flach passen, (schnell)' where id = 'frei'");
  const cleo = ausweis(sql("select id from public.personen where name = 'Cleo'"));
  const roh = (daten, kopf) => fetch(MCP, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...kopf }, body: JSON.stringify(daten) });
  const rpc = async (method, params, t = cleo) => { const r = await roh({ jsonrpc: '2.0', id: 1, method, params }, { authorization: `Bearer ${t}` }), text = await r.text(); assert.equal(r.status, 200, text); const o = JSON.parse(text.match(/^data: (.*)$/m)?.[1] || text); assert.ok(!o.error, text); return o.result; };
  const ruf = async (name, a, t) => { const r = await rpc('tools/call', { name, arguments: a }, t), o = (() => { try { return JSON.parse(r.content[0].text); } catch { return { fehler: r.content[0].text }; } })(); assert.equal(!!r.isError, 'fehler' in o); assert.doesNotMatch(r.content[0].text, /GEHEIM/, name); return o; };

  const ohne = await roh({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, {}); assert.equal(ohne.status, 401); assert.match(ohne.headers.get('www-authenticate'), /^Bearer resource_metadata="http.*\/functions\/v1\/mcp\/oauth-protected-resource"$/);
  assert.equal((await roh({}, { authorization: `Bearer ${cleo}x` })).status, 401, 'falsche Unterschrift');
  const wo = await (await fetch(`${MCP}/oauth-protected-resource`)).json(); assert.match(wo.resource, /\/functions\/v1\/mcp$/); assert.match(wo.authorization_servers[0], /\/auth\/v1$/);

  const start = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '1' } }); assert.equal(start.protocolVersion, '2025-06-18'); assert.match(start.instructions, /Schweizer Schreibweise/); assert.match(start.instructions, /Frage nie nach Alter/);
  const { tools } = await rpc('tools/list', {}); assert.deepEqual(tools.map(t => t.name).sort(), ['training_speichern', 'trainings_lesen', 'uebung_anlegen', 'uebungen_lesen', 'uebungen_suchen', 'vereinstrainings_lesen', 'vorlagen_lesen']);
  assert.ok(!tools.some(t => /loeschen/.test(t.name)));

  let r = await ruf('uebungen_suchen', { text: '4:2 flach' }); assert.deepEqual([r.total, r.uebungen[0].id, r.uebungen[0].sterne], [1, 'frei', 4]);
  for (const text of ['"),or(', '*', 'a,b.c(d)', "'; drop table x", '%%', '\\']) assert.ok((await ruf('uebungen_suchen', { text })).total >= 0, text);
  assert.equal((await ruf('uebungen_suchen', { nur_favoriten: true })).total, 0); sql("update public.bewertungen set favorit_kinder = true, kommentar = 'GEHEIM' where sterne = 4"); assert.equal((await ruf('uebungen_suchen', { nur_favoriten: true })).total, 1);
  r = await ruf('uebungen_lesen', { ids: ['frei', 'zu1', 'x",y'] }); assert.equal(r.uebungen[0].coaching, 'Flach passen, (schnell)'); assert.equal(r.fehlen.length, 2, 'gesperrte Übung bleibt verborgen');
  r = await ruf('trainings_lesen', { von: '2027-03-01', bis: '2027-03-31' }); assert.equal(r.trainings[0].teile[0].uebung, 'Rondo 4 gegen 2');
  assert.match((await ruf('trainings_lesen', { von: '2020-01-01', bis: '2027-03-31' })).fehler, /100 Tage/);
  assert.match((await ruf('vereinstrainings_lesen', { von: '2027-03-01', bis: '2027-03-31' })).hinweis, /noch kein Team/);
  sql("insert into public.teams (person, name, fcf_team) select id, 'Meine FF14', 'FF14' from public.personen where name = 'Cleo'");
  r = await ruf('vereinstrainings_lesen', { von: '2027-03-01', bis: '2027-03-31' }); assert.deepEqual(r.trainings.map(t => t.datum.slice(8)), ['01', '08', '10', '22', '24', '29', '31']); assert.deepEqual([r.trainings[0].team, r.pausen], ['Meine FF14', ['Ferien vom 2027-03-15 bis 2027-03-21']]);
  const a = r.trainings.find(t => t.datum === '2027-03-08').anmeldung; assert.deepEqual([a.kommen, a.abgemeldet, a.offen, a.namen.dabei, 'anmeldung' in r.trainings[0]], [3, 1, 3, ['Mia K.', 'Mia L.'], false]); assert.ok(!JSON.stringify(r).includes(CODE), 'Code bleibt verborgen');
  sql("update public.verein_zugang set schluessel = 'fcf_' || repeat('b', 64)"); r = await ruf('vereinstrainings_lesen', { von: '2027-03-01', bis: '2027-03-31' }); assert.match(r.hinweis, /gilt nicht mehr/); assert.equal(r.trainings.length, 7, 'Plan bleibt da');
  sql('delete from public.verein_zugang'); r = await ruf('vereinstrainings_lesen', { von: '2027-03-01', bis: '2027-03-31' }); assert.ok(!r.hinweis && r.trainings.every(t => !t.anmeldung));
  const vorlage = (await ruf('vorlagen_lesen', {})).vorlagen[0]; assert.equal((await ruf('vorlagen_lesen', { id: vorlage.id })).vorlagen[0].teile.length, 1);

  assert.match((await ruf('training_speichern', { titel: 'X' })).fehler, /Datum/); assert.match((await ruf('training_speichern', { id: '00000000-0000-4000-8000-000000000099' })).fehler, /gibt es nicht/);
  assert.match((await ruf('training_speichern', { datum: '2027-03-02', teile: [{ block: 'h1', uebung_id: 'zu1' }] })).fehler, /gesperrt/); assert.equal(sql("select count(*) from public.trainings where datum = '2027-03-02'"), '0', 'alles oder nichts');
  const neu = (await ruf('training_speichern', { datum: '2027-03-02', titel: 'Passen', beginn: '18:30', anzahl: 14, fokus: ['TE'], teile: [{ block: 'p1', minuten: 12, titel: 'Fangen' }, { block: 'h1', minuten: 20, uebung_id: 'frei' }] })).gespeichert; assert.deepEqual(neu.teile.map(t => [t.block, t.minuten]), [['p1', 12], ['h1', 20]]); assert.equal(neu.beginn, '18:30:00');
  r = (await ruf('training_speichern', { id: '00000000-0000-0000-0000-0000000000d1', teile: [{ block: 'p1', minuten: 10, titel: 'Einlaufen' }, { id: '00000000-0000-0000-0000-0000000000d2', minuten: 25 }] })).gespeichert; assert.deepEqual(r.teile.map(t => t.minuten), [10, 25]);
  assert.equal(sql("select notiz from public.training_teile where id = '00000000-0000-0000-0000-0000000000d2'"), 'GEHEIME NOTIZ', 'Notiz bleibt');
  const v = (n, tore) => ({ titel: `${n} plus 1 gegen ${n} auf ${tore}`, spieler: `${n} + 1 gegen ${n}`, tore, a: n + 1, b: n, feld: `${n * 5} × 15 m`, skizzen: ['bibliothek/var.jpg'] });
  sql(`update public.uebungen set varianten = '${JSON.stringify([v(2, 'Tore'), v(3, 'Tore'), v(3, 'Minitore')])}' where id = 'frei'`);
  r = await ruf('uebungen_suchen', { text: '3 gegen 3 Minitore Rondo' }); assert.deepEqual([r.total, r.uebungen[0].varianten], [1, ['2 + 1 gegen 2', '3 + 1 gegen 3']]); assert.equal((await ruf('uebungen_suchen', { text: '5 gegen 5 Rondo' })).total, 0);
  r = await ruf('uebungen_lesen', { ids: ['frei'] }); assert.deepEqual(r.uebungen[0].varianten[2], { titel: '3 plus 1 gegen 3 auf Minitore', spieler: '3 + 1 gegen 3', tore: 'Minitore', personen: 7, feld: '15 × 15 m' });
  const mit = titel => ruf('training_speichern', { datum: '2027-03-03', teile: [{ block: 'h1', minuten: 20, uebung_id: 'frei', titel }] });
  assert.deepEqual((await mit(undefined)).ohne_variante, ['Rondo 4 gegen 2']); r = await mit('3 plus 1 gegen 3 auf Minitore'); assert.ok(!('ohne_variante' in r)); assert.equal(r.gespeichert.teile[0].titel, '3 plus 1 gegen 3 auf Minitore');
  const { angelegt } = await ruf('uebung_anlegen', { titel: 'Neue Idee', teil: 'ue', aufstellung: 'gruppe', gruppe_a: 3 }); assert.equal(sql(`select p.name from public.uebungen u join public.personen p on p.id = u.person where u.id = '${angelegt.id}'`), 'Cleo');
  const ben = ausweis(sql("select id from public.personen where name = 'Ben'")); assert.equal((await ruf('uebungen_suchen', {}, ben)).total, 0, 'gesperrte Person sieht nichts'); assert.equal((await ruf('trainings_lesen', { von: '2027-01-01', bis: '2027-03-31' }, ben)).trainings.length, 0);
  console.log('Connector stimmt'); ende(); process.exit(0);
})().catch(e => { console.error(e); ende(); process.exit(1); });
