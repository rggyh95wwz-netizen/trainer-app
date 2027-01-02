'use strict';
/* Legt die App auf dem Gerät ab, damit sie ohne Netz startet. Daten speichert offline.js, nicht dieser Teil.
   Jede Version hat ihren eigenen Speicher. So passen die Dateien immer zusammen. */
const VERSION = 'Entwicklung';
const VORNE = `trainer-huelle|${self.registration.scope}|`, NAME = VORNE + VERSION;
const DATEIEN = ['./', 'app.css', 'thema.js', 'lib/barlow-400.woff2', 'lib/barlow-500.woff2', 'lib/barlow-600.woff2', 'lib/barlow-condensed-700.woff2', 'konfig.js', 'lib/supabase-2.121.0.js', 'offline.js', 'uebungen.js', 'video.js', 'varianten.js', 'trainings.js', 'start.js', 'planen.js', 'ablauf.js', 'passend.js', 'blatt.js', 'kurzhilfe.js', 'platz.js', 'grundsaetze.js', 'merken.js', 'werkzeuge.js', 'erfassen.js', 'tafel.js', 'zeichen.js', 'umbau.js', 'claude.js', 'verein.js', 'anmeldungen.js', 'einlesen.js', 'neu.js', 'passkey.js', 'app.js', 'manifest.webmanifest', 'icon.svg'];
const ADRESSEN = new Set(DATEIEN.map(d => new URL(d, self.registration.scope).href));

self.addEventListener('install', e => e.waitUntil((async () => {
  const speicher = await caches.open(NAME);
  await Promise.all([...ADRESSEN].map(async a => {
    const antwort = await fetch(new Request(a, { cache: 'reload' }));
    if (!antwort.ok) throw new Error(a);
    await speicher.put(a, antwort);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith(VORNE) && n !== NAME) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const adresse = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !ADRESSEN.has(adresse)) return;
  e.respondWith((async () => (await (await caches.open(NAME)).match(adresse)) || fetch(e.request))());
});
