'use strict';
/* Anmelden mit Face ID oder Fingerabdruck (Passkey). Gesicht und Fingerabdruck bleiben auf dem Gerät.
   Einrichten kann ihn nur, wer schon angemeldet ist. Der Code per E-Mail bleibt als zweiter Weg. */
const kannPasskey = () => !!(window.PublicKeyCredential && navigator.credentials);
function passkeyFehler(e, einrichten) {
  if (e.code === 'passkey_disabled') return 'Face ID und Fingerabdruck sind noch nicht eingeschaltet. Nimm den Code per E-Mail.';
  if (e.code === 'webauthn_credential_not_found') return `Dieser Passkey gehört nicht zu ${window.UMGEBUNG === 'test' ? 'dieser Testversion' : 'dieser App'}. Melde dich mit dem Code an und richte ihn unter «Mehr» ein.`;
  if (e.code === 'webauthn_credential_exists' || e.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return 'Auf diesem Gerät ist das schon eingerichtet.';
  if (!e.status && !/fetch|network/i.test(e.message || '')) return einrichten ? 'Abgebrochen. Es wurde nichts eingerichtet.' : 'Abgebrochen oder auf diesem Gerät noch nicht eingerichtet. Melde dich sonst mit dem Code an.';
  return fehlertext(e);
}

function passkeyAnmelden() {
  if (!kannPasskey()) return null;
  return el('button', { type: 'button', id: 'passkey', onclick: async ev => {
    const knopf = ev.currentTarget; knopf.disabled = true;
    const { error } = await db.auth.signInWithPasskey();
    if (error) anmeldung(passkeyFehler(error));
  } }, 'Mit Face ID oder Fingerabdruck');
}

function passkeyFeld() {
  if (!kannPasskey()) return null;
  const liste = el('div'), status = el('p', { role: 'status' });
  const knopf = el('button', { type: 'button', class: 'zweit', onclick: async () => {
    knopf.disabled = true; status.className = ''; status.textContent = '';
    const { error } = await db.auth.registerPasskey();
    knopf.disabled = false; status.className = error ? 'meldung' : '';
    status.textContent = error ? passkeyFehler(error, true) : 'Eingerichtet. Beim nächsten Anmelden brauchst du keinen Code mehr.';
    if (!error) laden();
  } }, 'Auf diesem Gerät einrichten');
  async function laden() {
    const { data, error } = await db.auth.passkey.list();
    if (error) return;
    const tag = d => new Date(d).toLocaleDateString('de-CH', { dateStyle: 'short' });
    liste.replaceChildren(...data.map(p => el('div', { class: 'passkey' },
      el('p', {}, p.friendly_name || 'Passkey', el('span', { class: 'leise' }, ` · seit ${tag(p.created_at)}${p.last_used_at ? `, zuletzt ${tag(p.last_used_at)}` : ''}`)),
      el('button', { type: 'button', class: 'text', onclick: async () => {
        if (!confirm('Diesen Passkey entfernen? Danach meldest du dich dort wieder mit dem Code an.')) return;
        const { error: f } = await db.auth.passkey.delete({ passkeyId: p.id });
        status.className = f ? 'meldung' : ''; status.textContent = f ? fehlertext(f) : 'Entfernt.'; laden();
      } }, 'Entfernen'))));
  }
  laden();
  return el('section', { class: 'kasten' }, el('h2', {}, 'Face ID und Fingerabdruck'),
    el('p', { class: 'leise' }, 'Einmal einrichten, dann ohne Code anmelden. Mit dem iCloud-Schlüsselbund gilt es für iPhone und Mac zusammen.'), liste, knopf, status);
}
