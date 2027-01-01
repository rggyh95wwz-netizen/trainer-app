'use strict';
/* Videos von YouTube laufen direkt in der Übung. Geladen wird der Player erst nach dem Tippen, vorher erfährt YouTube nichts.
   Der Ausschnitt (video_ab, video_bis in Sekunden) lässt den Vorspann weg und läuft in Schleife. Andere Videos bleiben ein Link. */
const PLAYER = 'https://www.youtube-nocookie.com';
const videoId = link => String(link || '').match(/^https:\/\/(?:youtu\.be\/|(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:\S*&)?v=|embed\/|shorts\/))([\w-]{11})(?![\w-])/)?.[1] || null;
const spieler = new Map();   // Fenster des Players → Empfänger
addEventListener('message', e => {
  if (e.origin !== PLAYER || !spieler.has(e.source)) return;
  try { spieler.get(e.source)(JSON.parse(e.data)); } catch { /* keine Nachricht für uns */ }
});
const videoZeit = s => `${Math.floor(s / 60)}:${zwei(Math.floor(s % 60))}`;
const ausschnitt = u => u.video_ab == null && u.video_bis == null ? '' : u.video_bis == null ? `ab ${videoZeit(u.video_ab)}` : `${videoZeit(u.video_ab ?? 0)} bis ${videoZeit(u.video_bis)}`;
const aussenLink = (u, text) => el('a', { class: 'knopf', href: u.video, target: '_blank', rel: 'noopener noreferrer' }, text);

/* aendern: Wer die Übung ändern darf, legt den Ausschnitt fest. */
function videoFeld(u, aendern) {
  if (!u?.video || u.skizzen.some(istClip)) return null;
  const nr = videoId(u.video);
  if (!nr) return el('p', {}, aussenLink(u, 'Video ansehen'));
  const feld = el('div', { class: 'video' }), dauerText = el('span', { class: 'leise' }), status = el('p', { class: 'meldung', role: 'status' });
  const beschrifte = () => { dauerText.textContent = ausschnitt(u) ? `Ausschnitt ${ausschnitt(u)}` : 'Ganzes Video'; };
  const laden = () => {
    if (!navigator.onLine) { status.textContent = 'Das Video braucht Internet.'; return; }
    const ab = u.video_ab ?? 0, frage = new URLSearchParams({ autoplay: 1, mute: 1, playsinline: 1, rel: 0, enablejsapi: 1, origin: location.origin, ...(ab ? { start: ab } : {}), ...(u.video_bis ? { end: u.video_bis } : {}) });
    const rahmen = el('iframe', { class: 'player', title: `Video zu ${u.titel}`, src: `${PLAYER}/embed/${nr}?${frage}`, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
    let zeit = null, gehoert = false;
    const sende = o => rahmen.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), PLAYER);
    const befehl = (func, ...args) => sende({ event: 'command', func, args });
    const vonVorne = () => { zeit = u.video_ab ?? 0; befehl('seekTo', zeit, true); befehl('playVideo'); };
    const hoere = m => {
      if (!gehoert) { gehoert = true; for (const k of knoepfe.children) k.disabled = false; }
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
  feld.append(el('button', { type: 'button', class: 'zweit videostart', onclick: laden }, icon('spielen'), el('span', {}, 'Video abspielen'), dauerText), status);
  beschrifte(); return feld;
}
