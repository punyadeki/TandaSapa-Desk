import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X, Plus, Search, LogOut, ArrowUpDown, CloudCheck, CloudOff, RefreshCw, ChevronUp } from 'lucide-react';
import { AppFeature, AppUser } from '../types';
import { NAV_SECTIONS, findSection } from './navigation';
import { SubNav } from '../components/ui/SubNav';
import { PageHeader } from '../components/ui/PageHeader';

type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

interface AppShellProps {
  currentUser: AppUser;
  permissions: AppFeature[];
  cloudSyncStatus: SyncStatus;
  lastSyncedTime: string;
  onForceCloudSync: () => void;
  onNewProject: () => void;
  onOpenImportExport: () => void;
  onLogout: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  children: React.ReactNode;
}

const SYNC_LABEL: Record<SyncStatus, string> = {
  synced: 'Tersinkron',
  syncing: 'Menyinkronkan…',
  offline: 'Offline',
  error: 'Gagal sinkron'
};

export const AppShell: React.FC<AppShellProps> = ({
  currentUser,
  permissions,
  cloudSyncStatus,
  lastSyncedTime,
  onForceCloudSync,
  onNewProject,
  onOpenImportExport,
  onLogout,
  search,
  onSearchChange,
  children
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const can = (perm?: AppFeature) => !perm || permissions.includes(perm);
  const sections = NAV_SECTIONS.filter(s => can(s.permission));
  const section = findSection(location.pathname);
  const subItems = (section?.children || []).filter(c => can(c.permission));
  const activeChild = subItems.find(c => (c.end ? location.pathname === c.to : location.pathname.startsWith(c.to)));

  useEffect(() => {
    setDrawerOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  // "/" or Cmd/Ctrl+K focuses the global project search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSearch = (value: string) => {
    onSearchChange(value);
    if (value && !location.pathname.startsWith('/project')) navigate('/project');
  };

  const initials = (currentUser.name || currentUser.email || '?')
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col">
      <div data-tauri-drag-region className="titlebar-inset flex items-center justify-between px-6 pb-8 pt-7">
        <NavLink to="/" aria-label="Tandasapa — ringkasan" className="flex items-end gap-2">
          <img src="/tanda-sapa-mark.png" alt="Tandasapa" className="h-8 w-16 object-contain" />
          <span className="eyebrow mb-0.5 !text-[9px] !text-zinc-400">Tracker</span>
        </NavLink>
        <button className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-200/60 md:hidden" onClick={() => setDrawerOpen(false)} aria-label="Tutup menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <p className="eyebrow px-6 pb-3 !text-zinc-400">Menu</p>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {sections.map(s => {
          const active = section?.to === s.to;
          const Icon = s.icon;
          return (
            <NavLink
              key={s.to}
              to={s.children?.length ? (s.children.find(c => can(c.permission))?.to ?? s.to) : s.to}
              className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                active ? 'font-semibold text-white' : 'text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 -z-0 rounded-xl bg-zinc-900 shadow-lg shadow-zinc-900/15"
                  transition={{ type: 'spring', stiffness: 450, damping: 38 }}
                />
              )}
              <Icon className="relative z-10 h-4 w-4 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
              <span className="relative z-10">{s.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-zinc-200/80 p-4">
        <button
          onClick={onForceCloudSync}
          title="Paksa sinkron semua data ke Cloud Firestore"
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-xs text-zinc-500 hover:bg-zinc-200/50"
        >
          {cloudSyncStatus === 'syncing' ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-zinc-500" />
          ) : cloudSyncStatus === 'synced' ? (
            <CloudCheck className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <CloudOff className="h-3.5 w-3.5 text-rose-500" />
          )}
          <span className="font-medium text-zinc-700">{SYNC_LABEL[cloudSyncStatus]}</span>
          <span className="ml-auto font-mono text-[10px] text-zinc-400">{lastSyncedTime}</span>
        </button>

        <div className="relative">
          <AnimatePresence>
            {userMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.15 }}
                className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"
              >
                <button onClick={onOpenImportExport} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-100">
                  <ArrowUpDown className="h-3.5 w-3.5" /> Import / Export CSV
                </button>
                <button onClick={onLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-rose-600 hover:bg-rose-50">
                  <LogOut className="h-3.5 w-3.5" /> Keluar
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          <button
            onClick={() => setUserMenuOpen(o => !o)}
            className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-zinc-200/50"
            aria-expanded={userMenuOpen}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-bold text-white">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-zinc-900">{currentUser.name}</span>
              <span className="block truncate text-[11px] text-zinc-400">{currentUser.role}</span>
            </span>
            <ChevronUp className={`h-4 w-4 text-zinc-400 transition-transform ${userMenuOpen ? '' : 'rotate-180'}`} />
          </button>
        </div>
      </div>
    </div>
  );

  // Overview renders its own hero; the project table manages its own full-bleed layout
  const showHeader = location.pathname !== '/' && section;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-canvas text-zinc-800 print:block print:h-auto print:overflow-visible print:bg-white">
      <aside className="hidden w-[248px] shrink-0 border-r border-zinc-200/70 bg-canvas md:block print:!hidden">{sidebar}</aside>

      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-zinc-900/40 backdrop-blur-sm md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] bg-canvas shadow-2xl md:hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            >
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <header data-tauri-drag-region className="flex shrink-0 items-center gap-3 border-b border-zinc-200/70 bg-canvas/80 px-4 py-3 backdrop-blur-md md:px-8 print:hidden">
          <button className="rounded-full p-2 text-zinc-700 hover:bg-zinc-200/60 md:hidden" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
            <Menu className="h-5 w-5" />
          </button>
          <img src="/tanda-sapa-mark.png" alt="Tandasapa" className="h-7 w-14 object-contain md:hidden" />

          <label className="relative ml-auto flex min-w-0 max-w-md flex-1 items-center md:ml-0">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-zinc-400" />
            <input
              ref={searchRef}
              value={search}
              onChange={e => handleSearch(e.target.value)}
              placeholder="Cari klien, venue, WO…"
              className="w-full rounded-full border border-zinc-200 bg-white py-2 pl-10 pr-12 text-sm text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900"
            />
            <kbd className="pointer-events-none absolute right-3 hidden rounded border border-zinc-200 px-1.5 font-mono text-[10px] text-zinc-400 sm:block">⌘K</kbd>
          </label>

          {can('view_spreadsheet') && (
            <button onClick={onNewProject} className="btn-pill ml-auto shrink-0 !px-4 sm:!px-5">
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Project baru</span>
            </button>
          )}
        </header>

        <main className="relative flex-1 overflow-y-auto print:overflow-visible">
          <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-8 md:px-8 print:max-w-none print:p-0">
            {showHeader && (
              <div className="mb-8 space-y-6 print:hidden">
                <PageHeader
                  eyebrow={activeChild ? section!.label : 'Tandasapa'}
                  title={activeChild?.title ?? section!.label}
                  accent={activeChild ? activeChild.accent : section!.accent}
                  description={section!.description}
                />
                {subItems.length > 0 && <SubNav items={subItems} layoutId={`subnav-${section!.to}`} />}
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
