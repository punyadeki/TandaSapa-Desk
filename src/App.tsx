import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { 
  Project, 
  FilterState, 
  PayrollRecord, 
  MutationRecord,
  SOPStatus,
  LogPengeluaranOps,
  MasterPaket,
  MasterAddon,
  MasterCrewRate,
  MasterCrewDirectory,
  MasterPeralatan,
  MasterBahanDanSubs,
  ConsumableStockItem,
  AppUser,
  AuditLog,
  AuditAction,
  RoleConfig,
  AppFeature,
  InvoiceSettings,
  CostingParams,
  CalendarSettings
} from './types';
import { DEFAULT_COSTING_PARAMS } from './utils/paketCosting';
import { overheadPerEvent, setMaster } from './utils/hpp';
import type { KeuanganData } from './features/finance/rekap';
import { INITIAL_INVOICE_SETTINGS,
  INITIAL_PAYROLLS, 
  MASTER_PAKET_DATA,
  MASTER_ADDON_DATA,
  MASTER_CREW_RATES,
  MASTER_CREW_DIRECTORY,
  MASTER_PERALATAN_DATA,
  MASTER_BAHAN_DAN_SUBS_DATA,
  INITIAL_CONSUMABLE_STOCKS
} from './data/initialData';
import { AlertCircle, ShieldCheck, Lock } from 'lucide-react';
import { AppShell } from './layout/AppShell';
import { LEGACY_ROUTES } from './layout/navigation';
import { PageTransition } from './components/ui/PageTransition';
import { useFeedback } from './components/ui/Feedback';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectsPage } from './pages/ProjectsPage';
import type { MutationPrefill } from './pages/finance/AccountsPage';

// Heavy screens load on demand so the first paint only ships the shell + overview
const lazyNamed = <K extends string>(loader: () => Promise<Record<K, React.ComponentType<any>>>, name: K) =>
  React.lazy(() => loader().then(m => ({ default: m[name] })));
const ProjectTable = lazyNamed(() => import('./pages/project/ProjectTable'), 'ProjectTable');
const SopPage = lazyNamed(() => import('./pages/schedule/SopPage'), 'SopPage');
const FeasibilityPage = lazyNamed(() => import('./pages/finance/FeasibilityPage'), 'FeasibilityPage');
const ReportPage = lazyNamed(() => import('./pages/finance/ReportPage'), 'ReportPage');
const AllocationPage = lazyNamed(() => import('./pages/finance/AllocationPage'), 'AllocationPage');
const FounderPage = lazyNamed(() => import('./pages/finance/FounderPage'), 'FounderPage');
const UsersPage = lazyNamed(() => import('./pages/settings/UsersPage'), 'UsersPage');
const RolesPage = lazyNamed(() => import('./pages/settings/RolesPage'), 'RolesPage');
const CalendarSettingsPage = lazyNamed(() => import('./pages/settings/CalendarSettingsPage'), 'CalendarSettingsPage');
const AppPage = lazyNamed(() => import('./pages/settings/AppPage'), 'AppPage');
const DatabasePage = lazyNamed(() => import('./pages/settings/DatabasePage'), 'DatabasePage');
const AuditPage = lazyNamed(() => import('./pages/settings/AuditPage'), 'AuditPage');
const GuidePage = lazyNamed(() => import('./pages/settings/GuidePage'), 'GuidePage');
const AccountsPage = lazyNamed(() => import('./pages/finance/AccountsPage'), 'AccountsPage');
const InvoicePage = lazyNamed(() => import('./pages/invoice/InvoicePage'), 'InvoicePage');
const InvoiceSettingsPage = lazyNamed(() => import('./pages/settings/InvoiceSettingsPage'), 'InvoiceSettingsPage');
const CrewPayPage = lazyNamed(() => import('./pages/finance/CrewPayPage'), 'CrewPayPage');
const ExpensesPage = lazyNamed(() => import('./pages/finance/ExpensesPage'), 'ExpensesPage');
const AddonPage = lazyNamed(() => import('./pages/master/AddonPage'), 'AddonPage');
const CrewPage = lazyNamed(() => import('./pages/master/CrewPage'), 'CrewPage');
const FixedCostPage = lazyNamed(() => import('./pages/master/FixedCostPage'), 'FixedCostPage');
const EquipmentPage = lazyNamed(() => import('./pages/master/EquipmentPage'), 'EquipmentPage');
const StockPage = lazyNamed(() => import('./pages/master/StockPage'), 'StockPage');
const TimelinePage = lazyNamed(() => import('./pages/schedule/TimelinePage'), 'TimelinePage');
const CalendarPage = lazyNamed(() => import('./pages/schedule/CalendarPage'), 'CalendarPage');
const MasterPaketPage = lazyNamed(() => import('./pages/MasterPaketPage'), 'MasterPaketPage');
const ProjectEditor = lazyNamed(() => import('./pages/project/ProjectEditor'), 'ProjectEditor');
import { runBackup } from './desktop/backup';
import { OWNER_EMAIL } from './desktop/owner';
import { ImportExportModal } from './features/account/ImportExportModal';
import { LoginPage } from './pages/LoginPage';
import { PRICELIST_2026 } from './data/pricelist';
import { calculateProjectMetrics, healProjectData, syncProjectToPackageCurrent } from './utils/calculator';
import { getCalendarSettings, openCalendarForDeletion, saveCalendarSettings } from './utils/calendarSync';
import { 
  subscribeToProjects, 
  subscribeToExpenses,
  subscribeToUsers,
  saveProjectToCloud,
  deleteProjectFromCloud,
  batchSaveProjectsToCloud,
  saveExpenseToCloud,
  deleteExpenseFromCloud,
  batchSaveExpensesToCloud,
  saveUserToCloud,
  deleteUserFromCloud,
  batchSaveUsersToCloud,
  saveMasterSectionToCloud,
  subscribeToMasterSection,
  batchSaveAllMasterDataToCloud,
  refreshAccessList,
  touchUserLogin,
  logAuditToCloud,
  subscribeToAuditLogs,
  signOutAuth,
  subscribeToAuth
} from './services/firebase';
import { isCancelled, isProspect, isoToday } from './utils/status';
import { EXPENSE_READ_PERMISSIONS, LEDGER_READ_PERMISSIONS, permissionsForRole } from './utils/permissions';

const STORAGE_KEY_PROJECTS = 'tandasapa_tracker_projects_unified_v9';
const STORAGE_KEY_EXPENSES = 'tandasapa_tracker_expenses_v9';
const STORAGE_KEY_PAYROLLS = 'tandasapa_tracker_payrolls_v9';
const PAYROLLS_MIGRATED_KEY = 'tandasapa_payrolls_migrated_v1';
const STORAGE_KEY_MUTATIONS = 'tandasapa_mutations_v9';
const STORAGE_KEY_PERALATAN = 'tandasapa_tracker_peralatan_v9';
const STORAGE_KEY_PAKET = 'tandasapa_tracker_paket_v11';
const STORAGE_KEY_ADDON = 'tandasapa_tracker_addon_v9';
const STORAGE_KEY_CREW_RATES = 'tandasapa_tracker_crew_rates_v11';
const STORAGE_KEY_CREW_DIR = 'tandasapa_tracker_crew_dir_v10';
const STORAGE_KEY_BAHAN_SUBS = 'tandasapa_tracker_bahan_subs_v9';
const STORAGE_KEY_CONSUMABLE_STOCKS = 'tandasapa_tracker_consumables_v8';
const STORAGE_KEY_INVOICE_SETTINGS = 'tandasapa_tracker_invoice_settings_v1';
const STORAGE_KEY_USERS = 'tandasapa_tracker_users_v8';
const STORAGE_KEY_CURRENT_USER = 'tandasapa_tracker_current_user_v8';
const STORAGE_KEY_ROLES = 'tandasapa_tracker_roles_v8';
const STORAGE_KEY_COSTING = 'tandasapa_tracker_costing_v1';

const INITIAL_ROLES: RoleConfig[] = [
  {
    id: 'role-superadmin',
    name: 'Super Admin',
    permissions: [
      'view_dashboard', 'view_spreadsheet', 'view_invoice', 'view_crew_payroll', 'view_log_ops',
      'view_financial_reports', 'view_cashflow_escrow', 'view_feasibility',
      'view_sop', 'view_master_data', 'view_timeline', 'view_settings',
      'delete_row', 'view_audit_trail', 'manage_users'
    ]
  },
  {
    id: 'role-admin',
    name: 'Admin',
    permissions: [
      'view_dashboard', 'view_spreadsheet', 'view_invoice', 'view_crew_payroll', 'view_log_ops',
      'view_financial_reports', 'view_cashflow_escrow', 'view_feasibility',
      'view_sop', 'view_master_data', 'view_timeline', 'view_settings',
      'delete_row', 'view_audit_trail', 'manage_users'
    ]
  },
  {
    id: 'role-editor',
    name: 'Editor',
    permissions: [
      'view_dashboard', 'view_spreadsheet', 'view_sop', 'view_timeline'
    ]
  }
];

const INITIAL_USERS: AppUser[] = [
  { id: '1', email: OWNER_EMAIL, name: 'Owner (Deki & Yoghi)', role: 'Admin', status: 'Active' }
];

export default function App() {
  // Audit trail lives in Firestore (append-only); this holds the latest entries for the Audit page
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Roles state
  const [roles, setRoles] = useState<RoleConfig[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ROLES);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading roles', e);
    }
    return INITIAL_ROLES;
  });

  // Users state
  const [users, setUsers] = useState<AppUser[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USERS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading users', e);
    }
    return INITIAL_USERS;
  });

  const [currentUser, setCurrentUser] = useState<AppUser>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CURRENT_USER);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading current user', e);
    }
    return INITIAL_USERS[0];
  });

  /** True once the team list has arrived from Firestore (the local copy may be stale) */
  const [cloudUsersReady, setCloudUsersReady] = useState(false);

  // Every visit starts at the login page unless this browser still holds a session
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tandasapa_tracker_logged_in_v1') === 'true';
    } catch {
      return false;
    }
  });

  /** Email of the Google account signed in to Firebase Auth; undefined while the browser is still restoring the session */
  const [authEmail, setAuthEmail] = useState<string | null | undefined>(undefined);
  useEffect(() => subscribeToAuth(u => setAuthEmail(u?.email?.toLowerCase() ?? null)), []);

  // Firestore only answers signed-in team members, so a session without Google auth (old password login, expired sign-in) goes back to the login page
  useEffect(() => {
    if (isLoggedIn && authEmail === null) {
      setIsLoggedIn(false);
      localStorage.setItem('tandasapa_tracker_logged_in_v1', 'false');
    }
  }, [isLoggedIn, authEmail]);

  // 1. Unified Projects State (2026 & 2027 combined - Table 1)
  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PROJECTS);
      if (saved) {
        const parsed: Project[] = JSON.parse(saved);
        
        // Self-heal: ensure eventYear, dpYear, and calculated metrics (Net Profit, HPP, Overhead) are correctly synced
        return parsed.map(p => healProjectData(p));
      }
    } catch (e) {
      console.error('Error loading projects from localStorage', e);
    }
    // Firestore is the source of truth: start empty instead of flashing sample data until the snapshot arrives
    return [];
  });

  // 2. Log Pengeluaran Ops (Table 3)
  const [expenses, setExpenses] = useState<LogPengeluaranOps[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_EXPENSES);
      if (saved) {
        const parsed: LogPengeluaranOps[] = JSON.parse(saved);
        return parsed.map(e => {
          const desc = (e.deskripsi || '').toLowerCase();
          if (desc.includes('gaji admin') || desc.includes('gaji staff') || desc.includes('fee pic') || desc.includes('payroll kru') || desc.includes('honor kru')) {
            if (e.kategori === 'Konsumsi Crew' || e.kategori === 'Transport & Bensin' || !e.kategori) {
              return { ...e, kategori: 'Honor / Fee PIC' as const };
            }
          }
          return e;
        });
      }
    } catch (e) {
      console.error('Error loading expenses from localStorage', e);
    }
    return [];
  });

  // 3. Founder payroll (Deki & Yoghi) from the old Payroll page: read-only now, synced via master_data/payrolls; this is the cache
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PAYROLLS);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Error loading payrolls from localStorage', e);
    }
    return INITIAL_PAYROLLS;
  });

  // Petty Cash Initial Budget
  const [pettyCash, setPettyCash] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('tandasapa_petty_cash_v8');
      if (saved) return Number(saved);
    } catch(e) {}
    return 0;
  });

  useEffect(() => {
    localStorage.setItem('tandasapa_petty_cash_v8', pettyCash.toString());
  }, [pettyCash]);

  // Mutasi 3 Bank (Manual Records)
  const [manualMutations, setManualMutations] = useState<MutationRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MUTATIONS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading manualMutations', e);
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_MUTATIONS, JSON.stringify(manualMutations));
  }, [manualMutations]);


  // Master Data Tables (Tables 4, 5, 6, 7, 8)
  const [paketList, setPaketList] = useState<MasterPaket[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PAKET);
      if (saved) {
        const parsed: MasterPaket[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(p => {
            const def = MASTER_PAKET_DATA.find(dp => dp.id === p.id || dp.namaPaket.toLowerCase() === p.namaPaket?.toLowerCase());
            return {
              ...p,
              hppBahan: p.hppBahan !== undefined ? p.hppBahan : (def?.hppBahan ?? 0),
              hppGajiSpv: p.hppGajiSpv !== undefined ? p.hppGajiSpv : (def?.hppGajiSpv ?? 0),
              hppGajiCrew: p.hppGajiCrew !== undefined ? p.hppGajiCrew : (def?.hppGajiCrew ?? 0),
              hppOps: p.hppOps !== undefined ? p.hppOps : (def?.hppOps ?? 0),
              hppDepresiasi: p.hppDepresiasi !== undefined ? p.hppDepresiasi : (def?.hppDepresiasi ?? 0),
              hppWaGateway: p.hppWaGateway !== undefined ? p.hppWaGateway : (def?.hppWaGateway ?? 0),
            };
          });
        }
      }
    } catch (e) {
      console.error('Error loading paket from localStorage', e);
    }
    return MASTER_PAKET_DATA;
  });

  const [addonList, setAddonList] = useState<MasterAddon[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ADDON);
      if (saved) {
        const parsed: MasterAddon[] = JSON.parse(saved);
        // Ensure current pricelist (Standard quota addon = 150k, Premium quota addon = 200k, a11 present, no iPad)
        if (
          Array.isArray(parsed) &&
          parsed.some(a => a.id === 'a11') &&
          !parsed.some(a => a.item?.includes('iPad') || a.keterangan?.includes('iPad'))
        ) {
          return parsed;
        }
        return MASTER_ADDON_DATA;
      }
    } catch (e) {
      console.error('Error loading addon from localStorage', e);
    }
    return MASTER_ADDON_DATA;
  });

  const [crewRates, setCrewRates] = useState<MasterCrewRate[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CREW_RATES);
      if (saved) {
        const parsed: MasterCrewRate[] = JSON.parse(saved);
        if (parsed && parsed.length > 0 && !parsed.some(r => r.role?.includes('iPad')) && !parsed.some(r => r.feePerEvent === 250000 && r.role?.includes('Lead SPV'))) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading crew rates from localStorage', e);
    }
    return MASTER_CREW_RATES;
  });

  const [crewDirectory, setCrewDirectory] = useState<MasterCrewDirectory[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CREW_DIR);
      if (saved) {
        const parsed: MasterCrewDirectory[] = JSON.parse(saved);
        if (parsed && parsed.length > 0 && !parsed.some(c => c.role?.includes('iPad'))) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading crew directory from localStorage', e);
    }
    return MASTER_CREW_DIRECTORY;
  });

  const [peralatanList, setPeralatanList] = useState<MasterPeralatan[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PERALATAN);
      if (saved) {
        const parsed: MasterPeralatan[] = JSON.parse(saved);
        if (parsed.some(p => p.namaAlat?.toLowerCase().includes('ipad'))) {
          return MASTER_PERALATAN_DATA;
        }
        return parsed;
      }
    } catch (e) {
      console.error('Error loading peralatan from localStorage', e);
    }
    return MASTER_PERALATAN_DATA;
  });

  const [bahanSubsList, setBahanSubsList] = useState<MasterBahanDanSubs[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BAHAN_SUBS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading bahan subs from localStorage', e);
    }
    return MASTER_BAHAN_DAN_SUBS_DATA;
  });

  const [calendarSettings, setCalendarSettings] = useState<CalendarSettings>(() => getCalendarSettings());

  const [costingParams, setCostingParams] = useState<CostingParams>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_COSTING);
      if (saved) return { ...DEFAULT_COSTING_PARAMS, ...JSON.parse(saved) };
    } catch (e) {}
    return DEFAULT_COSTING_PARAMS;
  });

  const [consumableStocks, setConsumableStocks] = useState<ConsumableStockItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CONSUMABLE_STOCKS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading consumables from localStorage', e);
    }
    return INITIAL_CONSUMABLE_STOCKS;
  });

  // Dipasang saat render, supaya semua hitungan di bawah selalu memakai Master Data terbaru
  useMemo(
    () => setMaster({ paketList, addonList, crewRates, peralatanList, bahanSubsList, consumableStocks, costingParams }),
    [paketList, addonList, crewRates, peralatanList, bahanSubsList, consumableStocks, costingParams]
  );
  const keuangan = useMemo<KeuanganData>(
    () => ({ projects, expenses, mutations: manualMutations, payrolls, pettyCashFloat: pettyCash }),
    [projects, expenses, manualMutations, payrolls, pettyCash]
  );

  // Active View State
  const [invoiceSettings, setInvoiceSettings] = useState<InvoiceSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INVOICE_SETTINGS);
      if (saved) {
        const parsed: InvoiceSettings = JSON.parse(saved);
        // Settings saved before the rebrand still carry another studio's identity; start from Tandasapa defaults
        if (/istopila/i.test(JSON.stringify(parsed))) return INITIAL_INVOICE_SETTINGS;
        return parsed;
      }
    } catch (e) {}
    return INITIAL_INVOICE_SETTINGS;
  });

  const location = useLocation();
  const navigate = useNavigate();
  const { toast, confirm } = useFeedback();
  const [searchParams, setSearchParams] = useSearchParams();

  // Bookmarks from the old hash-based navigation (#/tracker, #/settings, …) land on the new routes
  useEffect(() => {
    const legacy = location.hash.replace(/^#/, '').toLowerCase();
    if (legacy.startsWith('/')) {
      navigate(LEGACY_ROUTES[legacy] || '/', { replace: true });
    } else if (LEGACY_ROUTES[location.pathname]) {
      navigate(LEGACY_ROUTES[location.pathname], { replace: true });
    }
  }, [location.hash, location.pathname]);

  // Filters State
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    serviceType: '',
    dealStatus: '',
    paymentStatus: '',
    feasibilityStatus: '',
    picLead: '',
    yearFilter: 'all',
    weddingOrganizer: '',
    clientSource: ''
  });

  // Sorting State
  const [sortField, setSortField] = useState<keyof Project>('eventDate');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Selected Project for Formula Bar & Detail Modal
  // The project modal is URL-driven (?p=<id> or ?p=baru) so it opens over any page and can be deep-linked
  const modalParam = searchParams.get('p');
  const modalProject = useMemo(
    () => (modalParam && modalParam !== 'baru' ? projects.find(p => p.id === modalParam) || null : null),
    [modalParam, projects]
  );
  const isProjectModalOpen = modalParam === 'baru' || !!modalProject;
  // The editor chunk loads on first open and then stays mounted so its close animation can play
  const [editorMounted, setEditorMounted] = useState(false);
  useEffect(() => {
    if (isProjectModalOpen) setEditorMounted(true);
  }, [isProjectModalOpen]);
  const knownOrganizers = useMemo(
    () => Array.from(new Set(projects.map(p => (p.weddingOrganizer || '').trim()).filter(Boolean))),
    [projects]
  );
  const openProject = (project: Project | null) => {
    const next = new URLSearchParams(searchParams);
    next.set('p', project ? project.id : 'baru');
    next.delete('tanggal');
    setSearchParams(next);
  };
  /** New project prefilled with an event date, e.g. from an empty day in the calendar */
  const openNewProjectOn = (eventDate: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('p', 'baru');
    next.set('tanggal', eventDate);
    setSearchParams(next);
  };
  const closeProject = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('p');
    next.delete('tanggal');
    setSearchParams(next);
  };
  const [isImportExportModalOpen, setIsImportExportModalOpen] = useState(false);

  // Sync timestamp & Cloud Firestore status
  const [lastSyncedTime, setLastSyncedTime] = useState('Baru saja');
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'error'>('synced');
  /** Firestore refused to read: what's on screen is this browser's cache and nothing gets saved */
  const [cloudReadDenied, setCloudReadDenied] = useState(false);

  // Cloud writes run after the screen has already changed, so a rejected one must not pass as saved:
  // flag the sync badge and show one error toast per burst of failures
  const lastCloudErrorAt = useRef(0);
  const cloudFailed = (what: string) => (err: any) => {
    console.warn(`Cloud write failed (${what}):`, err);
    setCloudSyncStatus('error');
    const now = Date.now();
    if (now - lastCloudErrorAt.current < 4000) return;
    lastCloudErrorAt.current = now;
    toast(
      err?.code === 'permission-denied'
        ? `Gagal ${what}: database menolak akses. Perubahan belum tersimpan di cloud.`
        : `Gagal ${what} ke cloud${err?.message ? ` (${err.message})` : ''}. Perubahan belum tersimpan.`,
      'error'
    );
  };
  const onListenerError = (what: string) => (err: any) => {
    console.warn(`${what} Firestore listener warning/offline:`, err);
    setCloudSyncStatus('offline');
    if (err?.code === 'permission-denied') setCloudReadDenied(true);
  };

  // Cloud Firestore Real-time Synchronization (Multi-Device & Durability)
  useEffect(() => {
    // Firestore rules refuse every read until a team member has signed in with Google
    if (!isLoggedIn || !authEmail) return;
    setCloudSyncStatus('syncing');

    // 1. Subscribe to Projects collection in Firestore
    const unsubscribeProjects = subscribeToProjects(
      (cloudProjects) => {
        setCloudReadDenied(false);
        if (cloudProjects && cloudProjects.length > 0) {
          const healed = cloudProjects.map(healProjectData);
          setProjects(healed);
          setCloudSyncStatus('synced');
          const now = new Date();
          setLastSyncedTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        } else {
          // Firestore is the source of truth: an empty collection clears local projects
          // instead of re-seeding cached/sample data (prevents deleted events coming back)
          setProjects([]);
          setCloudSyncStatus('synced');
        }
      },
      onListenerError('Projects')
    );

    // 2. Expenses, account transfers & petty cash are finance-only: see the permission-gated listeners below

    let initialUsersSeeded = false;

    // 3. Subscribe to Users collection in Firestore
    const unsubscribeUsers = subscribeToUsers(
      (cloudUsers) => {
        if (cloudUsers && cloudUsers.length > 0) {
          setUsers(cloudUsers);
          setCloudUsersReady(true);
        } else if (!initialUsersSeeded && users.length > 0) {
          initialUsersSeeded = true;
          batchSaveUsersToCloud(users).catch(cloudFailed('menyiapkan data awal di cloud'));
        }
      },
      onListenerError('Users')
    );

    // 4. Subscribe to Master Data sections in Firestore with auto-seeding if empty
    let masterPaketSeeded = false;
    const unsubPaket = subscribeToMasterSection<MasterPaket>('paket', (cloudPaket) => {
      if (cloudPaket && cloudPaket.length > 0) {
        const healed = cloudPaket.map(p => {
          const def = MASTER_PAKET_DATA.find(dp => dp.id === p.id || dp.namaPaket?.toLowerCase().trim() === p.namaPaket?.toLowerCase().trim());
          const totalHpp = (Number(p.hppBahan) || 0) + (Number(p.hppGajiSpv) || 0) + (Number(p.hppGajiCrew) || 0) + (Number(p.hppOps) || 0) + (Number(p.hppDepresiasi) || 0) + (Number(p.hppWaGateway) || 0) + (Number(p.hppBackend) || 0);
          if (totalHpp === 0 && def) {
            return {
              ...p,
              hppBahan: def.hppBahan,
              hppGajiSpv: def.hppGajiSpv,
              hppGajiCrew: def.hppGajiCrew,
              hppOps: def.hppOps,
              hppDepresiasi: def.hppDepresiasi,
              hppWaGateway: def.hppWaGateway,
            };
          }
          return p;
        });
        setPaketList(healed);
      } else if (!masterPaketSeeded && paketList.length > 0) {
        masterPaketSeeded = true;
        saveMasterSectionToCloud('paket', paketList).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });

    let masterAddonSeeded = false;
    const unsubAddon = subscribeToMasterSection<MasterAddon>('addon', (cloudAddon) => {
      if (cloudAddon && cloudAddon.length > 0) {
        setAddonList(cloudAddon);
      } else if (!masterAddonSeeded && addonList.length > 0) {
        masterAddonSeeded = true;
        saveMasterSectionToCloud('addon', addonList).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });

    let masterCrewRatesSeeded = false;
    const unsubCrewRates = subscribeToMasterSection<MasterCrewRate>('crew_rates', (cloudCrewRates) => {
      if (cloudCrewRates && cloudCrewRates.length > 0) {
        setCrewRates(cloudCrewRates);
      } else if (!masterCrewRatesSeeded && crewRates.length > 0) {
        masterCrewRatesSeeded = true;
        saveMasterSectionToCloud('crew_rates', crewRates).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });

    let masterCrewDirSeeded = false;
    const unsubCrewDir = subscribeToMasterSection<MasterCrewDirectory>('crew_dir', (cloudCrewDir) => {
      if (cloudCrewDir && cloudCrewDir.length > 0) {
        setCrewDirectory(cloudCrewDir);
      } else if (!masterCrewDirSeeded && crewDirectory.length > 0) {
        masterCrewDirSeeded = true;
        saveMasterSectionToCloud('crew_dir', crewDirectory).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });

    let masterPeralatanSeeded = false;
    const unsubPeralatan = subscribeToMasterSection<MasterPeralatan>('peralatan', (cloudPeralatan) => {
      if (cloudPeralatan && cloudPeralatan.length > 0) {
        setPeralatanList(cloudPeralatan);
      } else if (!masterPeralatanSeeded && peralatanList.length > 0) {
        masterPeralatanSeeded = true;
        saveMasterSectionToCloud('peralatan', peralatanList).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });

    let masterBahanSubsSeeded = false;
    const unsubBahanSubs = subscribeToMasterSection<MasterBahanDanSubs>('bahan_subs', (cloudBahanSubs) => {
      if (cloudBahanSubs && cloudBahanSubs.length > 0) {
        setBahanSubsList(cloudBahanSubs);
      } else if (!masterBahanSubsSeeded && bahanSubsList.length > 0) {
        masterBahanSubsSeeded = true;
        saveMasterSectionToCloud('bahan_subs', bahanSubsList).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });

    const unsubRoles = subscribeToMasterSection<RoleConfig>('roles', (cloud) => {
      if (cloud.length > 0) setRoles(cloud);
      else saveMasterSectionToCloud('roles', roles).catch(cloudFailed('menyiapkan data awal di cloud'));
    });
    const unsubCalendar = subscribeToMasterSection<CalendarSettings>('calendar', (cloud) => {
      if (cloud[0]) {
        saveCalendarSettings({ ...getCalendarSettings(), ...cloud[0] });
        setCalendarSettings(getCalendarSettings());
      }
    });

    const unsubConsumables = subscribeToMasterSection<ConsumableStockItem>('consumables', (cloud) => {
      if (cloud.length > 0) {
        setConsumableStocks(cloud);
      } else if (consumableStocks.length > 0 && !localStorage.getItem('tandasapa_consumables_migrated_v1')) {
        localStorage.setItem('tandasapa_consumables_migrated_v1', '1');
        saveMasterSectionToCloud('consumables', consumableStocks).catch(cloudFailed('menyiapkan data awal di cloud'));
      }
    });
    const unsubInvoice = subscribeToMasterSection<InvoiceSettings>('invoice', (cloud) => {
      if (cloud[0]) setInvoiceSettings(prev => ({ ...prev, ...cloud[0] }));
      // Never saved before: these used to be defaults in the code, so upload what this computer still remembers
      else if (invoiceSettings.companyPhone) saveMasterSectionToCloud('invoice', [invoiceSettings]).catch(cloudFailed('menyimpan template invoice'));
    });

    const unsubCosting = subscribeToMasterSection<CostingParams>('costing', (cloud) => {
      if (cloud[0]) setCostingParams({ ...DEFAULT_COSTING_PARAMS, ...cloud[0] });
      else if (costingParams.mealCostPerPortion > 0) saveMasterSectionToCloud('costing', [costingParams]).catch(cloudFailed('menyimpan parameter biaya'));
    });

    return () => {
      unsubRoles();
      unsubCalendar();
      unsubConsumables();
      unsubInvoice();
      unsubCosting();
      unsubscribeProjects();
      unsubscribeUsers();
      unsubPaket();
      unsubAddon();
      unsubCrewRates();
      unsubCrewDir();
      unsubPeralatan();
      unsubBahanSubs();
    };
  }, [isLoggedIn, authEmail]);

  // Handlers for Master Data updates with real-time Cloud Firestore sync
  const handleUpdatePaket = (updated: MasterPaket[]) => {
    setPaketList(updated);
    saveMasterSectionToCloud('paket', updated).catch(cloudFailed('menyimpan master paket'));
  };

  const handleUpdateAddon = (updated: MasterAddon[]) => {
    setAddonList(updated);
    saveMasterSectionToCloud('addon', updated).catch(cloudFailed('menyimpan master add-on'));
  };

  const handleUpdateCrewRates = (updated: MasterCrewRate[]) => {
    setCrewRates(updated);
    saveMasterSectionToCloud('crew_rates', updated).catch(cloudFailed('menyimpan rate kru'));
  };

  const handleUpdateCrewDirectory = (updated: MasterCrewDirectory[]) => {
    setCrewDirectory(updated);
    saveMasterSectionToCloud('crew_dir', updated).catch(cloudFailed('menyimpan daftar kru'));
  };

  const handleUpdatePeralatan = (updated: MasterPeralatan[]) => {
    setPeralatanList(updated);
    saveMasterSectionToCloud('peralatan', updated).catch(cloudFailed('menyimpan data peralatan'));
  };

  const handleUpdateBahanSubs = (updated: MasterBahanDanSubs[]) => {
    setBahanSubsList(updated);
    saveMasterSectionToCloud('bahan_subs', updated).catch(cloudFailed('menyimpan biaya rutin'));
  };

  const handleUpdateConsumables = (list: ConsumableStockItem[]) => {
    setConsumableStocks(list);
    saveMasterSectionToCloud('consumables', list).catch(cloudFailed('menyimpan stok bahan'));
  };

  const handleAddMutation = (m: MutationRecord) => {
    const next = [...manualMutations, m];
    setManualMutations(next);
    saveMasterSectionToCloud('mutations', next).catch(cloudFailed('menyimpan mutasi rekening'));
  };

  const handleDeleteMutation = (id: string) => {
    const next = manualMutations.filter(m => m.id !== id);
    setManualMutations(next);
    saveMasterSectionToCloud('mutations', next).catch(cloudFailed('menyimpan mutasi rekening'));
  };

  // Typing a new float shouldn't write to Firestore on every keystroke
  const pettyCashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const handleSetPettyCash = (amount: number) => {
    setPettyCash(amount);
    clearTimeout(pettyCashTimer.current);
    pettyCashTimer.current = setTimeout(() => {
      saveMasterSectionToCloud('ledger', [{ pettyCashFloat: amount }]).catch(cloudFailed('menyimpan petty cash'));
    }, 700);
  };

  const handleUpdateInvoiceSettings = (updated: InvoiceSettings) => {
    setInvoiceSettings(updated);
    saveMasterSectionToCloud('invoice', [updated]).catch(cloudFailed('menyimpan template invoice'));
  };

  const handleUpdateCostingParams = (updated: CostingParams) => {
    setCostingParams(updated);
    saveMasterSectionToCloud('costing', [updated]).catch(cloudFailed('menyimpan parameter biaya'));
  };

  const handleRecalibrateAllProjects = async () => {
    try {
      setCloudSyncStatus('syncing');
      const updatedProjects = projects.map(p =>
        // Event yang sudah lewat tidak diubah; harga yang sudah disepakati klien tetap, hanya tarif biayanya yang diperbarui
p.eventDate && p.eventDate < isoToday() ? p : syncProjectToPackageCurrent(p, Number(p.dpAmount || 0) > 0 || !isProspect(p))
      );
      setProjects(updatedProjects);
      localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(updatedProjects));
      await batchSaveProjectsToCloud(updatedProjects);
      setCloudSyncStatus('synced');
      const now = new Date();
      setLastSyncedTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      toast('Tarif event yang belum berlangsung disamakan dengan Master Data');
    } catch (err: any) {
      console.error('Recalibrate error:', err);
      setCloudSyncStatus('error');
      toast('Gagal mengalibrasi project: ' + (err?.message || 'terjadi kesalahan'), 'error');
    }
  };

  // Force Backup & Sync to Cloud
  const handleForceCloudBackup = async () => {
    setCloudSyncStatus('syncing');
    try {
      await batchSaveProjectsToCloud(projects);
      await batchSaveExpensesToCloud(expenses);
      await batchSaveAllMasterDataToCloud({
        paket: paketList,
        addon: addonList,
        crew_rates: crewRates,
        crew_dir: crewDirectory,
        peralatan: peralatanList,
        bahan_subs: bahanSubsList
      });
      setCloudSyncStatus('synced');
      const now = new Date();
      setLastSyncedTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      toast('Semua data tersinkron ke Cloud Firestore');
    } catch (err: any) {
      console.error('Force cloud backup error:', err);
      setCloudSyncStatus('error');
      toast('Gagal sinkron ke Cloud: ' + (err?.message || 'koneksi terputus'), 'error');
    }
  };

  // Persist state slices to localStorage (Offline-first high-speed cache)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
      localStorage.setItem(STORAGE_KEY_EXPENSES, JSON.stringify(expenses));
      localStorage.setItem(STORAGE_KEY_PAYROLLS, JSON.stringify(payrolls));
      localStorage.setItem(STORAGE_KEY_PERALATAN, JSON.stringify(peralatanList));
      localStorage.setItem(STORAGE_KEY_PAKET, JSON.stringify(paketList));
      localStorage.setItem(STORAGE_KEY_ADDON, JSON.stringify(addonList));
      localStorage.setItem(STORAGE_KEY_CREW_RATES, JSON.stringify(crewRates));
      localStorage.setItem(STORAGE_KEY_CREW_DIR, JSON.stringify(crewDirectory));
      localStorage.setItem(STORAGE_KEY_BAHAN_SUBS, JSON.stringify(bahanSubsList));
      localStorage.setItem(STORAGE_KEY_CONSUMABLE_STOCKS, JSON.stringify(consumableStocks));
      localStorage.setItem(STORAGE_KEY_INVOICE_SETTINGS, JSON.stringify(invoiceSettings));
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
      localStorage.setItem(STORAGE_KEY_ROLES, JSON.stringify(roles));
      localStorage.setItem(STORAGE_KEY_COSTING, JSON.stringify(costingParams));
      
      const now = new Date();
      setLastSyncedTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (e) {
      console.error('Error saving state to localStorage', e);
    }
  }, [projects, expenses, payrolls, peralatanList, paketList, addonList, crewRates, crewDirectory, bahanSubsList, consumableStocks, invoiceSettings, users, roles, costingParams]);

  // Totals depend on the master data, which can arrive after the projects
  useEffect(() => {
    setProjects(prev => prev.map(healProjectData));
  }, [paketList, addonList, crewRates, peralatanList, bahanSubsList, consumableStocks, costingParams]);

  // Audit Logger: appends to the shared trail in Firestore (the rules stamp the real account & server time).
  // `actor` overrides the current user for entries written before state catches up (login).
  const handleLogAudit = (action: AuditAction, entityType: AuditLog['entityType'], entityId: string, details: string, actor: AppUser = currentUser) =>
    logAuditToCloud({
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action,
      entityType,
      entityId,
      details
    }).catch(err => console.warn('Audit log write failed:', err));

  // Current User Permissions
  const currentUserPermissions = useMemo(() => permissionsForRole(currentUser.role, roles), [roles, currentUser]);

  // Firestore only serves finance data to roles that hold one of these permissions (see firestore.rules),
  // so the listeners start per permission instead of failing for everyone else. Nothing is decided while the
  // Google session is still being restored, so a reload never wipes the cache early.
  const sessionReady = isLoggedIn && !!authEmail;
  const canReadExpenses = EXPENSE_READ_PERMISSIONS.some(p => currentUserPermissions.includes(p));
  const canReadLedger = LEDGER_READ_PERMISSIONS.some(p => currentUserPermissions.includes(p));
  const canReadAudit = currentUserPermissions.includes('view_audit_trail');
  const canManageUsers = currentUserPermissions.includes('manage_users');

  useEffect(() => {
    if (!sessionReady) return;
    // Without access, drop whatever this browser cached from before (the persist effects clear the cache too)
    if (!canReadExpenses) {
      setExpenses([]);
      return;
    }
    // Source of truth, never re-seeded from cache
    return subscribeToExpenses(cloud => setExpenses(cloud || []), onListenerError('Expenses'));
  }, [sessionReady, canReadExpenses]);

  useEffect(() => {
    if (!sessionReady) return;
    if (!canReadLedger) {
      setManualMutations([]);
      setPettyCash(0);
      setPayrolls([]);
      return;
    }
    // Account transfers & the petty-cash float used to live only in this browser; they now sync via Firestore.
    // A one-time migration uploads what this browser had if the cloud is still empty.
    const unsubMutations = subscribeToMasterSection<MutationRecord>('mutations', (cloud) => {
      if (cloud.length > 0) {
        setManualMutations(cloud);
      } else if (manualMutations.length > 0 && !localStorage.getItem('tandasapa_mutations_migrated_v1')) {
        localStorage.setItem('tandasapa_mutations_migrated_v1', '1');
        saveMasterSectionToCloud('mutations', manualMutations).catch(cloudFailed('menyiapkan data awal di cloud'));
      } else {
        setManualMutations([]);
      }
    }, onListenerError('Mutations'));
    const unsubLedger = subscribeToMasterSection<{ pettyCashFloat: number }>('ledger', (cloud) => {
      if (cloud[0]) setPettyCash(Number(cloud[0].pettyCashFloat) || 0);
      else if (pettyCash > 0) saveMasterSectionToCloud('ledger', [{ pettyCashFloat: pettyCash }]).catch(() => undefined);
    }, onListenerError('Ledger'));
    // Founder payroll from the old Payroll page only ever lived in the browser that recorded it. That browser
    // uploads it once (if the rules let this role write it); until then it keeps its own copy instead of clearing it.
    let payrollUploadTried = false;
    const unsubPayrolls = subscribeToMasterSection<PayrollRecord>('payrolls', (cloud) => {
      if (cloud.length > 0) {
        setPayrolls(cloud);
      } else if (payrolls.length > 0 && !localStorage.getItem(PAYROLLS_MIGRATED_KEY)) {
        if (!payrollUploadTried && currentUserPermissions.includes('view_cashflow_escrow')) {
          payrollUploadTried = true;
          saveMasterSectionToCloud('payrolls', payrolls)
            .then(() => localStorage.setItem(PAYROLLS_MIGRATED_KEY, '1'))
            .catch(cloudFailed('memindahkan data gaji founder ke cloud'));
        }
      } else {
        setPayrolls([]);
      }
    }, onListenerError('Payrolls'));
    return () => {
      unsubMutations();
      unsubLedger();
      unsubPayrolls();
    };
  }, [sessionReady, canReadLedger]);

  useEffect(() => {
    if (!sessionReady) return;
    if (!canReadAudit) {
      setAuditLogs([]);
      return;
    }
    return subscribeToAuditLogs(setAuditLogs, err => console.warn('Audit trail unavailable:', err));
  }, [sessionReady, canReadAudit]);

  // access/members is what the rules enforce: whoever can manage users brings it up to date on opening the app
  // (first run after the rules change, or after a role edit that didn't reach it)
  useEffect(() => {
    if (!sessionReady || !canManageUsers || !cloudUsersReady) return;
    refreshAccessList().catch(cloudFailed('memperbarui daftar akses'));
  }, [sessionReady, canManageUsers, cloudUsersReady]);

  // Handle Sort Toggle
  const handleSort = (field: keyof Project) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Filtered and Sorted Projects (handles multi-year tab filtering)
  const filteredAndSortedProjects = useMemo(() => {
    let list = projects.filter((project) => {
      // Year filter (Strictly by eventYear for each sheet tab)
      if (filters.yearFilter && filters.yearFilter !== 'all') {
        const targetYear = parseInt(filters.yearFilter, 10);
        if (project.eventYear !== targetYear) {
          return false;
        }
      }

      // Search query filter
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const matchClient = (project.client || '').toLowerCase().includes(query);
        const matchVenue = (project.venue || '').toLowerCase().includes(query);
        const matchService = (project.serviceType || '').toLowerCase().includes(query);
        const matchPackage = (project.packageName || '').toLowerCase().includes(query);
        const matchLead = (project.picTandaSapa || '').toLowerCase().includes(query);
        const matchNotes = (project.quickNotes || project.briefingNotes || project.notes || '').toLowerCase().includes(query);
        const matchWO = (project.weddingOrganizer || '').toLowerCase().includes(query);
        const matchSource = (project.clientSource || '').toLowerCase().includes(query);
        if (!matchClient && !matchVenue && !matchService && !matchPackage && !matchLead && !matchNotes && !matchWO && !matchSource) {
          return false;
        }
      }

      // Wedding Organizer filter
      if (filters.weddingOrganizer && project.weddingOrganizer !== filters.weddingOrganizer) {
        return false;
      }

      // Client Source filter
      if (filters.clientSource && project.clientSource !== filters.clientSource) {
        return false;
      }

      // Service Type filter
      if (filters.serviceType && project.serviceType !== filters.serviceType) {
        return false;
      }

      // Deal Status filter
      if (filters.dealStatus && project.dealStatus !== filters.dealStatus) {
        return false;
      }

      // Payment status filter
      if (filters.paymentStatus && project.paymentStatus !== filters.paymentStatus) {
        return false;
      }

      // Feasibility status filter
      if (filters.feasibilityStatus && project.feasibilityStatus !== filters.feasibilityStatus) {
        return false;
      }

      // PIC Lead filter
      if (filters.picLead && project.picTandaSapa !== filters.picLead && project.lead !== filters.picLead) {
        return false;
      }

      return true;
    });

    // Sorting
    list.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = (bVal as string).toLowerCase();
      }

      if (aVal === undefined || aVal === null) return 1;
      if (bVal === undefined || bVal === null) return -1;

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [projects, filters, sortField, sortDirection]);

  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;

  // Project CRUD Handlers
  const handleUpdateProject = (id: string, updates: Partial<Project> = {}) => {
    const safeUpdates = updates || {};
    // Computed from the ref, not inside the state updater: React may run the updater after the save below
    let fullUpdatedProject: Project | null = null;
    projectsRef.current = projectsRef.current.map(p => {
        if (p.id === id) {
          let extra: Partial<Project> = {};
          if (safeUpdates.eventDate && typeof safeUpdates.eventDate === 'string' && safeUpdates.eventDate.includes('-')) {
            const yr = parseInt(safeUpdates.eventDate.split('-')[0], 10);
            if (!isNaN(yr) && yr >= 2000 && yr <= 2100) {
              extra.eventYear = yr;
            }
          }
          if (safeUpdates.dpDate && typeof safeUpdates.dpDate === 'string' && safeUpdates.dpDate.includes('-')) {
            const yr = parseInt(safeUpdates.dpDate.split('-')[0], 10);
            if (!isNaN(yr) && yr >= 2000 && yr <= 2100) {
              extra.dpYear = yr;
            }
          }
          const merged = { ...p, ...safeUpdates, ...extra, updatedAt: new Date().toISOString() };
          // Tanggal batal menentukan bulan pengakuan DP yang hangus
          merged.cancelledDate = isCancelled(merged) ? merged.cancelledDate || isoToday() : undefined;
          const calculated = calculateProjectMetrics(merged);
          const full = { ...merged, ...calculated } as Project;
          fullUpdatedProject = full;
          return full;
        }
        return p;
      });
    setProjects(projectsRef.current);
    handleLogAudit('UPDATE', 'PROJECT', id, `Updated project fields: ${Object.keys(safeUpdates).join(', ')}`);
    if (fullUpdatedProject) {
      saveProjectToCloud(fullUpdatedProject).catch(cloudFailed('menyimpan project'));
    }
  };

  const handleDeleteProject = (id: string) => {
    const projectToDelete = projects.find(p => p.id === id);
    if (!projectToDelete) return;

    const hasCalendarSync = Number(projectToDelete.dpAmount || 0) > 0 || (projectToDelete.dealStatus || '').includes('Deal') || projectToDelete.paymentStatus === 'DP Paid';

    setProjects(prev => prev.filter(p => p.id !== id));
    handleLogAudit('DELETE', 'PROJECT', id, `Deleted project: ${projectToDelete.client}`);
    deleteProjectFromCloud(id).catch(cloudFailed('menghapus project'));

    if (hasCalendarSync && projectToDelete.eventDate && !calendarSettings.autoSync) {
      confirm({
        title: 'Hapus juga di Google Calendar?',
        message: `"${projectToDelete.client}" sudah terhapus dari tracker. Buka kalender tim untuk menghapus event-nya?`,
        confirmLabel: 'Buka kalender',
        cancelLabel: 'Nanti saja'
      }).then(ok => ok && openCalendarForDeletion(projectToDelete));
    }
    toast(`${projectToDelete.client} dihapus`);
  };

  const handleDuplicateProject = (project: Project) => {
    const newProject: Project = {
      ...project,
      id: `proj-${Date.now()}`,
      no: projects.length + 1,
      client: `${project.client} (Copy)`,
      invoices: undefined,
      updatedAt: new Date().toISOString()
    };
    const calculated = calculateProjectMetrics(newProject);
    const full = { ...newProject, ...calculated } as Project;
    setProjects(prev => [full, ...prev]);
    handleLogAudit('CREATE', 'PROJECT', full.id, `Duplicated from project: ${project.id}`);
    saveProjectToCloud(full).catch(cloudFailed('menyimpan project'));
  };

  // Add new row directly
  const handleAddNewRow = () => {
    let currentYear = 2026;
    if (filters.yearFilter && filters.yearFilter !== 'all') {
      const parsed = parseInt(filters.yearFilter, 10);
      if (!isNaN(parsed)) currentYear = parsed;
    }
    const defaultDate = `${currentYear}-09-15`;

    const raw: Partial<Project> = {
      id: `proj-${Date.now()}`,
      no: projects.length + 1,
      client: 'Klien Baru Tanda Sapa',
      clientContact: '0812-xxxx-xxxx',
      dealDate: isoToday(),
      eventDate: defaultDate,
      eventYear: currentYear,
      startTime: '13:00',
      venue: 'Surabaya',
      weddingOrganizer: '',
      clientSource: 'Rekomendasi WO',
      serviceType: 'Paket Digital Guestbook',
      packageName: 'Standard',
      guestCount: 350,
      baseQuota: 200,
      basePrice: paketList.find(p => p.namaPaket === 'Standard')?.harga || PRICELIST_2026.packages.Standard.price,
      addonQuotaBlocks: 0,
      addonQuotaPrice: 0,
      extraDeviceQty: 0,
      extraDevicePrice: 0,
      discountType: 'Rp',
      discountValue: 0,
      dpAmount: 0,
      dpDate: defaultDate,
      dpYear: currentYear,
      pelunasan1Amount: 0,
      pelunasan1Date: defaultDate,
      pelunasan1Year: currentYear,
      dealStatus: 'Follow Up',
      paymentStatus: 'Belum Lunas',
      sopHMin14DataClient: 'Pending',
      sopHMin10BriefingDemo: 'Pending',
      sopHMin7ConfirmDeviceCrew: 'Pending',
      sopHMin1BriefingAkhirCrew: 'Pending',
      sopHariHEksekusi: 'Pending',
      sopHPlus1LaporanTerkirim: 'Pending',
      picTandaSapa: 'Deki',
      picScans: ['-'],
      overheadAllocation: overheadPerEvent(),
      totalProductionCost: 1500000,
      updatedAt: new Date().toISOString()
    };

    const calculated = calculateProjectMetrics(raw);
    const newProject = { ...raw, ...calculated } as Project;

    setProjects(prev => [newProject, ...prev]);
    saveProjectToCloud(newProject).catch(cloudFailed('menyimpan project'));
  };

  // Save Modal Project
  const handleSaveModalProject = (projectData: Partial<Project>) => {
    if (modalProject) {
      handleUpdateProject(modalProject.id, projectData);
    } else {
      let yr = projectData.eventYear;
      if (projectData.eventDate && typeof projectData.eventDate === 'string' && projectData.eventDate.includes('-')) {
        const parsedYear = parseInt(projectData.eventDate.split('-')[0], 10);
        if (!isNaN(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100) {
          yr = parsedYear;
        }
      }
      if (!yr) {
        yr = filters.yearFilter && filters.yearFilter !== 'all' ? parseInt(filters.yearFilter, 10) : 2026;
      }

      let dpYr = projectData.dpYear;
      if (projectData.dpDate && typeof projectData.dpDate === 'string' && projectData.dpDate.includes('-')) {
        const parsedDpYr = parseInt(projectData.dpDate.split('-')[0], 10);
        if (!isNaN(parsedDpYr) && parsedDpYr >= 2000 && parsedDpYr <= 2100) {
          dpYr = parsedDpYr;
        }
      }
      if (!dpYr) dpYr = yr;

      const raw: Partial<Project> = {
        ...projectData,
        id: `proj-${Date.now()}`,
        no: projects.length + 1,
        eventYear: yr,
        dpYear: dpYr,
        updatedAt: new Date().toISOString()
      };
      const calculated = calculateProjectMetrics(raw);
      const newProject = { ...raw, ...calculated } as Project;
      setProjects(prev => [newProject, ...prev]);
  
      // Auto-switch filter to the project's year so user immediately sees the newly created project in that sheet
      if (filters.yearFilter !== 'all' && filters.yearFilter !== String(yr)) {
        setFilters(prev => ({ ...prev, yearFilter: String(yr) }));
      }
      
      handleLogAudit('CREATE', 'PROJECT', newProject.id, 'Added new empty row');
      saveProjectToCloud(newProject).catch(cloudFailed('menyimpan project'));
    }
  };

  // SOP Update handler
  const handleUpdateSOP = (id: string, field: keyof Project, status: SOPStatus) => {
    handleUpdateProject(id, { [field]: status });
  };

  // Expense Handlers (Table 3)
  const handleAddExpense = (expense: Omit<LogPengeluaranOps, 'id'>) => {
    const newExp: LogPengeluaranOps = {
      ...expense,
      // Random suffix: several expenses can be recorded within the same millisecond
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
    setExpenses(prev => [newExp, ...prev]);
    handleLogAudit('CREATE', 'EXPENSE', newExp.id, `Added expense: ${newExp.deskripsi}`);
    saveExpenseToCloud(newExp).catch(cloudFailed('menyimpan pengeluaran'));
  };

  const handleUpdateExpense = (idOrExpense: string | LogPengeluaranOps, updates?: Partial<LogPengeluaranOps>) => {
    let targetId: string;
    let safeUpdates: Partial<LogPengeluaranOps>;
    if (typeof idOrExpense === 'object' && idOrExpense !== null) {
      targetId = idOrExpense.id;
      safeUpdates = idOrExpense;
    } else {
      targetId = idOrExpense as string;
      safeUpdates = updates || {};
    }
    let updatedExp: LogPengeluaranOps | null = null;
    expensesRef.current = expensesRef.current.map(e => {
      if (e.id !== targetId) return e;
      updatedExp = { ...e, ...safeUpdates };
      // Kas keluar pada hari talangan diganti, bukan pada tanggal belanjanya
      if (updatedExp.status !== 'Lunas') updatedExp.tanggalDiganti = undefined;
      else if (e.status === 'Talangan - Belum Diganti') updatedExp.tanggalDiganti = isoToday();
      return updatedExp;
    });
    setExpenses(expensesRef.current);
    handleLogAudit('UPDATE', 'EXPENSE', targetId, `Updated expense fields: ${Object.keys(safeUpdates).join(', ')}`);
    if (updatedExp) {
      saveExpenseToCloud(updatedExp).catch(cloudFailed('menyimpan pengeluaran'));
    }
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    handleLogAudit('DELETE', 'EXPENSE', id, 'Deleted expense log');
    deleteExpenseFromCloud(id).catch(cloudFailed('menghapus pengeluaran'));
  };

  const handleUpdateUser = (updatedUser: AppUser) => {
    setUsers(prev => prev.map(u => u.id === updatedUser.id ? updatedUser : u));
    if (currentUser.id === updatedUser.id) {
      setCurrentUser(updatedUser);
      localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(updatedUser));
    }
    saveUserToCloud(updatedUser).catch(cloudFailed('menyimpan pengguna'));
    handleLogAudit('UPDATE', 'OTHER', updatedUser.id, `Pembaruan akun: ${updatedUser.name} (${updatedUser.role})`);
  };

  const handleAddUser = (newUser: AppUser) => {
    setUsers(prev => [newUser, ...prev]);
    saveUserToCloud(newUser).catch(cloudFailed('menyimpan pengguna'));
    handleLogAudit('CREATE', 'OTHER', newUser.id, `Tambah pengguna baru: ${newUser.name} (${newUser.email}), role: ${newUser.role}`);
  };

  const handleDeleteUser = (userId: string) => {
    const target = users.find(u => u.id === userId);
    setUsers(prev => prev.filter(u => u.id !== userId));
    deleteUserFromCloud(userId).catch(cloudFailed('menghapus pengguna'));
    handleLogAudit('DELETE', 'OTHER', userId, `Hapus pengguna: ${target?.name || userId} (${target?.email || ''})`);
  };

  const handleLoginSuccess = (user: AppUser) => {
    setIsLoggedIn(true);
    localStorage.setItem('tandasapa_tracker_logged_in_v1', 'true');

    // Update lastLogin timestamp (only these fields: the rules let every role stamp its own entry, nothing more)
    const nowStr = new Date().toLocaleString('id-ID', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit'
    }) + ' WIB';
    const updated = { ...user, lastLogin: nowStr };
    setUsers(prev => prev.map(u => (u.id === user.id ? updated : u)));
    setCurrentUser(updated);
    localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(updated));
    touchUserLogin(user.id, { lastLogin: nowStr, avatar: user.avatar }).catch(cloudFailed('mencatat waktu login'));
    handleLogAudit('UPDATE', 'OTHER', user.id, `Login berhasil: ${user.name} (${user.email})`, user);
  };

  const handleLogout = () => {
    // The rules only take audit entries from a signed-in member, so sign out once the entry is written (or after 3s offline)
    const logged = handleLogAudit('UPDATE', 'OTHER', currentUser.id, `Logout: ${currentUser.name} (${currentUser.email})`);
    setIsLoggedIn(false);
    localStorage.setItem('tandasapa_tracker_logged_in_v1', 'false');
    Promise.race([logged, new Promise(resolve => setTimeout(resolve, 3000))]).finally(() => signOutAuth().catch(e => console.warn(e)));
  };

  // Keep the session in step with the team list: role changes apply at once, removed or suspended accounts are signed out
  useEffect(() => {
    if (!isLoggedIn || !cloudUsersReady) return;
    const fresh = users.find(u => u.id === currentUser.id);
    // The Google account must still be the one on this team entry (an admin may have changed the email)
    const emailChanged = Boolean(fresh && authEmail && fresh.email.trim().toLowerCase() !== authEmail);
    if (!fresh || fresh.status === 'Suspended' || emailChanged) {
      handleLogout();
      toast(
        !fresh ? 'Akun Anda sudah dihapus dari daftar pengguna' : emailChanged ? 'Email akun Anda diubah admin, silakan masuk lagi' : 'Akun Anda dinonaktifkan oleh admin',
        'error'
      );
      return;
    }
    if (JSON.stringify(fresh) !== JSON.stringify(currentUser)) {
      setCurrentUser(fresh);
      localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(fresh));
    }
  }, [users, isLoggedIn, cloudUsersReady, authEmail]);

  // -------------------------------------------------------------
  // AUTO LOGOUT INAKTIVITAS 5 MENIT (300 DETIK) & BANNER 30 DETIK
  // -------------------------------------------------------------
  const [inactivityCountdown, setInactivityCountdown] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const resetInactivityTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setInactivityCountdown(null);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      setInactivityCountdown(null);
      return;
    }

    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityRef.current > 1500) {
        lastActivityRef.current = now;
        if (inactivityCountdown !== null) {
          setInactivityCountdown(null);
        }
      }
    };

    window.addEventListener('mousemove', handleUserActivity, { passive: true });
    window.addEventListener('mousedown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('scroll', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });

    const interval = setInterval(() => {
      const idleTime = Date.now() - lastActivityRef.current;
      const totalTimeout = 300_000; // 5 menit = 300 detik
      const warningThreshold = 270_000; // 4.5 menit = 270 detik (30 detik hitung mundur)

      if (idleTime >= totalTimeout) {
        handleLogout();
        setInactivityCountdown(null);
      } else if (idleTime >= warningThreshold) {
        const remainingSec = Math.max(1, Math.ceil((totalTimeout - idleTime) / 1000));
        setInactivityCountdown(remainingSec);
      } else {
        setInactivityCountdown(null);
      }
    }, 1000);

    return () => {
      window.removeEventListener('mousemove', handleUserActivity);
      window.removeEventListener('mousedown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('scroll', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      clearInterval(interval);
    };
  }, [isLoggedIn]);

  const saveRoles = (next: RoleConfig[]) => {
    setRoles(next);
    // A role's permissions only take effect in Firestore once access/members is rebuilt from it
    saveMasterSectionToCloud('roles', next).then(refreshAccessList).catch(cloudFailed('menyimpan role'));
  };

  const handleUpdateRole = (updatedRole: RoleConfig) => {
    saveRoles(roles.map(r => (r.id === updatedRole.id ? updatedRole : r)));
    handleLogAudit('UPDATE', 'OTHER', updatedRole.id, `Hak akses role ${updatedRole.name} diubah`);
  };

  const handleAddRole = (role: RoleConfig) => {
    saveRoles([...roles, role]);
    handleLogAudit('CREATE', 'OTHER', role.id, `Role baru: ${role.name}`);
  };

  const handleDeleteRole = (id: string) => {
    const target = roles.find(r => r.id === id);
    saveRoles(roles.filter(r => r.id !== id));
    handleLogAudit('DELETE', 'OTHER', id, `Role dihapus: ${target?.name || id}`);
  };

  const handleSaveCalendarSettings = (next: CalendarSettings) => {
    saveCalendarSettings(next);
    setCalendarSettings(getCalendarSettings());
    saveMasterSectionToCloud('calendar', [next]).catch(cloudFailed('menyimpan pengaturan kalender'));
  };

  const handleSetCurrentUser = (user: AppUser) => {
    setCurrentUser(user);
    localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(user));
  };

  // Import / Export Handlers
  const handleImportProjects = (imported: Partial<Project>[]) => {
    const formatted: Project[] = imported.map((item, idx) => {
      const calculated = calculateProjectMetrics(item);
      return {
        ...item,
        ...calculated,
        id: item.id || `imported-${Date.now()}-${idx}`,
        no: item.no || projects.length + idx + 1,
        client: item.client || 'Imported Event',
        updatedAt: new Date().toISOString()
      } as Project;
    });

    setProjects(prev => [...formatted, ...prev]);
    handleLogAudit('IMPORT', 'PROJECT', `batch-${Date.now()}`, `Imported ${formatted.length} projects`);
    // Firestore is the source of truth, so imports must be persisted there or the next snapshot would drop them
    batchSaveProjectsToCloud(formatted).catch(cloudFailed('menyimpan project hasil import'));
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      serviceType: '',
      dealStatus: '',
      paymentStatus: '',
      feasibilityStatus: '',
      picLead: '',
      yearFilter: 'all',
      weddingOrganizer: '',
      clientSource: ''
    });
  };

  const [mutasiPrefill, setMutasiPrefill] = useState<MutationPrefill | null>(null);

  const handleRecordTransfer = (prefill: MutationPrefill) => {
    setMutasiPrefill(prefill);
    navigate('/keuangan/rekening');
  };

  /** Everything a restore needs */
  const fullSnapshot = () => ({
    projects,
    expenses,
    mutations: manualMutations,
    payrolls,
    users,
    roles,
    master: { paket: paketList, addon: addonList, crewRates, crewDirectory, peralatan: peralatanList, biayaRutin: bahanSubsList, stok: consumableStocks },
    costing: costingParams,
    invoiceSettings,
    calendarSettings,
    pettyCashFloat: pettyCash
  });
  const canBackup = canReadExpenses && canReadLedger && currentUserPermissions.includes('view_settings');

  // Daily backup file, once all listeners have had time to deliver live data
  const snapshotRef = useRef(fullSnapshot);
  snapshotRef.current = fullSnapshot;
  const backupReady = sessionReady && canBackup && cloudUsersReady && cloudSyncStatus === 'synced' && projects.length > 0;
  useEffect(() => {
    if (!backupReady) return;
    const save = () => navigator.onLine && runBackup(snapshotRef.current()).catch(e => console.warn('Cadangan harian gagal:', e));
    const first = setTimeout(save, 60_000);
    const every = setInterval(save, 3600_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [backupReady]);

  // Jika belum login (misal akses pertama kali di luar dev / di domain custom), tampilkan LoginPage penuh
  if (!isLoggedIn) {
    return (
      <LoginPage onLoginSuccess={handleLoginSuccess} />
    );
  }

  const can = (perm: AppFeature) => currentUserPermissions.includes(perm);
  const guard = (perm: AppFeature, element: React.ReactNode) => (can(perm) ? element : <NoAccess />);

  const projectsPage = (spreadsheetMode: boolean) => (
    <ProjectsPage
      projects={filteredAndSortedProjects}
      allProjects={projects}
      filters={filters}
      onFiltersChange={setFilters}
      onResetFilters={resetFilters}
      onDuplicate={handleDuplicateProject}
      onDelete={handleDeleteProject}
      permissions={currentUserPermissions}
      spreadsheet={
        spreadsheetMode ? (
          <ProjectTable
            projects={filteredAndSortedProjects}
            sortField={sortField}
            sortDirection={sortDirection}
            onSort={handleSort}
            onOpen={openProject}
            onUpdate={handleUpdateProject}
            onDuplicate={handleDuplicateProject}
            onDelete={handleDeleteProject}
            canDelete={can('delete_row')}
          />
        ) : undefined
      }
    />
  );


  return (
    <AppShell
      currentUser={currentUser}
      permissions={currentUserPermissions}
      cloudSyncStatus={cloudSyncStatus}
      lastSyncedTime={lastSyncedTime}
      onForceCloudSync={handleForceCloudBackup}
      onNewProject={() => openProject(null)}
      onOpenImportExport={() => setIsImportExportModalOpen(true)}
      onLogout={handleLogout}
      search={filters.search}
      onSearchChange={(val) => setFilters({ ...filters, search: val })}
    >
      {cloudReadDenied && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 print:hidden">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-semibold">Database menolak akses.</span> Data yang tampil berasal dari cache browser ini dan perubahan tidak akan tersimpan. Pastikan akun Google Anda terdaftar di Pengaturan → Pengguna dan aturan Firestore sudah dipublikasikan.
          </p>
        </div>
      )}
      <AnimatePresence mode="wait">
        <PageTransition key={location.pathname}>
          <React.Suspense fallback={<PageLoading />}>
          <Routes location={location}>
            <Route
              path="/"
              element={(
                <OverviewPage
                  data={keuangan}
                  currentUser={currentUser}
                  permissions={currentUserPermissions}
                  onNewProject={() => openProject(null)}
                  onRecordTransfer={handleRecordTransfer}
                />
              )}
            />

            <Route path="/project" element={guard('view_spreadsheet', projectsPage(false))} />
            <Route path="/project/spreadsheet" element={guard('view_spreadsheet', projectsPage(true))} />
            <Route path="/project/:projectId" element={<ProjectDeepLink />} />

            <Route
              path="/jadwal"
              element={guard('view_timeline', <TimelinePage projects={filteredAndSortedProjects} onOpenProject={openProject} />)}
            />
            <Route
              path="/jadwal/kalender"
              element={guard('view_timeline', <CalendarPage projects={projects} paketList={paketList} onOpenProject={openProject} onNewProject={openNewProjectOn} />)}
            />
            <Route
              path="/jadwal/sop"
              element={guard('view_sop', <SopPage projects={filteredAndSortedProjects} onUpdateSOP={handleUpdateSOP} onOpenProject={openProject} />)}
            />

            {['/invoice', '/invoice/:projectId'].map(path => (
              <React.Fragment key={path}>
                <Route
                  path={path}
                  element={guard(
                    'view_invoice',
                    <InvoiceRoute
                      render={projectId => (
                        <InvoicePage projects={projects} projectId={projectId} settings={invoiceSettings} paketList={paketList} addonList={addonList} onUpdateProject={handleUpdateProject} />
                      )}
                    />
                  )}
                />
              </React.Fragment>
            ))}

            <Route path="/keuangan" element={<Navigate to="/keuangan/laporan" replace />} />
            <Route path="/keuangan/laporan" element={guard('view_financial_reports', <ReportPage data={keuangan} />)} />
            <Route
              path="/keuangan/alokasi"
              element={guard('view_financial_reports', <AllocationPage data={keuangan} />)}
            />
            <Route
              path="/keuangan/founder"
              element={guard('view_financial_reports', <FounderPage data={keuangan} />)}
            />
            <Route path="/keuangan/founder/*" element={<Navigate to="/keuangan/founder" replace />} />
            <Route
              path="/keuangan/pengeluaran"
              element={guard(
                'view_log_ops',
                <ExpensesPage
                  expenses={expenses}
                  projects={projects}
                  fixedCosts={bahanSubsList}
                  onAdd={handleAddExpense}
                  onUpdate={(id, patch) => handleUpdateExpense(id, patch)}
                  onDelete={handleDeleteExpense}
                />
              )}
            />
            <Route
              path="/keuangan/honor-kru"
              element={guard(
                'view_crew_payroll',
                <CrewPayPage
                  projects={projects}
                  expenses={expenses}
                  onUpdateProject={handleUpdateProject}
                  onAddExpense={handleAddExpense}
                  onDeleteExpense={handleDeleteExpense}
                />
              )}
            />
            <Route
              path="/keuangan/rekening"
              element={guard(
                'view_cashflow_escrow',
                <AccountsPage
                  data={keuangan}
                  prefill={mutasiPrefill}
                  onPrefillConsumed={() => setMutasiPrefill(null)}
                  onAddMutation={handleAddMutation}
                  onDeleteMutation={handleDeleteMutation}
                  onSetPettyCashFloat={handleSetPettyCash}
                />
              )}
            />
            <Route path="/keuangan/rekening/*" element={<Navigate to="/keuangan/rekening" replace />} />
            <Route
              path="/keuangan/kelayakan"
              element={guard(
                'view_feasibility',
                <FeasibilityPage
                  data={keuangan}
                  addonList={addonList}
                  equipment={peralatanList}
                  fixedCosts={bahanSubsList}
                  paketList={paketList}
                  crewRates={crewRates}
                  consumableStocks={consumableStocks}
                  costingParams={costingParams}
                />
              )}
            />

            <Route path="/master" element={<Navigate to="/master/paket" replace />} />
            <Route
              path="/master/paket"
              element={guard(
                'view_master_data',
                <MasterPaketPage
                  paketList={paketList}
                  addonList={addonList}
                  crewRates={crewRates}
                  peralatanList={peralatanList}
                  bahanSubsList={bahanSubsList}
                  consumableStocks={consumableStocks}
                  costingParams={costingParams}
                  projectsCount={projects.length}
                  onUpdatePaket={handleUpdatePaket}
                  onUpdateCostingParams={handleUpdateCostingParams}
                  onRecalibrateAllProjects={handleRecalibrateAllProjects}
                />
              )}
            />
            <Route path="/master/addon" element={guard('view_master_data', <AddonPage addons={addonList} onChange={handleUpdateAddon} />)} />
            <Route
              path="/master/kru"
              element={guard(
                'view_master_data',
                <CrewPage rates={crewRates} directory={crewDirectory} onChangeRates={handleUpdateCrewRates} onChangeDirectory={handleUpdateCrewDirectory} />
              )}
            />
            <Route
              path="/master/biaya-rutin"
              element={guard('view_master_data', <FixedCostPage items={bahanSubsList} costingParams={costingParams} onChange={handleUpdateBahanSubs} />)}
            />
            <Route
              path="/master/peralatan"
              element={guard('view_master_data', <EquipmentPage items={peralatanList} costingParams={costingParams} onChange={handleUpdatePeralatan} />)}
            />
            <Route
              path="/master/stok"
              element={guard(
                'view_master_data',
                <StockPage items={consumableStocks} projects={projects} paketList={paketList} onChange={handleUpdateConsumables} onAddExpense={handleAddExpense} />
              )}
            />
            <Route path="/master/*" element={<Navigate to="/master/paket" replace />} />

            <Route path="/pengaturan" element={<Navigate to="/pengaturan/pengguna" replace />} />
            <Route
              path="/pengaturan/invoice"
              element={guard(
                'view_settings',
                <InvoiceSettingsPage
                  settings={invoiceSettings}
                  onSave={handleUpdateInvoiceSettings}
                  sampleProject={[...projects].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0]}
                />
              )}
            />
            <Route
              path="/pengaturan/pengguna"
              element={guard(
                'view_settings',
                <UsersPage
                  users={users}
                  roles={roles}
                  currentUser={currentUser}
                  canManage={can('manage_users')}
                  onAdd={handleAddUser}
                  onUpdate={handleUpdateUser}
                  onDelete={handleDeleteUser}
                />
              )}
            />
            <Route
              path="/pengaturan/role"
              element={guard('view_settings', <RolesPage roles={roles} users={users} canManage={can('manage_users')} onUpdate={handleUpdateRole} onAdd={handleAddRole} onDelete={handleDeleteRole} />)}
            />
            <Route
              path="/pengaturan/kalender"
              element={guard('view_settings', <CalendarSettingsPage settings={calendarSettings} projects={projects} onSave={handleSaveCalendarSettings} />)}
            />
            <Route
              path="/pengaturan/database"
              element={guard(
                'view_settings',
                <DatabasePage
                  status={cloudSyncStatus}
                  lastSynced={lastSyncedTime}
                  counts={[
                    { label: 'Project', value: projects.length, note: 'Klien, paket, pembayaran, tim & SOP' },
                    { label: 'Pengeluaran', value: expenses.length, note: 'Biaya event, honor, overhead & stok' },
                    { label: 'Mutasi rekening', value: manualMutations.length, note: 'Transfer antar rekening' },
                    { label: 'Pengguna', value: users.length, note: 'Akun login tim' },
                    { label: 'Paket & add-on', value: paketList.length + addonList.length, note: 'Harga, resep & HPP' },
                    { label: 'Kru', value: crewRates.length + crewDirectory.length, note: 'Rate card & direktori' },
                    { label: 'Biaya rutin, peralatan & stok', value: bahanSubsList.length + peralatanList.length + consumableStocks.length, note: 'Dasar overhead & penyusutan' }
                  ]}
                  snapshot={fullSnapshot}
                  onForceSync={handleForceCloudBackup}
                  onOpenImportExport={() => setIsImportExportModalOpen(true)}
                />
              )}
            />
            <Route path="/pengaturan/aplikasi" element={guard('view_settings', <AppPage snapshot={fullSnapshot} canBackup={canBackup} />)} />
            <Route path="/pengaturan/audit" element={guard('view_audit_trail', <AuditPage logs={auditLogs} />)} />
            <Route path="/pengaturan/panduan" element={guard('view_settings', <GuidePage />)} />
            <Route path="/pengaturan/*" element={<Navigate to="/pengaturan/pengguna" replace />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
          </React.Suspense>
        </PageTransition>
      </AnimatePresence>

      {editorMounted && (
        <React.Suspense fallback={null}>
          <ProjectEditor
            open={isProjectModalOpen}
            project={modalProject}
            initialEventDate={modalParam === 'baru' ? searchParams.get('tanggal') || undefined : undefined}
            paketList={paketList}
            addonList={addonList}
            crewRates={crewRates}
            crewDirectory={crewDirectory}
            knownOrganizers={knownOrganizers}
            defaultOverheadAllocation={overheadPerEvent()}
            canDelete={can('delete_row')}
            onClose={closeProject}
            onSave={handleSaveModalProject}
            onDelete={handleDeleteProject}
          />
        </React.Suspense>
      )}

      <ImportExportModal open={isImportExportModalOpen} onClose={() => setIsImportExportModalOpen(false)} projects={projects} onImport={handleImportProjects} />

      {/* Auto-logout warning during the last 30s of inactivity */}
      <AnimatePresence>
        {inactivityCountdown !== null && inactivityCountdown > 0 && (
          <div className="fixed bottom-6 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-center gap-4 rounded-2xl bg-ink px-5 py-4 text-white shadow-2xl">
            <span className="font-serif text-3xl leading-none">{inactivityCountdown}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" /> Sesi akan berakhir
              </p>
              <p className="mt-0.5 text-[11px] font-light text-white/60">Tidak ada aktivitas. Kamu akan keluar otomatis demi keamanan.</p>
            </div>
            <button onClick={resetInactivityTimer} className="rounded-full bg-white px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-zinc-900">
              Tetap aktif
            </button>
          </div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}

/** /project/:id is a shareable link that opens the project modal over the list */
function ProjectDeepLink() {
  const { projectId } = useParams();
  return <Navigate to={`/project?p=${encodeURIComponent(projectId || '')}`} replace />;
}

function InvoiceRoute({ render }: { render: (projectId: string | undefined) => React.ReactNode }) {
  const { projectId } = useParams();
  return <>{render(projectId)}</>;
}

function PageLoading() {
  return (
    <div className="flex items-center justify-center py-24">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-900" />
    </div>
  );
}

function NoAccess() {
  return (
    <div className="card flex flex-col items-center px-6 py-16 text-center">
      <Lock className="h-6 w-6 text-zinc-300" />
      <p className="mt-4 font-serif text-xl text-zinc-900">
        Akses <span className="italic text-zinc-400">terbatas.</span>
      </p>
      <p className="mt-2 max-w-sm text-sm font-light text-zinc-500">Role kamu belum punya izin untuk halaman ini. Minta admin mengaktifkannya di Pengaturan → Role & Akses.</p>
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex flex-col items-center px-6 py-24 text-center">
      <p className="eyebrow">404</p>
      <p className="mt-4 font-serif text-4xl text-zinc-900">
        Halaman <span className="italic text-zinc-400">tidak ditemukan.</span>
      </p>
      <a href="/" className="btn-pill mt-8">
        Kembali ke ringkasan
      </a>
    </div>
  );
}
