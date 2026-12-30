'use strict';
/* Hell bei Sonne, dunkel bei Flutlicht. Ohne eigene Wahl gilt die Einstellung des Geräts. Läuft vor dem ersten Bild. */
const systemDunkel = matchMedia('(prefers-color-scheme: dark)');
const themaWahl = wert => { try { if (wert === undefined) return localStorage.getItem('trainer-thema'); if (wert) localStorage.setItem('trainer-thema', wert); else localStorage.removeItem('trainer-thema'); } catch { /* kein Speicher */ } return null; };
const themaJetzt = () => themaWahl() || (systemDunkel.matches ? 'dunkel' : 'hell');
function themaSetzen(t = themaJetzt()) {
  document.documentElement.dataset.thema = t;
  document.querySelector('meta[name=theme-color]').content = t === 'dunkel' ? '#0E1713' : '#F4F6F3';
}
function themaWechseln() {
  const neu = document.documentElement.dataset.thema === 'dunkel' ? 'hell' : 'dunkel';
  themaWahl(neu === (systemDunkel.matches ? 'dunkel' : 'hell') ? '' : neu); themaSetzen(neu);
}
systemDunkel.addEventListener('change', () => themaSetzen()); themaSetzen();
