// Adresse und öffentlicher Schlüssel der Datenbanken. Beide sind nicht geheim, der Schutz liegt in den Zugriffsregeln.
// Hier nie einen geheimen Schlüssel eintragen (sb_secret_… oder service_role).
window.KONFIG = {
  betrieb: { url: 'https://opephnndsklnidktpmly.supabase.co', schluessel: 'sb_publishable_X4b1Jl1zBHHNzYdva2J8ow_CAMqJfCc' },
  test: { url: 'https://rainpwilrolhnihjbthd.supabase.co', schluessel: 'sb_publishable_sAMpU8EDcON_CH8-oRylNg_GegnVneq' },
};
// scripts/bauen.sh setzt Umgebung und Version beim Veröffentlichen.
window.UMGEBUNG = 'test';
window.VERSION = 'Entwicklung';
