'use strict';
/* Letzter Stand auf dem Gerät: alle Texte und die Skizzen der Trainings von heute bis in 7 Tagen. Beim Abmelden wird alles gelöscht. */
const SPEICHER = `trainer-${window.UMGEBUNG}-daten`;
const ablage = pfad => `${location.origin}${location.pathname}ablage/${pfad}`;
const kannAblegen = 'caches' in window;
/* Der Speicher kann fehlen oder voll sein. Die App läuft dann normal weiter, nur nicht ohne Netz. */
const versuche = async tun => { if (!kannAblegen) return null; try { return await tun(await caches.open(SPEICHER)); } catch { return null; } };

const gemerkt = () => versuche(async c => (await c.match(ablage('stand')))?.json());
const vergessen = async () => { anmeldungenVergessen(); wartend.clear(); bilderLokal.forEach(u => URL.revokeObjectURL(u)); bilderLokal.clear(); try { localStorage.removeItem(PACKLISTE); } catch { /* nichts da */ } if (kannAblegen) try { await caches.delete(SPEICHER); } catch { /* nichts da */ } };

let merkUhr;
function merken() {
  clearTimeout(merkUhr);
  merkUhr = setTimeout(() => { if (bib && !bib.ohneNetz) versuche(async c => { await c.put(ablage('stand'), new Response(JSON.stringify({ ...bib.roh, stand: Date.now() }))); await skizzenMerken(c); }); }, 1500);
}
async function skizzenMerken(c) {
  const bis = tagText(new Date(Date.now() + 7 * 864e5)), heute = tagText(new Date());
  const soll = new Set(bib.roh.trainings.filter(t => t.datum && t.datum >= heute && t.datum <= bis)
    .flatMap(t => teileVon(t.id)).flatMap(x => mitSkills(x) ? bib.uebungen.filter(istSkill).flatMap(u => u.skizzen) : uebungImTeil(x)?.skizzen || []));
  const vorne = ablage('skizze/'), da = new Set((await c.keys()).map(r => r.url).filter(u => u.startsWith(vorne)).map(u => u.slice(vorne.length)));
  for (const p of da) if (!soll.has(p)) await c.delete(vorne + p);
  const fehlt = [...soll].filter(p => !da.has(p));
  if (!fehlt.length) return;
  const { data } = await db.storage.from('skizzen').createSignedUrls(fehlt, 600);
  for (const d of data || []) if (d.signedUrl) { const r = await fetch(d.signedUrl); if (r.ok) await c.put(vorne + d.path, r); }
}
const bilderLokal = new Map();
async function skizzeLokal(pfad) {
  if (!bilderLokal.has(pfad)) {
    const blob = await versuche(async c => (await c.match(ablage(`skizze/${pfad}`)))?.blob());
    if (!blob) return null;
    bilderLokal.set(pfad, URL.createObjectURL(blob));
  }
  return bilderLokal.get(pfad);
}
