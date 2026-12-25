import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { AppUser } from '../types';
import { cancelGoogleSignIn, fetchUsersFromCloud, signInWithGoogleAuth, signOutAuth } from '../services/firebase';

interface LoginPageProps {
  onLoginSuccess: (user: AppUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const gUser = await signInWithGoogleAuth();
      if (!gUser) return;
      if (!gUser.email) {
        await signOutAuth().catch(() => {});
        setErrorMsg('Akun Google ini tidak punya alamat email.');
        return;
      }
      // Firestore rules only open the team list to emails on access/members, so a stranger's read is refused outright
      const team = await fetchUsersFromCloud().catch((err: any) => {
        if (err?.code === 'permission-denied') return [] as AppUser[];
        throw err;
      });
      const matched = team.find(u => u.email.trim().toLowerCase() === gUser.email!.toLowerCase());
      // A Google account grants nothing by itself: only accounts an admin added (Pengaturan → Pengguna) and kept active may enter
      if (!matched || matched.status === 'Suspended') {
        await signOutAuth().catch(() => {});
        setErrorMsg(
          matched
            ? 'Akun ini sedang dinonaktifkan oleh Administrator. Hubungi Owner.'
            : `${gUser.email} belum terdaftar. Minta admin menambahkannya di Pengaturan → Pengguna.`
        );
        return;
      }
      onLoginSuccess({ ...matched, avatar: matched.avatar || gUser.photoURL || undefined });
    } catch (err: any) {
      console.warn('Google sign in error:', err);
      await signOutAuth().catch(() => {});
      setErrorMsg('Gagal masuk: ' + (err?.message || err || 'coba lagi'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen w-full bg-canvas font-sans lg:grid-cols-[1.1fr_1fr]">
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-50 h-8" />
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <img src="/tanda-sapa-mark.png" alt="Tandasapa" className="h-10 w-20 object-contain invert" />
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
          <p className="mb-6 text-[10px] font-bold uppercase tracking-[0.3em] text-white/40">Guest Management System</p>
          <h1 className="font-serif text-7xl font-normal leading-[0.95] tracking-tight text-white xl:text-8xl">
            The Art of
            <br />
            <span className="italic text-white/40">Arriving.</span>
          </h1>
          <p className="mt-8 max-w-sm text-sm font-light leading-relaxed text-white/50">
            Workspace internal tim Tandasapa — project, jadwal event, invoice, dan keuangan dalam satu tempat.
          </p>
        </motion.div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-white/30">© {new Date().getFullYear()} Tanda Sapa · Surabaya</p>
      </section>

      {/* Form */}
      <main className="flex items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm"
        >
          <img src="/tanda-sapa-mark.png" alt="Tandasapa" className="mb-10 h-9 w-[72px] object-contain lg:hidden" />
          <p className="eyebrow mb-4">Internal access</p>
          <h2 className="font-serif text-4xl font-normal leading-tight text-zinc-900">
            Selamat <span className="italic text-zinc-400">datang.</span>
          </h2>
          <p className="mt-2 text-sm font-light text-zinc-500">Masuk dengan akun Google yang sudah didaftarkan admin.</p>

          {errorMsg && (
            <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          <button type="button" onClick={handleGoogleLogin} disabled={loading} className="btn-pill mt-8 w-full !py-3.5">
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white">
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              </span>
            )}
            {loading ? 'Lanjutkan di browser…' : 'Masuk dengan Google'}
          </button>
          {loading && (
            <button type="button" onClick={() => cancelGoogleSignIn()} className="mt-3 w-full py-2 text-xs text-zinc-500 hover:text-zinc-900">
              Batalkan
            </button>
          )}
        </motion.div>
      </main>
    </div>
  );
};
