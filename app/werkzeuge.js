'use strict';
/* Helfer auf dem Platz: Match, Shotclock, Kommando, Skills, Big 4 und Stoppuhr. Jeder füllt den Bildschirm, die Trainingszeit läuft weiter. */
const TEAMFARBEN = ['Blau', 'Gelb', 'Grau', 'Orange'], farbe = f => `farbe-${f.toLowerCase()}`;
const WERKE = [['Match', 'match', (id, merke) => match(merke, false)], ['Shotclock', 'stoppuhr', (id, merke) => match(merke, true)], ['Kommando', 'rufen', () => kommando()], ['Skills', 'ball', id => skillWerk(id)], ['Big 4', 'hantel', id => big4Werk(id)], ['Stoppuhr', 'stoppuhr', () => stoppuhr()]];
const big4Zu = id => { const im = [...new Set(teileVon(id).map(uebungVon).filter(u => u?.id.startsWith('B4-')))]; return im.length ? im : ['FU', 'KN', 'HÜ', 'HA'].map(b => bib.nachId.get(`B4-${b}1`)).filter(Boolean); };
const werkzeugeFuer = () => WERKE.filter(([n]) => n === 'Skills' ? bib.uebungen.some(istSkill) : n === 'Big 4' ? bib.uebungen.some(u => u.id.startsWith('B4-')) : true);

/* Hängt am Body, damit ein Wechsel des Teils das Fenster nicht schliesst. bauen() gibt zurück, was zehnmal pro Sekunde läuft. */
function werkFenster(name, bauen, amEnde) {
  const flaeche = el('div', { class: 'werkflaeche' }), rest = el('span', { class: 'name' }); let uhr;
  const d = el('dialog', { class: 'werk', 'aria-label': name, onclose: () => { clearInterval(uhr); window.speechSynthesis?.cancel(); d.remove(); amEnde?.(); } },
    el('div', { class: 'werkkopf' }, el('strong', {}, name), el('span', {}, 'Training ', rest), el('button', { type: 'button', onclick: () => d.close() }, 'Schliessen')), flaeche);
  const tick = bauen((...k) => flaeche.replaceChildren(...k.filter(Boolean)));
  const laufe = () => { schreibe(rest, $('.platz .uhr')?.textContent || ''); tick?.(); };
  document.body.append(d); d.showModal(); laufe(); uhr = setInterval(laufe, 100);
}
const schreibe = (e, text) => { if (e.textContent !== String(text)) e.textContent = text; };
/* Zählt an der echten Zeit, auch wenn der Bildschirm kurz aus war. */
const zaehler = sek => { let bis = null, steht = sek; return { rest: () => bis === null ? steht : Math.max(0, (bis - Date.now()) / 1000), an: () => bis !== null, los() { if (bis === null) bis = Date.now() + steht * 1000; }, halt() { steht = this.rest(); bis = null; }, stell(s) { steht = s; if (bis !== null) bis = Date.now() + s * 1000; } }; };
/* Auswahl mit Knöpfen nebeneinander. */
const wahlReihe = (titel, werte, jetzt, tun, text = String) => el('div', { class: 'werkwahl', role: 'group', 'aria-label': titel }, el('strong', {}, titel), el('div', {}, ...werte.map(w => el('button', { type: 'button', 'aria-pressed': String(w === jetzt), onclick: () => tun(w) }, text(w)))));
const voll = (text, tun) => el('button', { type: 'button', class: 'werklos', onclick: tun }, text);

/* Die letzte Wahl gilt beim nächsten Mal wieder. */
const spielWahl = { minuten: 4, shot: 10, teams: ['Blau', 'Gelb'] };
function match(merke, mitShot) {
  const w = spielWahl; let tore = null, spiel = null, ende = false;
  const sichern = () => { if (merke && bib && tore && (ende || tore.length)) merke(`${mitShot ? 'Shotclock' : 'Match'}: ${w.teams.map((f, i) => `${f} ${tore.filter(x => x === i).length}`).join(', ')}`); tore = null; };
  werkFenster(mitShot ? 'Shotclock' : 'Match', zeig => {
    let tick = null;
    const wahl = () => { tick = null; zeig(el('div', { class: 'werkmitte' }, wahlReihe('Dauer in Minuten', [2, 3, 4, 5, 6, 8, 10], w.minuten, m => { w.minuten = m; wahl(); }), mitShot ? wahlReihe('Sekunden pro Angriff', [6, 8, 10, 15, 20], w.shot, s => { w.shot = s; wahl(); }) : null,
      ...[0, 1].map(i => wahlReihe(`Team ${i + 1}`, TEAMFARBEN, w.teams[i], f => { if (w.teams[1 - i] === f) w.teams[1 - i] = w.teams[i]; w.teams[i] = f; wahl(); }))), voll('Anpfiff', spielen)); };
    const spielen = () => {
      tore = []; ende = false; spiel = zaehler(w.minuten * 60); const shot = zaehler(w.shot), teams = [...w.teams]; let rot = 0, vorher = w.shot;
      const uhrzeit = el('div', { class: 'werkuhr', role: 'timer' }), zahl = teams.map(() => el('span', { class: 'werkzahl' }, '0')), stand = () => teams.map((_, i) => tore.filter(x => x === i).length);
      const male = () => stand().forEach((n, i) => schreibe(zahl[i], n)), neuerShot = () => { shot.stell(w.shot); vorher = w.shot; rot = 0; };
      const shotZahl = el('span', { class: 'werkzahl' }), shotText = el('span'), shotKnopf = mitShot ? el('button', { type: 'button', class: 'shot', onclick: () => { if (ende) return; neuerShot(); signal([[0, 660]]); } }, shotZahl, shotText) : null;
      const pause = el('button', { type: 'button', onclick: () => { if (ende) { sichern(); return wahl(); } for (const z of [spiel, shot]) if (z.an()) z.halt(); else z.los(); } });
      zeig(uhrzeit, el('div', { class: 'werkteams' }, ...teams.map((f, i) => el('button', { type: 'button', class: farbe(f), 'aria-label': `Tor für ${f}`, onclick: () => { tore.push(i); male(); neuerShot(); signal([[0, 880], [.18, 1320]]); ansage(stand().join(' zu ')); } }, el('span', {}, f), zahl[i]))), shotKnopf,
        el('div', { class: 'werkreihe' }, pause, el('button', { type: 'button', onclick: () => { tore.pop(); male(); } }, 'Tor zurück')));
      spiel.los(); shot.los(); signal([[0, 1320]]);
      tick = () => {
        schreibe(uhrzeit, minSek(Math.ceil(spiel.rest()))); schreibe(pause, ende ? 'Neues Spiel' : spiel.an() ? 'Pause' : 'Weiter');
        if (!ende && spiel.rest() <= 0) { ende = true; spiel.halt(); shot.halt(); signal(); ansage(`Abpfiff. ${stand().join(' zu ')}`); }
        if (!mitShot) return;
        const s = Math.ceil(shot.rest()); if (!ende && shot.an()) { if (s <= 0) { neuerShot(); rot = Date.now() + 1500; signal([[0, 220], [.25, 180]]); ansage('Ballwechsel'); } else if (s < vorher && s <= 3) signal([[0, 990]]); if (s > 0) vorher = s; }
        schreibe(shotZahl, ende ? '–' : Math.ceil(shot.rest())); schreibe(shotText, ende ? 'Abpfiff' : rot > Date.now() ? 'Ballwechsel' : 'Neu starten'); shotKnopf.classList.toggle('rot', !ende && (rot > Date.now() || s <= 3));
      };
    };
    wahl(); return () => tick?.();
  }, sichern);
}

/* Das Handy ruft Farben oder Richtungen. Wer es hochhält, zeigt sie auch. */
const RUFE = { Farben: TEAMFARBEN, Richtungen: ['Links', 'Rechts', 'Vor', 'Zurück'] }; let rufArt = 'Farben';
function kommando() {
  werkFenster('Kommando', zeig => {
    let naechstes = null, wort = '';
    const wahl = () => { naechstes = null; window.speechSynthesis?.cancel(); zeig(el('div', { class: 'werkmitte' }, wahlReihe('Was wird gerufen?', Object.keys(RUFE), rufArt, a => { rufArt = a; wahl(); }), el('p', {}, 'Alle 3 bis 5 Sekunden kommt etwas Neues. Halte das Handy hoch, dann sehen es alle.')), voll('Los', rufen)); };
    const rufen = () => {
      const l = RUFE[rufArt].filter(x => x !== wort); wort = l[Math.floor(Math.random() * l.length)]; naechstes = Date.now() + 3000 + Math.random() * 2000;
      zeig(el('button', { type: 'button', class: `ruf ${rufArt === 'Farben' ? farbe(wort) : ''}`, onclick: wahl }, el('span', { class: 'werkzahl' }, wort), el('span', {}, 'Tippen: Stopp'))); signal([[0, 880]]); ansage(wort);
    };
    wahl(); return () => { if (naechstes !== null && Date.now() >= naechstes) rufen(); };
  });
}

function stoppuhr() {
  werkFenster('Stoppuhr', zeig => {
    let seit = null, summe = 0; const anzeige = el('div', { class: 'werkuhr gross', role: 'timer' }), stand = () => (summe + (seit === null ? 0 : Date.now() - seit)) / 1000;
    const los = voll('Start', () => { if (seit === null) seit = Date.now(); else { summe += Date.now() - seit; seit = null; } signal([[0, 1200]]); });
    zeig(el('div', { class: 'werkmitte' }, anzeige), el('div', { class: 'werkreihe' }, el('button', { type: 'button', onclick: () => { summe = 0; if (seit !== null) seit = Date.now(); } }, 'Auf null')), los);
    return () => { const s = stand(), m = Math.floor(s / 60); schreibe(anzeige, `${m ? `${m}:` : ''}${(s % 60).toFixed(1).padStart(m ? 4 : 1, '0').replace('.', ',')}`); schreibe(los, seit === null ? summe ? 'Weiter' : 'Start' : 'Stopp'); };
  });
}

/* Dieselbe Karte wie in der Trinkpause, dazu sagt das Handy den Namen. */
function skillWerk(id) {
  werkFenster('Skills', zeig => {
    const k = skillKarte(id, {}); let gesagt = ''; zeig(el('div', { class: 'werkkarte' }, k.node));
    return () => { k.stelle(); const n = k.node.querySelector('.kartentitel')?.textContent || ''; if (n !== gesagt) { gesagt = n; signal([[0, 880]]); ansage(n); } };
  });
}

/* Vier Übungen nacheinander, 25 Sekunden pro Übung oder pro Seite. Dazwischen 5 Sekunden zum Umstellen. */
const BIG4ZEIT = 25, BIG4WECHSEL = 5;
function big4Werk(id) {
  const schritteAlle = big4Zu(id).flatMap(u => { const beide = /pro (Bein|Seite)/i.test([u.organisation, u.beschreibung, u.coaching].join(' ')); return (beide ? [1, 2] : [0]).map(seite => ({ u, seite })); });
  werkFenster('Big 4', zeig => {
    let i = 0, pauseVor = false, fertig = false; const z = zaehler(BIG4ZEIT), anzeige = el('div', { class: 'werkuhr', role: 'timer' }), text = el('p', {}), titel = el('h2', { class: 'gross' }), bild = el('div', { class: 'werkbild' }); let zu = null;
    const nr = () => { const us = [...new Set(schritteAlle.map(s => s.u))]; return `${us.indexOf(schritteAlle[i].u) + 1} von ${us.length}`; };
    const male = () => { const { u } = schritteAlle[i]; if (u === zu) return; zu = u; titel.textContent = u.titel; const b = u.skizzen.length ? skizze(u.skizzen[0], bildName(u.skizzen, 0, u.titel)) : null; bild.replaceChildren(...(b ? [b] : [])); if (b) skizzenZeigen([b]); };
    const gehe = n => { if (n >= schritteAlle.length) { fertig = true; z.halt(); signal(); ansage('Big 4 fertig'); return; } const wechsel = schritteAlle[n].u === schritteAlle[i].u; i = n; male(); pauseVor = z.an(); z.stell(pauseVor ? BIG4WECHSEL : BIG4ZEIT); if (pauseVor) { signal([[0, 660]]); ansage(wechsel ? 'Seite wechseln' : schritteAlle[i].u.titel); } };
    const los = el('button', { type: 'button', onclick: () => { if (fertig) { fertig = false; i = 0; z.stell(BIG4ZEIT); male(); } else if (z.an()) return z.halt(); z.los(); signal([[0, 1320]]); ansage('Los'); } });
    zeig(bild, titel, text, anzeige, el('div', { class: 'werkreihe' }, los, el('button', { type: 'button', onclick: () => { if (fertig) return; const n = schritteAlle.findIndex((s, k) => k > i && s.u !== schritteAlle[i].u); gehe(n < 0 ? schritteAlle.length : n); } }, 'Nächste'))); male();
    return () => {
      if (z.an() && z.rest() <= 0) { if (pauseVor) { pauseVor = false; z.stell(BIG4ZEIT); signal([[0, 1320]]); ansage('Los'); } else gehe(i + 1); }
      const { seite } = schritteAlle[i]; schreibe(text, fertig ? 'Alle vier sind gemacht.' : [nr(), seite ? `Seite ${seite} von 2` : '', pauseVor ? 'Bereit machen' : ''].filter(Boolean).join(' · ')); schreibe(anzeige, fertig ? 'Fertig' : Math.ceil(z.rest())); schreibe(los, fertig ? 'Nochmals' : z.an() ? 'Pause' : 'Start');
    };
  });
}
