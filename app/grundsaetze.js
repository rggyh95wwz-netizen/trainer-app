'use strict';
/* Grundsätze und Prinzipien: die Basis-Coachingpunkte. Die Texte stehen nicht im Code, sondern als Einträge in der Sammlung:
   typ «Leitsatz» und «Grundsatz»: ein Satz pro Zeile in der Beschreibung.
   typ «Prinzip», gruppe «Prinzipien · Verteidigen»: Stichworte im Coaching, eine Zeile «Schnell: Distanz schliessen». Die erste Karte einer Gruppe erscheint bei den passenden Übungen. */
const satzliste = text => (text || '').split('\n').map(z => z.trim().replace(/^- /, '')).filter(Boolean);
const istGrundsatz = u => ['Leitsatz', 'Grundsatz'].includes(u?.typ), istPrinzip = u => u?.typ === 'Prinzip';
const grundsaetze = typ => bib.uebungen.filter(u => u.typ === typ).sort((a, b) => a.id.localeCompare(b.id));
const stichworte = u => satzliste(u.coaching).map(z => { const m = z.match(/^([^:]{2,30}):\s*(.+)$/); return m ? [m[1], m[2]] : [z, '']; });
const PASSEN_ZU = { Verteidigen: u => /nicht/.test(u.spielphase || '') || /verteidig|defensiv|pressing|ball erobern/i.test(`${u.titel} ${u.gruppe || ''}`) || artVon(u) === 'duell' };
const themaVon = u => (u.gruppe || '').split(' · ')[1] || 'Spiel';
const prinzipFuer = u => !u || istPrinzip(u) || istGrundsatz(u) ? null : grundsaetze('Prinzip').find(p => PASSEN_ZU[themaVon(p)]?.(u)) || null;

/* Ein Grundsatz pro Training, der Reihe nach. So kommen mit der Zeit alle dran. */
function grundsatzFuer(t) {
  const alle = grundsaetze('Grundsatz').flatMap(u => satzliste(u.beschreibung)); if (!alle.length || t.vorlage) return null;
  const n = bib.roh.trainings.filter(x => !x.vorlage && x.person === t.person && x.team_id === t.team_id && `${x.datum}${x.beginn || ''}` < `${t.datum}${t.beginn || ''}`).length;
  return alle[n % alle.length];
}
const grundsatzZeile = t => { const g = grundsatzFuer(t); return g ? el('a', { class: 'grundsatz', href: '#grundsaetze' }, icon('herz'), el('span', {}, g)) : null; };
const stichwortReihe = p => el('span', { class: 'stichworte' }, ...stichworte(p).map(([w]) => el('span', {}, w)));
/* Auf dem Platz: bei Übungen zum Verteidigen die Stichworte, sonst der Grundsatz des Trainings. Antippen zeigt mehr. */
function basisZeile(x, u) {
  const p = prinzipFuer(u); if (p) return el('button', { type: 'button', class: 'basis', 'aria-label': `${p.titel}. Mehr anzeigen`, onclick: () => platzBlatt(themaVon(p), ...grundsaetze('Prinzip').filter(q => q.gruppe === p.gruppe).map(prinzipKarte)) }, stichwortReihe(p));
  const g = u && istPrinzip(u) ? null : grundsatzFuer(trainingVon(x.training_id)); return g ? el('p', { class: 'grundsatz klein' }, icon('herz'), el('span', {}, g)) : null;
}
const basisFeld = u => { const p = prinzipFuer(u); return p ? el('section', { class: 'kasten' }, el('h2', {}, 'Basis'), stichwortReihe(p), el('p', {}, el('a', { class: 'verweis', href: '#grundsaetze' }, p.titel))) : null; };

const prinzipKarte = p => el('section', { class: 'kasten prinzip' }, el('h3', {}, p.titel), p.skizzen[0] ? skizze(p.skizzen[0], `Skizze: ${p.titel}`) : null,
  el('ol', {}, ...stichworte(p).map(([w, t]) => el('li', {}, el('strong', {}, w), t ? el('span', {}, t) : null))));
function grundsaetzeZeigen() {
  const leit = grundsaetze('Leitsatz').flatMap(u => satzliste(u.beschreibung)), listen = grundsaetze('Grundsatz'), prinzipien = grundsaetze('Prinzip'), themen = [...new Set(prinzipien.map(p => p.gruppe))];
  zeige(kopf('Grundsätze', '#mehr', 'Mehr'),
    leit.length ? el('div', { class: 'leitsatz' }, icon('herz'), ...leit.map(z => el('p', {}, z))) : null,
    ...listen.map(u => el('section', { class: 'kasten' }, el('h2', {}, u.titel), el('ul', { class: 'merk' }, ...satzliste(u.beschreibung).map(z => el('li', {}, z))))),
    ...themen.map(g => {
      const hier = bib.uebungen.filter(u => u.gruppe === g), ids = new Set(hier.map(u => u.id)), uebungen = hier.filter(u => !istPrinzip(u)), sessionen = bib.roh.trainings.filter(t => t.vorlage && teileVon(t.id).some(x => ids.has(x.uebung_id)));
      return el('section', { class: 'thema' }, el('h2', { class: 'gross' }, themaVon(hier[0])), ...hier.filter(istPrinzip).map(prinzipKarte),
        sessionen.length || uebungen.length ? el('div', { class: 'aufgaben' }, ...[...sessionen.map(t => [`#training/${t.id}`, t.titel, `Vorlage, ${summe(t.id)} Minuten`]), ...uebungen.map(u => [`#uebung/${u.id}`, u.titel, [TEILE[u.teil], u.feld].filter(Boolean).join(' · ')])]
          .map(([h, a, b]) => el('a', { class: 'karte einfach', href: h }, el('span', { class: 'text' }, el('strong', {}, a), el('span', { class: 'leise' }, b)), icon('rechts')))) : null);
    }),
    listen.length || prinzipien.length ? null : el('p', {}, 'Noch keine Grundsätze in der Sammlung.'));
  skizzenZeigen([...document.querySelectorAll('.prinzip img')]);
}
