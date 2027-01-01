// Adresse und öffentlicher Schlüssel der Datenbanken. Beide sind nicht geheim, der Schutz liegt in den Zugriffsregeln.
// Hier nie einen geheimen Schlüssel eintragen (sb_secret_… oder service_role).
window.KONFIG = {
  betrieb: { url: 'https://opephnndsklnidktpmly.supabase.co', schluessel: 'sb_publishable_X4b1Jl1zBHHNzYdva2J8ow_CAMqJfCc' },
  test: { url: 'https://rainpwilrolhnihjbthd.supabase.co', schluessel: 'sb_publishable_sAMpU8EDcON_CH8-oRylNg_GegnVneq' },
};
// scripts/bauen.sh setzt diese Werte beim Veröffentlichen. IM_BETRIEB: Nummer des neusten PRs in der richtigen App.
window.UMGEBUNG = 'test';
window.VERSION = 'Entwicklung';
window.STAND = '';
window.BETRIEB_VERSION = '';
window.IM_BETRIEB = 0;
