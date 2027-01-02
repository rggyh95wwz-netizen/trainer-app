'use strict';
/* «Was ist neu»: bei jedem Pull Request oben einen Eintrag ergänzen. Die Prüfung verlangt ihn.
   Kurz und für Trainer geschrieben. Die oberste Nummer ist die Version, die gerade läuft. */
const NEUERUNGEN = [
  { pr: 42, datum: '2027-01-02', titel: 'Grundsätze und Prinzipien', punkte: ['Neu unter «Mehr»: «Grundsätze». Dort stehen deine Leitsätze und die Basis-Coachingpunkte, zum Beispiel fürs Verteidigen, mit passenden Übungen und fertiger Session.', 'Jedes Training bekommt einen Grundsatz für den Tag. Du siehst ihn am Start, beim Planen und auf dem Platz.', 'Bei Übungen zum Verteidigen stehen auf dem Platz die Stichworte. Tippe sie an, dann siehst du die ganze Karte.', 'Für den freiwilligen Start schlägt die App zuerst die Battlebox vor, sobald sie in der Sammlung ist.'] },
  { pr: 41, datum: '2027-01-02', titel: 'Neue Version sehen und aktualisieren', punkte: ['Ist eine neue Version da, steht es oben in der App und unten bei der Versionszeile. Ein Klick auf «Aktualisieren» genügt.', 'Die App lädt nicht mehr von selbst neu. Beim Planen und auf dem Platz erscheint der Hinweis nicht.', 'Unter «Was ist neu» siehst du, ob du die neuste Version hast.'] },
  { pr: 40, datum: '2027-01-02', titel: 'Merken und mehr auf dem Platz', punkte: ['Auf dem Platz gibt es unten eine orange Taste mit einem Plus. Ein Tippen hält fest, was dir auffällt: «Feld grösser», «Zu schwer», «Kommt gut an», eine eigene Notiz oder ein Bild vom Aufbau.', 'Die Notizen stehen danach beim Training, im Rückblick und bei der Übung. Nur du siehst sie. Ohne Netz bleiben sie auf dem Handy und werden später gespeichert.', 'Dazu kommen Match mit Toren und Zeit, Shotclock, Kommando, Skills, Big 4 und Stoppuhr. Die Trainingszeit läuft weiter. Ein Match-Resultat kommt zu den Notizen.'] },
  { pr: 38, datum: '2027-01-02', titel: 'Änderungen sofort auf allen Geräten', punkte: ['Planst du am Computer und öffnest danach die App am Handy, siehst du die Änderung nach wenigen Sekunden. Bisher dauerte es bis zu 10 Minuten.', 'Zieh die Seite am Handy nach unten, um die Daten sofort zu laden. Am Computer gibt es oben einen Knopf dafür. «Hell oder dunkel» findest du jetzt unter «Mehr» und auf den Unterseiten.', 'Hat sich nichts geändert, bleibt die Seite stehen, wo du warst.'] },
  { pr: 37, datum: '2027-01-02', titel: 'Auf dem Platz: alles auf einem Bildschirm', punkte: ['Jede Übung ist eine Karte mit grossem Bild und den wichtigsten Punkten. Wische nach links zur nächsten, zum Beispiel bei den Big 4. Drehst du das Handy, steht das Bild links und der Text rechts.', 'Der Countdown hängt an der echten Uhrzeit und wechselt von selbst zum nächsten Teil. Blätterst du voraus, läuft er weiter. Mit «Ab hier weiter» beginnt ein Teil früher oder später, der Rest verschiebt sich mit.', 'Eine Minute vor dem Wechsel kommen ein Ton und eine Ansage, was danach folgt. Dafür muss die App offen und das Handy laut sein.'] },
  { pr: 36, datum: '2027-01-02', titel: 'Goalietraining nicht mehr in der Planung', punkte: ['Das Goalietraining läuft separat. Beim Planen steht es darum nicht mehr in der Liste der Teile.', 'Wann die Goalies weg sind, siehst du weiterhin im Bild mit den Gruppen und auf dem Platz.'] },
  { pr: 34, datum: '2027-01-02', titel: 'Skills wechseln von selbst', punkte: ['Auf dem Platz kommt bei Ballhandling/Skills alle 60 Sekunden ein neuer, zufälliger Skill. Du musst die Zeit dafür nicht starten.', 'Mit «Nächster Skill» gehst du sofort weiter, dann beginnt die Minute neu.', 'Neben dem Countdown steht jetzt die Uhrzeit.'] },
  { pr: 33, datum: '2027-01-02', titel: 'Training auf einem Blatt', punkte: ['Beim Planen siehst du das ganze Training auf einem Blatt. Oben steht, wie viele Übungen geplant sind und was fehlt.', 'Jede Übung zeigt, wann sie zuletzt dran war: «Noch nie», «Vor 6 Tagen» oder «Vor 7 Wochen». Gezählt wird pro Team.', 'Tippe auf eine Lücke, und die App zeigt die passenden Übungen. Du kannst nach «Beste», «Noch nie» und «Lange her» sortieren.', '«Lücken füllen» setzt für jeden offenen Teil eine passende Übung ein. Gefällt dir etwas nicht, tippe auf «Andere Vorschläge» oder tausche einzeln.', 'Team, Kinder, Trainer, Ablauf und Thema stehen zusammen hinter «Ändern».', 'Am Computer stehen die letzten fünf Trainings neben dem neuen. So siehst du, was sich wiederholt.', 'Behoben: Beim Wechsel des Ablaufs rückte eine Big-4-Übung an die Stelle der Übung zum Aufwärmen.'] },
  { pr: 32, datum: '2027-01-02', titel: 'Nur passende Übungen', punkte: ['Beim Planen zeigt die App für jeden Teil zuerst nur Übungen, die dort Sinn machen: beim Aufwärmen mit Spass Fangspiele und Ballgefühl, beim Spielen lernen 1 gegen 1 und Überzahl, am Schluss Match und Turnier.', 'Das Alter zählt mit: Für Kinder bis 11 Jahre schlägt die App keine Kopfbälle und hohen Bälle vor.', 'Auch die Anzahl Kinder zählt. Was für die Gruppe zu gross ist, fehlt. Was in den letzten vier Wochen dran war, kommt weiter unten.', 'Mit «Alle Übungen» siehst du weiterhin die ganze Sammlung.'] },
  { pr: 31, datum: '2027-01-02', titel: 'Skills wechseln jede Minute', punkte: ['Im «FCF Kinderfussball Pool» ist das freie Spiel am Anfang nur noch ein Teil von 20 Minuten. Die ersten 15 sind freiwillig.', 'Skills stehen nicht mehr fest im Training. Auf dem Platz schlägt die App jede Minute einen anderen vor, beim Start mit «Ballhandling/Skills» und in der Trinkpause.', 'Passt ein Skill nicht, tippe auf «Anderer Skill».', 'Unter «Gruppen und Trainer» wählst du, ob der Goalietrainer da ist. Ist er nicht da, fällt das Goalietraining weg und die Goalies machen in den Gruppen mit.'] },
  { pr: 30, datum: '2027-01-02', titel: 'Gruppen tauschen zu zweit', punkte: ['Im «FCF Kinderfussball Pool» gibt es beim Spielen lernen nur noch Übung 1 und Übung 2, egal wie viele Gruppen es sind. Alle Kinder machen beide.', 'Je zwei Gruppen tauschen das Feld. Der Trainer bleibt und macht seine Übung zweimal.', 'Ist die Zahl der Gruppen ungerade, bleibt eine Gruppe bei ihrem Trainer. Er stellt von Übung 1 auf Übung 2 um.', 'In der zweiten Runde steht, wer tauscht und wer bleibt. Der Umbau zeigt, was umgestellt wird.'] },
  { pr: 29, datum: '2027-01-02', titel: 'FCF Kinderfussball Pool', punkte: ['Der Ablauf «Kinder in Gruppen» heisst neu «FCF Kinderfussball Pool» und ist neu aufgebaut: freiwilliger Start, Aufwärmen mit Spass, Spiel, Trinkpause, zwei Runden Spielen lernen und Schlussspiel.', 'Beim Lernen hat jeder Trainer eine Übung, die Gruppen wechseln. Für 1 bis 5 Gruppen legt die App die nötigen Übungen an.', 'Das Schlussspiel ist höchstens 6 gegen 6. Der Rest spielt auf einem zweiten Feld.', 'Die Goalies trainieren in zwei Gruppen je 30 Minuten daneben.', 'Den Start wählst du selber: Battlebox oder Ballhandling/Skills.', 'Sind Übungen «Ballhandling/Skills» in der Sammlung, schlägt die App für die Trinkpause jedes Mal drei andere vor.'] },
  { pr: 28, datum: '2027-01-02', titel: 'Abläufe zur Auswahl', punkte: ['Beim Planen wählst du unter «Ablauf», wie das Training aufgebaut ist: FCF Kinderfussball Pool, Winterthur E und F, SFV Kinderfussball, Südbaden, SFV Jugend oder DFB.', 'Die App schlägt die Anzahl Gruppen aus Kindern und Trainern vor. Du kannst sie ändern.', 'Beim Wechsel wandern deine Übungen in den passenden Teil. Hat etwas keinen Platz, fragt die App zuerst.', 'Das nächste Training eines Teams beginnt mit demselben Ablauf.'] },
  { pr: 27, datum: '2027-01-01', titel: 'Platzplan wie in den Übungen', punkte: ['Der Platzplan beim Umbau zeigt jetzt richtige Pylonen, flache Teller, Tore mit Netz und kleine Figuren.', 'Der Rasen ist ruhig und hellgrün, die Feldgrösse steht klein am Rand.', 'Ecken sind immer Pylonen. An Linien im Feld liegen flache Gummiteller, die den Ball nicht stören. Hohe Pylonen stehen, wo etwas umgeschossen wird.'] },
  { pr: 26, datum: '2027-01-01', titel: 'Umbau planen', punkte: ['Neu beim Training: «Umbau». Der Platzplan zeigt Schritt für Schritt, was vor dem Training steht, was du zwischen zwei Übungen umstellst und wie lange das etwa dauert.', 'Wähle ¼, ½ oder ganzen Platz. Die App legt die Felder an die Linien und nahe an den hohen Zaun, ein 5er-Tor mittig ins grosse. Felder mit Toren liegen nahe an der langen Seite, wo die Tore stehen.', 'Hat es Platz, stehen die Übungen nebeneinander bereit. Dann wechselst du ohne Umbau.', 'Im Hauptteil kannst du «Zwei Gruppen» wählen: Beide Übungen laufen gleichzeitig, nach der Hälfte wechseln die Gruppen.', 'Seid ihr zu zweit? Mit «2 Trainer» übt die Hauptgruppe in der vorgesehenen Grösse, der Rest macht die Übung angepasst auf einem kleineren Feld daneben. Die Anzahl Trainer kommt aus den Anmeldungen, du kannst sie ändern.', 'Pylonen stehen für Tore und Slalom, flache Teller für Ecken, Linien und Zonen.', 'Unter «Zaun und Tore» sagst du, wo der hohe Zaun steht und wie viele Tore du hast. Reichen die Minitore nicht, nimmt die App Pylonentore.', 'Kostet ein Wechsel viel Zeit, schlägt die App eine ähnliche Übung mit weniger Umbau vor.'] },
  { pr: 25, datum: '2027-01-01', titel: 'Big 4 einzeln', punkte: ['Ein neues Training bringt vier einzelne Big-4-Übungen mit: je eine für Fussgelenk, Knie, Hüfte und Hamstrings. Jede kannst du austauschen.', 'Beim nächsten Training kommen die nächsten vier dran.', 'Beim Einlesen werden die bisherigen Sets in deinen Trainings in einzelne Übungen aufgeteilt.'] },
  { pr: 24, datum: '2027-01-01', titel: 'Bewegte Skizzen', punkte: ['Die 12 Spielideen zeigen in einer kurzen Schleife, wie sie laufen. Unten steht zu jedem Schritt ein Satz.', 'Das läuft auch im Training, auf dem Platz und ohne Internet.'] },
  { pr: 23, datum: '2027-01-01', titel: 'Claude kennt die Varianten', punkte: ['Beim Planen mit Claude: Claude wählt die Spielerzahl, die zu deiner Gruppe passt, und speichert sie ins Training. Die App zeigt dann die richtige Skizze.'] },
  { pr: 22, datum: '2027-01-01', titel: 'Spielideen als Baukasten', punkte: ['Eine Spielidee hat jetzt Varianten: Tippe Spielerzahl und Tore an, dann wechseln Skizze und Feldgrösse.', 'Beim Planen schlägt die App die Spielerzahl vor, die zu deiner Anzahl Personen passt.', '«Nur 12 da» passt die Spielerzahl an, die Spielidee bleibt.', 'Neuer Filter «Spielerzahl» in der Übersicht.'] },
  { pr: 21, datum: '2027-01-01', titel: 'Weniger, dafür klarere Übungen', punkte: ['Beim Einlesen lassen sich sehr ähnliche Übungen zu einer zusammenlegen. Spielerzahl, Feld und Tore stehen dann als Varianten darin.', 'In deinen Trainings bleibt der bisherige Titel stehen, zum Beispiel «3 gegen 3 auf Minitore».'] },
  { pr: 20, datum: '2027-01-01', titel: 'Übung und Kommentar getrennt', punkte: ['Das Video oben zeigt nur noch die Übung selbst.', 'Sprechen Trainer über die Übung, steht dieses Video weiter unten bei «Kommentar der Trainer». Es läuft mit Ton.', 'Beide Links kannst du bei «Übung ändern» eintragen.'] },
  { pr: 19, datum: '2027-01-01', titel: 'Videos am richtigen Ort', punkte: ['Beim Einlesen können Videos zur passenden Übung mit Beschreibung und Skizze wechseln.', 'Doppelte Einträge werden zusammengelegt. Trainings, Sterne, Favoriten und Notizen ziehen mit um.'] },
  { pr: 18, datum: '2027-01-01', titel: 'Videos in der Übersicht', punkte: ['Auf der Karte siehst du, ob es ein Video gibt: «Clip», «Video» oder «YouTube».', '«Clip» geht auch ohne Netz, «Video» läuft in der App, «YouTube» öffnet YouTube.', 'Neuer Filter «Video», auch für Übungen ohne Video.'] },
  { pr: 17, datum: '2027-01-01', titel: 'Videos, die nur auf YouTube laufen', punkte: ['Erlaubt der Anbieter ein Video nur auf YouTube, zeigt die App direkt den Link dorthin.', 'Trag bei der Übung die Startzeit ein, dann beginnt das Video nach dem Vorspann.'] },
  { pr: 16, datum: '2027-01-01', titel: 'Videos direkt in der Übung', punkte: ['Videos von YouTube laufen in der App, auch auf dem Platz. Sie brauchen Internet.', 'Mit «Ab hier» und «Bis hier» legst du fest, welcher Teil läuft. So fällt der Vorspann weg.', 'Der Ausschnitt läuft in Schleife und zuerst ohne Ton.'] },
  { pr: 15, datum: '2027-01-01', titel: 'Bewegte Bilder', punkte: ['Übungen können ein kurzes bewegtes Bild zeigen. Es läuft von selbst, ohne Ton und ohne Vorspann.', 'Dazu kommt ein Schrittbild mit kurzen Sätzen für die Kinder.', 'Beides ist auf dem Platz auch ohne Netz da.'] },
  { pr: 14, datum: '2027-01-01', titel: 'Wer kommt ins Training?', punkte: ['Die App zeigt, wer sich in Sportmember angemeldet hat, nur mit Vornamen.', 'Die Anzahl Personen ist beim Planen ausgefüllt, sobald die Hälfte geantwortet hat.', 'Auch Claude kennt die Anmeldungen und fragt nicht mehr danach.', 'Verbinden unter «Mehr» mit einem Code aus der FCF Staff App.'] },
  { pr: 13, datum: '2027-01-01', titel: 'Claude fragt weniger', punkte: ['Claude schaut zuerst in der App nach Team, Zeit und letzten Trainings.', 'Es fragt nur noch, was dort nicht steht, zum Beispiel das Thema.'] },
  { pr: 12, datum: '2027-01-01', titel: 'Kurzhilfe beim Planen', punkte: ['Schreib oder sprich, was anders ist: «Nur 12 da», «75 Minuten», «Mehr Spiel» oder «Andere Übung».', 'Du siehst zuerst den Vorschlag und übernimmst oder verwirfst ihn.', 'Für alles Längere geht es weiter in der Claude-App.'] },
  { pr: 11, datum: '2027-01-01', titel: 'Trainings vom FC Frauenfeld', punkte: ['Wähle unter «Mehr» deine Teams. Ihre Trainingszeiten erscheinen in der Woche.', 'Ein Kreis beim Tag heisst: noch nicht geplant. Team, Beginn und Dauer sind beim Planen schon ausgefüllt.', 'Claude kennt diese Zeiten auch.'] },
  { pr: 10, datum: '2027-01-01', titel: 'Mit Claude planen', punkte: ['Die Claude-App liest deine Übungen und Trainings und speichert Pläne direkt hier.', 'Änderungen von Claude sind markiert. Du nimmst sie an oder zurück.', 'Claude kann nichts löschen und sieht keine Notizen und Rückblicke.', 'Die «Tafel» heisst jetzt «Aufstellen».'] },
  { pr: 9, datum: '2027-01-01', titel: 'Aufstellen', punkte: ['Zeigt für deine Anzahl Personen, wie viele Felder es braucht und wer abwechselt.', 'Die Packliste zählt Material und Leibchen mit.', 'Angaben dazu ergänzt du bei der Übung. Steht «4 gegen 2» im Titel, geht es von selbst.'] },
  { pr: 8, datum: '2027-01-01', titel: 'Eigene Übungen', punkte: ['Neue Übungen erfassen, mit Skizze oder Foto.', 'Übungen ändern, kopieren und löschen.', 'Eigene Übungen findest du über den Filter «Meine Auswahl».'] },
  { pr: 7, datum: '2027-01-01', titel: 'Face ID und «Was ist neu»', punkte: ['Anmelden mit Face ID oder Fingerabdruck. Einrichten unter «Mehr».', 'Unten auf der Seite steht, welcher Stand läuft und seit wann.', 'Diese Liste zeigt alle Änderungen, die neuste zuoberst.'] },
  { pr: 6, datum: '2026-12-30', titel: 'Neues Design', punkte: ['Woche auf einen Blick, hell und dunkel.', 'Planen auf der Zeitachse, mit Vorschlägen und Rückgängig.', 'Neue Ansicht für den Platz, Packliste und Rückblick.', 'Übungen als Wand aus Skizzen.'] },
  { pr: 5, datum: '2026-12-30', titel: 'Trainings planen', punkte: ['Trainings planen, auch aus Vorlagen.', 'Ansicht für den Platz mit Uhr und Ton.', 'Läuft auch ohne Netz.'] },
  { pr: 4, datum: '2026-12-30', titel: 'Übungen finden', punkte: ['Suchen, filtern, ansehen und bewerten.', 'Übungen und Quellen sperren.', 'Übungen einlesen.'] },
  { pr: 3, datum: '2026-12-30', titel: 'Anmeldung mit Code', punkte: ['Der Code kommt per E-Mail.'] },
  { pr: 2, datum: '2026-12-30', titel: 'Datenbank verbunden', punkte: ['Testversion und richtige App haben je eine eigene Datenbank.'] },
  { pr: 1, datum: '2026-12-30', titel: 'Fundament', punkte: ['Zugang nur für eingeladene Personen.'] },
];
const IST_TEST = window.UMGEBUNG === 'test';
const zeitpunkt = new Date(window.STAND);
const standText = () => `${IST_TEST ? 'Testversion' : `Version ${window.VERSION}`} · PR ${NEUERUNGEN[0].pr}${isNaN(zeitpunkt) ? '' : ` · ${zeitpunkt.toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' })}`}`;
/* Vor der Anmeldung nur Text, danach führt die Zeile zur Liste. */
const fuss = drin => {
  $('#version').replaceChildren(drin ? el('a', { href: '#neu' }, standText()) : standText());
  if (neueVersion) $('#version').append(el('br'), aktualisierenKnopf(`${neueVersion}: aktualisieren`));
};

/* Neue Version: sw.js lädt sie im Hintergrund. Erst wenn sie ganz da ist, erscheint der Hinweis. Neu geladen wird nur auf Klick. */
let neueVersion = '', gesucht = 0;
const aktualisierenKnopf = text => el('button', { type: 'button', onclick: async e => {
  const k = e.currentTarget; k.disabled = true;
  if (!offen.size || await speichereAlles()) location.reload(); else k.disabled = false;
} }, text);
function versionStand(text) { const p = $('#versionsstand'); if (p) p.replaceChildren(...(neueVersion ? [`${neueVersion} ist da. `, aktualisierenKnopf('Aktualisieren')] : [text])); }
async function versionDa() {
  try {
    /* Beide Dateien kommen jetzt schon aus der neuen Version. */
    const [konfig, neu] = await Promise.all(['konfig.js', 'neu.js'].map(async d => (await fetch(d)).text()));
    const version = konfig.match(/^window\.VERSION = '(.*)';/m)[1], pr = neu.match(/\{ pr: (\d+),/)[1];
    if (version === window.VERSION) return;
    neueVersion = IST_TEST ? `Neue Testversion mit PR ${pr}` : `Neue Version ${version}`;
  } catch { neueVersion = 'Neue Version'; }
  const b = $('#neueversion'); b.hidden = false; b.replaceChildren(el('span', {}, `${neueVersion} ist da.`), aktualisierenKnopf('Aktualisieren'));
  fuss(!!$('#version a')); versionStand();
}
async function versionSuchen() {
  gesucht = Date.now();
  try {
    const r = await navigator.serviceWorker?.getRegistration(); if (!r) return versionStand('');
    await r.update(); versionStand(r.installing || r.waiting ? 'Eine neue Version wird geladen …' : 'Du hast die neuste Version.');
  } catch { versionStand('Ohne Netz kann die App nicht nach einer neuen Version suchen.'); }
}
if ('serviceWorker' in navigator) {
  let hatte = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte) versionDa(); hatte = true; });
  const nachsehen = () => { if (document.visibilityState === 'visible' && Date.now() - gesucht > 3e5) versionSuchen(); };
  document.addEventListener('visibilitychange', nachsehen); addEventListener('online', nachsehen); setInterval(nachsehen, 6e5);
}

function neuZeigen() {
  const nurTest = n => IST_TEST && window.IM_BETRIEB && n.pr > window.IM_BETRIEB;
  zeige(kopf('Was ist neu', '#mehr', 'Mehr'),
    el('section', { class: 'kasten' }, el('h2', {}, 'Dieser Stand'), el('p', {}, standText()), el('p', { id: 'versionsstand', role: 'status' }, 'Die App sucht nach einer neuen Version …'),
      IST_TEST && window.IM_BETRIEB ? el('p', { class: 'leise' }, `In der richtigen App läuft Version ${window.BETRIEB_VERSION} mit PR ${window.IM_BETRIEB}.`) : null),
    ...NEUERUNGEN.map(n => el('section', { class: 'kasten' }, el('h2', {}, n.titel),
      el('p', { class: 'leise' }, `PR ${n.pr} · ${new Date(`${n.datum}T12:00`).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' })}${nurTest(n) ? ' · erst in der Testversion' : ''}`),
      el('ul', {}, ...n.punkte.map(p => el('li', {}, p))))));
  versionSuchen();
}
