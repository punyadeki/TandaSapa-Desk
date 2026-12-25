/**
 * Halaman masuk yang dibuka di browser. Google menolak login di dalam jendela aplikasi, jadi login dilakukan di
 * browser, lalu token Google-nya dikirim ke aplikasi lewat alamat lokal di komputer yang sama.
 */
import { initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, GoogleAuthProvider, inMemoryPersistence, initializeAuth, signInWithPopup } from 'firebase/auth';
import config from '../../firebase-applet-config.json';

const auth = initializeAuth(initializeApp({ apiKey: config.apiKey, authDomain: config.authDomain, projectId: config.projectId, appId: config.appId }), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver
});
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

const button = document.querySelector('button')!;
const text = document.querySelector('p')!;
const kode = new URLSearchParams(location.search).get('kode') || '';
history.replaceState(null, '', '/');

button.onclick = async () => {
  button.disabled = true;
  try {
    const idToken = GoogleAuthProvider.credentialFromResult(await signInWithPopup(auth, provider))?.idToken;
    if (!idToken) throw new Error('Google tidak mengirim token');
    const r = await fetch('/selesai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kode, idToken }) });
    if (!r.ok) throw new Error('Halaman ini sudah kedaluwarsa. Klik "Masuk dengan Google" lagi di aplikasi.');
    button.remove();
    text.textContent = 'Berhasil masuk. Tutup halaman ini dan kembali ke TandaSapa Desk.';
  } catch (e: any) {
    button.disabled = false;
    if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') return;
    text.textContent =
      e?.code === 'auth/unauthorized-domain'
        ? 'Domain "localhost" belum diizinkan. Tambahkan di Firebase Console → Authentication → Settings → Authorized domains.'
        : e?.code === 'auth/popup-blocked'
          ? 'Browser memblokir jendela Google. Izinkan pop-up untuk halaman ini, lalu coba lagi.'
          : `Gagal masuk: ${e?.message || e}`;
  }
};
