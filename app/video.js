'use strict';
/* Videos von YouTube laufen direkt in der Übung. Geladen wird der Player erst nach dem Tippen, vorher erfährt YouTube nichts.
   Der Ausschnitt (video_ab, video_bis in Sekunden) lässt den Vorspann weg und läuft in Schleife. Andere Videos bleiben ein Link. */
const PLAYER = 'https://www.youtube-nocookie.com';
const videoId = link => String(link || '').match(/^https:\/\/(?:youtu\.be\/|(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:\S*&)?v=|embed\/|shorts\/))([\w-]{11})(?![\w-])/)?.[1] || null;
/* clip = kurzes bewegtes Bild, app = läuft in der App, link = öffnet YouTube oder eine andere Seite, leer = kein Video. */
const videoArt = u => u.skizzen.some(istClip) ? 'clip' : !u.video ? '' : videoId(u.video) && !u.video_extern ? 'app' : 'link';
const spieler = new Map();   // Fenster des Players → Empfänger
addEventListener('message', e => {
  if (e.origin !== PLAYER || !spieler.has(e.source)) return;
  try { spieler.get(e.source)(JSON.parse(e.data)); } catch { /* keine Nachricht für uns */ }
});
const videoZeit = s => `${Math.floor(s / 60)}:${zwei(Math.floor(s % 60))}`;
const ausschnitt = u => u.video_ab == null && u.video_bis == null ? '' : u.video_bis == null ? `ab ${videoZeit(u.video_ab)}` : `${videoZeit(u.video_ab ?? 0)} bis ${videoZeit(u.video_bis)}`;
/* «0:20», «1:05» oder «20». null = leer, NaN = ungültig. */
const sekunden = t => { if (!t.trim()) return null; const m = t.trim().match(/^(?:(\d{1,3})[:.])?(\d{1,4})$/); return m && (!m[1] || +m[2] < 60) ? +(m[1] || 0) * 60 + +m[2] : NaN; };
const aussenAdresse = u => { const nr = videoId(u.video); return nr && u.video_ab ? `https://www.youtube.com/watch?v=${nr}&t=${u.video_ab}s` : u.video; };
const aussenLink = (u, text) => el('a', { class: 'knopf', href: aussenAdresse(u), target: '_blank', rel: 'noopener noreferrer' }, text);

/* aendern: Wer die Übung ändern darf, legt den Ausschnitt fest. gesprochen: Das Video startet mit Ton. */
function videoFeld(u, aendern, gesprochen) {
  if (!u?.video || u.skizzen.some(istClip)) return null;
  const nr = videoId(u.video);
  if (!nr) return el('p', {}, aussenLink(u, gesprochen ? 'Kommentar ansehen' : 'Video ansehen'));
  if (u.video_extern) return externFeld(u, aendern);
  const feld = el('div', { class: 'video' }), dauerText = el('span', { class: 'leise' }), status = el('p', { class: 'meldung', role: 'status' });
  const beschrifte = () => { dauerText.textContent = ausschnitt(u) ? `Ausschnitt ${ausschnitt(u)}` : 'Ganzes Video'; };
  const laden = () => {
    if (!navigator.onLine) { status.textContent = 'Das Video braucht Internet.'; return; }
    const ab = u.video_ab ?? 0, frage = new URLSearchParams({ autoplay: 1, mute: gesprochen ? 0 : 1, playsinline: 1, rel: 0, enablejsapi: 1, origin: location.origin, ...(ab ? { start: ab } : {}), ...(u.video_bis ? { end: u.video_bis } : {}) });
    const rahmen = el('iframe', { class: 'player', title: `${gesprochen ? 'Kommentar' : 'Video'} zu ${u.titel}`, src: `${PLAYER}/embed/${nr}?${frage}`, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
    let zeit = null, gehoert = false;
    const sende = o => rahmen.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), PLAYER);
    const befehl = (func, ...args) => sende({ event: 'command', func, args });
    const vonVorne = () => { zeit = u.video_ab ?? 0; befehl('seekTo', zeit, true); befehl('playVideo'); };
    const hoere = m => {
      if (!gehoert) { gehoert = true; for (const k of knoepfe.children) k.disabled = false; }
      if (m.event === 'onError' && (m.info === 101 || m.info === 150)) {
        if (aendern) aendere('uebungen', u, { video_extern: true }); else u.video_extern = true;
        return feld.replaceWith(externFeld(u, aendern));
      }
      if (m.event === 'onError') { status.textContent = 'Dieses Video lässt sich hier nicht abspielen. Öffne es auf YouTube.'; return; }
      const t = m.info?.currentTime, fertig = m.info?.playerState === 0;
      if (fertig && ausschnitt(u)) return vonVorne();
      if (typeof t !== 'number') return;
      /* Nur beim Weiterlaufen zurückspringen. Wer im Video weiter nach hinten geht, darf dort bleiben. */
      if (u.video_bis && zeit !== null && zeit < u.video_bis && t >= u.video_bis && t - zeit < 3) return vonVorne();
      zeit = t;
    };
    const setze = felder => { aendere('uebungen', u, felder); beschrifte(); weg.hidden = !ausschnitt(u); status.textContent = ''; };
    const weg = el('button', { type: 'button', class: 'text', hidden: !ausschnitt(u), onclick: () => setze({ video_ab: null, video_bis: null }) }, 'Ganzes Video zeigen');
    const knoepfe = el('div', { class: 'paar' },
      el('button', { type: 'button', class: 'zweit', disabled: true, onclick: () => { const t = Math.floor(zeit ?? 0); setze({ video_ab: t, ...(u.video_bis != null && u.video_bis <= t ? { video_bis: null } : {}) }); } }, 'Ab hier'),
      el('button', { type: 'button', class: 'zweit', disabled: true, onclick: () => {
        const t = Math.ceil(zeit ?? 0); if (t <= (u.video_ab ?? 0)) { status.textContent = '«Bis hier» muss nach «Ab hier» liegen.'; return; }
        setze({ video_bis: t }); vonVorne();
      } }, 'Bis hier'));
    /* Der Player meldet sich erst, wenn man ihn anspricht. Alte Player fallen dabei aus der Liste. */
    rahmen.addEventListener('load', () => {
      for (const f of spieler.keys()) if (f.closed) spieler.delete(f);
      spieler.set(rahmen.contentWindow, hoere);
      let n = 0; const uhr = setInterval(() => { if (gehoert || ++n > 40 || !rahmen.isConnected) return clearInterval(uhr); sende({ event: 'listening' }); }, 250);
    });
    feld.replaceChildren(rahmen, el('div', { class: 'videozeile' }, dauerText, el('a', { href: u.video, target: '_blank', rel: 'noopener noreferrer' }, 'Auf YouTube öffnen')), status,
      ...(aendern ? [el('p', { class: 'leise' }, 'Lass das Video laufen und tippe am Anfang und am Ende der Übung.'), knoepfe, weg, speicherStatus()] : []));
  };
  feld.append(el('button', { type: 'button', class: 'zweit videostart', onclick: laden }, icon('spielen'), el('span', {}, gesprochen ? 'Kommentar abspielen' : 'Video abspielen'), dauerText), status);
  beschrifte(); return feld;
}

/* Trainer sprechen über die Übung. Steht getrennt vom Video der Übung und zählt nicht als solches. «&t=90» im Link startet bei 1:30. */
const kommentarFeld = u => !u.video_kommentar ? null : el('section', {}, el('h2', {}, 'Kommentar der Trainer'), videoFeld({ titel: u.titel, skizzen: [], video: u.video_kommentar, video_ab: +u.video_kommentar.match(/[?&]t=(\d{1,5})s?(?:&|$)/)?.[1] || null }, false, true));

/* Der Anbieter erlaubt dieses Video nur auf YouTube. Der Link startet dort, wo die Übung beginnt. */
function externFeld(u, aendern) {
  const link = aussenLink(u, 'Video auf YouTube ansehen'), status = el('p', { class: 'meldung', role: 'status' });
  const start = el('input', { type: 'text', inputmode: 'numeric', maxlength: 6, autocomplete: 'off', placeholder: '0:20', oninput: () => {
    const s = sekunden(start.value), gut = s === null || s >= 0 && s <= 36000; status.textContent = gut ? '' : 'Schreib die Zeit so: 0:20';
    if (gut) { aendere('uebungen', u, { video_ab: s || null, video_bis: null }); link.href = aussenAdresse(u); }
  } }); start.value = u.video_ab ? videoZeit(u.video_ab) : '';
  return el('div', { class: 'video' }, el('p', {}, link), el('p', { class: 'leise' }, `Der Anbieter zeigt dieses Video nur auf YouTube.${u.video_ab && !aendern ? ` Es startet bei ${videoZeit(u.video_ab)}.` : ''}`),
    ...(aendern ? [beschriftet('v-start', 'Start ohne Vorspann (Minute:Sekunde)', start), status, speicherStatus()] : []));
}
