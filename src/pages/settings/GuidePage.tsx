import React from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { AllocationBar } from '../finance/AllocationPage';

const MONEY_FLOW: { title: string; body: React.ReactNode; link?: { to: string; label: string } }[] = [
  {
    title: 'Pembayaran klien masuk ke rekening operasional',
    body: 'Setiap DP dan pelunasan dicatat di project (bagian Pembayaran). Aplikasi otomatis menghitungnya sebagai kas masuk ke rekening operasional.',
    link: { to: '/project', label: 'Buka project' }
  },
  {
    title: 'DP untuk acara yang masih jauh diamankan di escrow',
    body: 'Bila acara masih lebih dari 14 hari lagi, pindahkan DP ke rekening escrow agar tidak terpakai untuk biaya lain. Daftar “Perlu dipindahkan” menunjukkan nominalnya.',
    link: { to: '/keuangan/rekening', label: 'Rekening & escrow' }
  },
  {
    title: 'H-14: dana escrow dicairkan untuk persiapan',
    body: 'Mendekati acara, cairkan dana escrow kembali ke operasional untuk transport, konsumsi, dan bahan cetak.'
  },
  {
    title: 'Petty cash untuk kebutuhan lapangan',
    body: 'Kru memakai kas kecil yang sudah diberi modal awal, bukan uang pribadi. Setiap pemakaian dicatat di Pengeluaran; isi ulang petty cash dari operasional sebesar pengeluaran yang tercatat.',
    link: { to: '/keuangan/pengeluaran', label: 'Pengeluaran' }
  },
  {
    title: 'H+1: honor kru dibayar',
    body: 'Bayar honor lewat menu Honor kru. Nominal mengikuti rate card & paket, dan setiap pembayaran otomatis tercatat sebagai pengeluaran event.',
    link: { to: '/keuangan/honor-kru', label: 'Honor kru' }
  },
  {
    title: 'Setelah acara selesai & lunas: bagi sisanya 50 / 30 / 20',
    body: 'Yang dibagi adalah sisa setelah HPP dan overhead, bukan kas masuk. Lihat menu Alokasi kas. Catat transfer gaji founder (operasional → tim internal, jenis “Gaji founder”) dan laba ditahan (operasional → laba) sebagai mutasi.',
    link: { to: '/keuangan/alokasi', label: 'Alokasi kas' }
  }
];

const EVENT_FLOW = [
  ['H-14', 'Data tamu dari klien', 'Nama tamu, kategori, nomor WhatsApp, dan desain undangan diterima. Masukkan ke sistem & buat QR.'],
  ['H-10', 'Briefing & demo ke WO', 'Tunjukkan alur check-in, titik registrasi, dan penanganan tamu tanpa undangan.'],
  ['H-7', 'Konfirmasi device & kru', 'Tetapkan unit PC/printer, operator per device, dan cek listrik & internet venue.'],
  ['H-1', 'Briefing akhir kru', 'Gladi alur scan, cek baterai & kertas thermal, siapkan perangkat cadangan.'],
  ['Hari-H', 'Eksekusi acara', 'Kru standby sebelum tamu datang. Catat lembur & manual call tambahan di project.'],
  ['H+1–3', 'Laporan terkirim', 'Kirim rekap kehadiran, waktu check-in dan data gift ke klien, lalu minta testimoni.']
];

export const GuidePage: React.FC = () => (
  <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
    <Card className="p-5 md:p-8">
      <p className="eyebrow">SOP keuangan</p>
      <h2 className="mt-3 font-serif text-3xl font-normal text-zinc-900">
        Alur uang <span className="italic text-zinc-400">Tandasapa.</span>
      </h2>
      <ol className="mt-8 space-y-6">
        {MONEY_FLOW.map((step, i) => (
          <li key={step.title} className="flex gap-5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-300 font-mono text-xs text-zinc-500">{i + 1}</span>
            <div>
              <p className="text-sm font-semibold text-zinc-900">{step.title}</p>
              <p className="mt-1 text-sm font-light leading-relaxed text-zinc-500">{step.body}</p>
              {step.link && (
                <Link to={step.link.to} className="mt-1.5 inline-block text-xs text-zinc-900 underline-offset-2 hover:underline">
                  {step.link.label} →
                </Link>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-10 rounded-2xl bg-ink p-5 text-white">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Aturan emas</p>
        <p className="mt-2 font-serif text-xl">Tidak ada uang keluar tanpa dicatat.</p>
        <p className="mt-1 text-sm font-light text-white/60">Setiap transfer & belanja masuk ke Pengeluaran atau Mutasi rekening — laporan hanya seakurat catatannya.</p>
      </div>
      <div className="mt-8">
        <p className="eyebrow mb-3">Pembagian sisa setelah semua biaya</p>
        <AllocationBar />
      </div>
    </Card>

    <Card className="p-5 md:p-6 xl:self-start">
      <p className="eyebrow">SOP event</p>
      <h3 className="mt-3 font-serif text-2xl font-normal text-zinc-900">
        Dari data tamu <span className="italic text-zinc-400">sampai laporan.</span>
      </h3>
      <ol className="mt-6 space-y-5 border-l border-zinc-200 pl-5">
        {EVENT_FLOW.map(([when, title, body]) => (
          <li key={when} className="relative">
            <span className="absolute -left-[25px] top-1 h-2 w-2 rounded-full bg-zinc-900" />
            <p className="font-mono text-[11px] font-semibold text-zinc-400">{when}</p>
            <p className="text-sm font-medium text-zinc-900">{title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{body}</p>
          </li>
        ))}
      </ol>
      <Link to="/jadwal/sop" className="mt-6 inline-block text-xs text-zinc-900 underline-offset-2 hover:underline">
        Buka checklist SOP →
      </Link>
    </Card>
  </div>
);
