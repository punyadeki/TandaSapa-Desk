import {
  LayoutDashboard,
  FolderKanban,
  CalendarDays,
  ReceiptText,
  Wallet,
  Database,
  Settings2,
  type LucideIcon
} from 'lucide-react';
import { AppFeature } from '../types';

export interface SubNavItem {
  to: string;
  label: string;
  /** Page heading for this tab: `title` in serif, `accent` after it in italic grey */
  title?: string;
  accent?: string;
  permission?: AppFeature;
  /** Match only the exact path (used for a section's index tab) */
  end?: boolean;
}

export interface NavSection {
  to: string;
  label: string;
  /** Short line shown under the page title */
  description: string;
  /** Italic serif word(s) after the title when the section has no sub-tabs */
  accent?: string;
  icon: LucideIcon;
  permission?: AppFeature;
  children?: SubNavItem[];
}

/**
 * Single source of truth for the app's information architecture:
 * sidebar, sub-navigation tabs, page titles and route permissions all derive from here.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    to: '/',
    label: 'Ringkasan',
    description: 'Event terdekat, tagihan, dan hal yang perlu ditindaklanjuti hari ini.',
    icon: LayoutDashboard
  },
  {
    to: '/project',
    label: 'Project',
    description: 'Seluruh klien & event — dari prospek sampai lunas.',
    accent: '& klien.',
    icon: FolderKanban,
    permission: 'view_spreadsheet'
  },
  {
    to: '/jadwal',
    label: 'Jadwal',
    description: 'Timeline event, kalender tim, dan checklist SOP H-14 s/d H+3.',
    icon: CalendarDays,
    permission: 'view_timeline',
    children: [
      { to: '/jadwal', label: 'Timeline', title: 'Timeline', accent: 'event.', end: true, permission: 'view_timeline' },
      { to: '/jadwal/kalender', label: 'Kalender', title: 'Kalender', accent: 'tim.', permission: 'view_timeline' },
      { to: '/jadwal/sop', label: 'Checklist SOP', title: 'Checklist', accent: 'SOP H-14 → H+3.', permission: 'view_sop' }
    ]
  },
  {
    to: '/invoice',
    label: 'Invoice',
    description: 'Buat, pratinjau, dan simpan PDF invoice resmi untuk klien.',
    accent: 'klien.',
    icon: ReceiptText,
    permission: 'view_invoice'
  },
  {
    to: '/keuangan',
    label: 'Keuangan',
    description: 'Laporan bulanan, alokasi kas 50/30/20, bagi hasil founder, dan arus rekening.',
    icon: Wallet,
    permission: 'view_financial_reports',
    children: [
      { to: '/keuangan/laporan', label: 'Laporan', title: 'Laporan', accent: 'bulanan.', permission: 'view_financial_reports' },
      { to: '/keuangan/alokasi', label: 'Alokasi Kas', title: 'Alokasi', accent: 'kas 50/30/20.', permission: 'view_financial_reports' },
      { to: '/keuangan/founder', label: 'Founder', title: 'Bagi hasil', accent: 'founder.', permission: 'view_financial_reports' },
      { to: '/keuangan/pengeluaran', label: 'Pengeluaran', title: 'Pengeluaran', accent: 'operasional.', permission: 'view_log_ops' },
      { to: '/keuangan/honor-kru', label: 'Honor Kru', title: 'Honor', accent: 'kru.', permission: 'view_crew_payroll' },
      { to: '/keuangan/rekening', label: 'Rekening & Escrow', title: 'Rekening', accent: '& escrow.', permission: 'view_cashflow_escrow' },
      { to: '/keuangan/kelayakan', label: 'Kelayakan', title: 'Kelayakan', accent: 'bisnis.', permission: 'view_feasibility' }
    ]
  },
  {
    to: '/master',
    label: 'Master Data',
    description: 'Paket, add-on, tarif kru, biaya rutin, aset, dan stok bahan.',
    icon: Database,
    permission: 'view_master_data',
    children: [
      { to: '/master/paket', label: 'Paket', title: 'Paket', accent: '& HPP.' },
      { to: '/master/addon', label: 'Add-on', title: 'Add-on', accent: '& tarif.' },
      { to: '/master/kru', label: 'Kru & Tarif', title: 'Kru', accent: '& rate card.' },
      { to: '/master/biaya-rutin', label: 'Biaya Rutin', title: 'Biaya', accent: 'rutin.' },
      { to: '/master/peralatan', label: 'Peralatan', title: 'Peralatan', accent: '& aset.' },
      { to: '/master/stok', label: 'Stok Bahan', title: 'Stok', accent: 'bahan habis pakai.' }
    ]
  },
  {
    to: '/pengaturan',
    label: 'Pengaturan',
    description: 'Pengguna, hak akses, integrasi kalender, invoice, dan database.',
    icon: Settings2,
    permission: 'view_settings',
    children: [
      { to: '/pengaturan/pengguna', label: 'Pengguna', title: 'Pengguna', accent: 'tim.' },
      { to: '/pengaturan/role', label: 'Role & Akses', title: 'Role', accent: '& hak akses.' },
      { to: '/pengaturan/kalender', label: 'Google Calendar', title: 'Google', accent: 'Calendar.' },
      { to: '/pengaturan/invoice', label: 'Invoice', title: 'Template', accent: 'invoice.' },
      { to: '/pengaturan/database', label: 'Database', title: 'Cloud', accent: 'database.' },
      { to: '/pengaturan/aplikasi', label: 'Aplikasi', title: 'Aplikasi', accent: '& pembaruan.' },
      { to: '/pengaturan/audit', label: 'Audit Trail', title: 'Audit', accent: 'trail.', permission: 'view_audit_trail' },
      { to: '/pengaturan/panduan', label: 'SOP Keuangan', title: 'SOP', accent: 'keuangan.' }
    ]
  }
];

export function findSection(pathname: string): NavSection | undefined {
  if (pathname === '/') return NAV_SECTIONS[0];
  return NAV_SECTIONS.find(s => s.to !== '/' && (pathname === s.to || pathname.startsWith(s.to + '/')));
}

/** Old hash/path routes from the previous single-page navigation, kept so bookmarks still work */
export const LEGACY_ROUTES: Record<string, string> = {
  '/dashboard': '/',
  '/beranda': '/',
  '/tracker': '/project',
  '/spreadsheet': '/project',
  '/clients': '/project',
  '/timeline': '/jadwal',
  '/sop': '/jadwal/sop',
  '/billing': '/invoice',
  '/invoices': '/invoice',
  '/payroll': '/keuangan/honor-kru',
  '/crew-payroll': '/keuangan/honor-kru',
  '/log-ops': '/keuangan/pengeluaran',
  '/laporan-keuangan': '/keuangan/laporan',
  '/financial-reports': '/keuangan/laporan',
  '/cashflow': '/keuangan/rekening',
  '/cashflow-escrow': '/keuangan/rekening',
  '/escrow': '/keuangan/rekening',
  '/mutasi': '/keuangan/rekening',
  '/mutasi-rekening': '/keuangan/rekening',
  '/kelayakan': '/keuangan/kelayakan',
  '/feasibility': '/keuangan/kelayakan',
  '/master-data': '/master',
  '/settings': '/pengaturan'
};
