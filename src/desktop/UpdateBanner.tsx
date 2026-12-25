import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { installUpdate, useUpdate } from './update';

/** Pemberitahuan versi baru di pojok kanan bawah */
export const UpdateBanner: React.FC = () => {
  const s = useUpdate();
  const [later, setLater] = useState('');
  if (s.kind !== 'downloading' && !(s.kind === 'available' && later !== s.version)) return null;
  return (
    <div role="status" className="fixed bottom-6 right-6 z-[70] w-80 rounded-2xl bg-ink p-5 text-white shadow-2xl print:hidden">
      {s.kind === 'available' ? (
        <>
          <p className="text-sm font-semibold">Versi {s.version} tersedia</p>
          {s.notes && <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-line text-xs text-white/70">{s.notes}</p>}
          <p className="mt-1 text-xs text-white/70">Simpan dulu pekerjaanmu. Aplikasi akan dibuka ulang.</p>
          <div className="mt-4 flex gap-2">
            <button onClick={installUpdate} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200">
              <Download className="h-3.5 w-3.5" /> Perbarui
            </button>
            <button onClick={() => setLater(s.version)} className="rounded-full px-3 py-2 text-xs text-white/70 hover:text-white">
              Nanti
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold">Mengunduh pembaruan…</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className={`h-full rounded-full bg-white transition-[width] ${s.percent === null ? 'w-1/3 animate-pulse' : ''}`} style={s.percent === null ? undefined : { width: `${s.percent}%` }} />
          </div>
        </>
      )}
    </div>
  );
};
