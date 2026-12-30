// Adresse und öffentlicher Schlüssel der Datenbanken. Beide sind nicht geheim, der Schutz liegt in den Zugriffsregeln.
// Hier nie einen geheimen Schlüssel eintragen (sb_secret_… oder service_role).
window.KONFIG = {
  betrieb: { url: '', schluessel: '' },
  test: { url: '', schluessel: '' },
};
// scripts/bauen.sh setzt Umgebung und Version beim Veröffentlichen.
window.UMGEBUNG = 'test';
window.VERSION = 'Entwicklung';
