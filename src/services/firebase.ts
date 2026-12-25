import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  onSnapshot,
  writeBatch,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { invoke } from '@tauri-apps/api/core';
import {
  browserLocalPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import firebaseConfigJson from '../../firebase-applet-config.json';
import { Project, LogPengeluaranOps, AppUser, AuditLog, CalendarSyncStatus, RoleConfig } from '../types';
import { permissionsForRole } from '../utils/permissions';

export const firebaseConfig = {
  apiKey: firebaseConfigJson.apiKey,
  authDomain: firebaseConfigJson.authDomain,
  projectId: firebaseConfigJson.projectId,
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId,
  appId: firebaseConfigJson.appId,
};

// Initialize Firebase App
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore targeting the provisioned database ID
// The on-disk cache keeps the app usable offline; edits made offline are sent once the connection is back
export const db = initializeFirestore(app, { localCache: persistentLocalCache() }, firebaseConfigJson.firestoreDatabaseId || '(default)');

/**
 * Firestore rejects `undefined` field values (the whole write fails). Optional fields are often
 * undefined in app state, so every write goes through this to drop them recursively.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(v => stripUndefined(v)) as unknown as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) out[k] = stripUndefined(v);
    });
    return out as T;
  }
  return value;
}

/**
 * Offline with nothing cached, Firestore reports "empty". The app seeds default master data when a section is
 * empty, so that report must never be taken for a really empty database.
 */
const notFetchedYet = (s: { metadata: { fromCache: boolean }; empty?: boolean; exists?: () => boolean }) => s.metadata.fromCache && (s.exists ? !s.exists() : Boolean(s.empty));

// Initialize Firebase Auth
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });

/**
 * Projects, expenses and master data carry the writer's Google email. firestore.rules refuses a write
 * whose updatedBy isn't the signed-in account, so "last changed by" can't be faked from the console.
 */
function writerStamp() {
  return { updatedBy: auth.currentUser?.email?.toLowerCase() || '' };
}

// -------------------------------------------------------------
// CLOUD FIRESTORE SYNC LISTENERS & ACTIONS
// -------------------------------------------------------------

const PROJECTS_COLLECTION = 'projects';
const CALENDAR_SYNC_DOC = ['sync', 'calendar'] as const;

/**
 * Tells the calendar Apps Script that projects or calendar inputs changed (it polls this marker every minute)
 */
function markCalendarDirty(): void {
  setDoc(doc(db, ...CALENDAR_SYNC_DOC), { dirtyAt: new Date().toISOString() }, { merge: true }).catch(err =>
    console.warn('Failed to flag calendar sync:', err)
  );
}

/**
 * Subscribe to the status the calendar Apps Script reports after each run
 */
export function subscribeToCalendarSync(onChange: (status: CalendarSyncStatus | null) => void) {
  return onSnapshot(
    doc(db, ...CALENDAR_SYNC_DOC),
    snapshot => onChange((snapshot.data()?.status as CalendarSyncStatus) || null),
    error => console.warn('Firestore sync/calendar listener warning:', error)
  );
}
const EXPENSES_COLLECTION = 'expenses';

/**
 * Subscribe to real-time changes of Projects in Firestore
 */
export function subscribeToProjects(
  onSuccess: (projects: Project[]) => void,
  onError?: (err: Error) => void
) {
  try {
    const projectsCol = collection(db, PROJECTS_COLLECTION);
    return onSnapshot(
      projectsCol,
      (snapshot) => {
        if (notFetchedYet(snapshot)) return;
        if (!snapshot.empty) {
          const list: Project[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as Project);
          });
          // Sort by project 'no' or id
          list.sort((a, b) => (a.no || 0) - (b.no || 0));
          onSuccess(list);
        } else {
          onSuccess([]);
        }
      },
      (error) => {
        console.warn('Firestore projects listener warning:', error);
        if (onError) onError(error);
      }
    );
  } catch (err: any) {
    console.warn('Failed to subscribe to Firestore projects:', err);
    return () => {};
  }
}

/**
 * Save / Update a single project in Firestore
 */
export async function saveProjectToCloud(project: Project): Promise<void> {
  if (!project.id) return;
  try {
    const projectRef = doc(db, PROJECTS_COLLECTION, project.id);
    // Full overwrite (no merge) so fields cleared in the app are cleared in Firestore too
    await setDoc(projectRef, stripUndefined({
      ...project,
      ...writerStamp(),
      updatedAt: new Date().toISOString()
    }));
    markCalendarDirty();
  } catch (error) {
    console.error('Error saving project to cloud:', error);
    throw error;
  }
}

/**
 * Delete a project from Firestore
 */
export async function deleteProjectFromCloud(projectId: string): Promise<void> {
  if (!projectId) return;
  try {
    const projectRef = doc(db, PROJECTS_COLLECTION, projectId);
    await deleteDoc(projectRef);
    markCalendarDirty();
  } catch (error) {
    console.error('Error deleting project from cloud:', error);
    throw error;
  }
}

/**
 * Batch upload / seed all projects to Firestore
 */
export async function batchSaveProjectsToCloud(projects: Project[]): Promise<void> {
  if (!projects || projects.length === 0) return;
  try {
    const batch = writeBatch(db);
    projects.forEach((proj) => {
      const ref = doc(db, PROJECTS_COLLECTION, proj.id);
      batch.set(ref, stripUndefined({
        ...proj,
        ...writerStamp(),
        updatedAt: new Date().toISOString()
      }));
    });
    await batch.commit();
    markCalendarDirty();
  } catch (error) {
    console.error('Error batch saving projects to cloud:', error);
  }
}

/**
 * Subscribe to real-time changes of Expenses in Firestore
 */
export function subscribeToExpenses(
  onSuccess: (expenses: LogPengeluaranOps[]) => void,
  onError?: (err: Error) => void
) {
  try {
    const expensesCol = collection(db, EXPENSES_COLLECTION);
    return onSnapshot(
      expensesCol,
      (snapshot) => {
        if (notFetchedYet(snapshot)) return;
        if (!snapshot.empty) {
          const list: LogPengeluaranOps[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as LogPengeluaranOps);
          });
          onSuccess(list);
        } else {
          onSuccess([]);
        }
      },
      (error) => {
        console.warn('Firestore expenses listener warning:', error);
        if (onError) onError(error);
      }
    );
  } catch (err: any) {
    console.warn('Failed to subscribe to Firestore expenses:', err);
    return () => {};
  }
}

/**
 * Save / Update a single operational expense log in Firestore
 */
export async function saveExpenseToCloud(expense: LogPengeluaranOps): Promise<void> {
  if (!expense.id) return;
  try {
    const expenseRef = doc(db, EXPENSES_COLLECTION, expense.id);
    // Full overwrite (no merge) so fields cleared in the app are cleared in Firestore too
    await setDoc(expenseRef, stripUndefined({ ...expense, ...writerStamp() }));
  } catch (error) {
    console.error('Error saving expense to cloud:', error);
    throw error;
  }
}

/**
 * Delete an expense log from Firestore
 */
export async function deleteExpenseFromCloud(expenseId: string): Promise<void> {
  if (!expenseId) return;
  try {
    const expenseRef = doc(db, EXPENSES_COLLECTION, expenseId);
    await deleteDoc(expenseRef);
  } catch (error) {
    console.error('Error deleting expense from cloud:', error);
    throw error;
  }
}

/**
 * Batch upload / seed all expenses to Firestore
 */
export async function batchSaveExpensesToCloud(expenses: LogPengeluaranOps[]): Promise<void> {
  if (!expenses || expenses.length === 0) return;
  try {
    const batch = writeBatch(db);
    expenses.forEach((exp) => {
      const ref = doc(db, EXPENSES_COLLECTION, exp.id);
      batch.set(ref, stripUndefined({ ...exp, ...writerStamp() }));
    });
    await batch.commit();
  } catch (error) {
    console.error('Error batch saving expenses to cloud:', error);
  }
}

// -------------------------------------------------------------
// USER MANAGEMENT & ACCESS LIST
// -------------------------------------------------------------
const USERS_COLLECTION = 'users';

/**
 * Firestore rules only let Google accounts listed in access/members read or write, and check what each may
 * touch against permsOf (see firestore.rules). Rules can't query users by email or look up roles, so this doc
 * mirrors the active team emails with their permissions. Only accounts with manage_users may write it; it is
 * rebuilt after every user or role change and whenever such an account opens the app.
 */
export async function refreshAccessList(): Promise<void> {
  const [usersSnap, rolesSnap, currentSnap] = await Promise.all([
    getDocs(collection(db, USERS_COLLECTION)),
    getDoc(doc(db, MASTER_DATA_COLLECTION, 'roles')),
    getDoc(doc(db, 'access', 'members'))
  ]);
  const roles = (rolesSnap.data()?.list as RoleConfig[] | undefined) || [];
  const permsOf: Record<string, string[]> = {};
  usersSnap.docs
    .map((d) => d.data() as AppUser)
    .filter((u) => u.email && u.status !== 'Suspended')
    .sort((a, b) => a.email.localeCompare(b.email))
    .forEach((u) => {
      permsOf[u.email.trim().toLowerCase()] = [...permissionsForRole(u.role, roles)].sort();
    });
  const next = { emails: Object.keys(permsOf).sort(), permsOf };

  // Skip the write when nothing changed (Firestore hands back map keys in any order, so compare sorted copies)
  const current = currentSnap.data();
  const canonical = (permsOf: Record<string, string[]> = {}) =>
    JSON.stringify(Object.keys(permsOf).sort().map((e) => [e, [...permsOf[e]].sort()]));
  if (current && JSON.stringify(current.emails || []) === JSON.stringify(next.emails) && canonical(current.permsOf) === canonical(next.permsOf)) return;

  await setDoc(doc(db, 'access', 'members'), { ...next, updatedAt: new Date().toISOString() });
}

/**
 * Stamp the login time & Google photo on the signed-in member's own entry. The rules let every member
 * change just these fields on their own entry, so this works for roles without manage_users.
 */
export async function touchUserLogin(userId: string, fields: Pick<AppUser, 'lastLogin' | 'avatar'>): Promise<void> {
  await updateDoc(doc(db, USERS_COLLECTION, userId), stripUndefined({ ...fields, updatedAt: new Date().toISOString() }));
}

/**
 * One-off read of the team list, used right after Google sign-in (before the live listeners start)
 */
export async function fetchUsersFromCloud(): Promise<AppUser[]> {
  const snap = await getDocs(collection(db, USERS_COLLECTION));
  return snap.docs.map((d) => d.data() as AppUser);
}

/**
 * Subscribe to real-time changes of Users in Firestore
 */
export function subscribeToUsers(
  onSuccess: (users: AppUser[]) => void,
  onError?: (err: Error) => void
) {
  try {
    const usersCol = collection(db, USERS_COLLECTION);
    return onSnapshot(
      usersCol,
      (snapshot) => {
        if (notFetchedYet(snapshot)) return;
        if (!snapshot.empty) {
          const list: AppUser[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as AppUser);
          });
          onSuccess(list);
        } else {
          onSuccess([]);
        }
      },
      (error) => {
        console.warn('Firestore users listener warning:', error);
        if (onError) onError(error);
      }
    );
  } catch (err: any) {
    console.warn('Failed to subscribe to Firestore users:', err);
    return () => {};
  }
}

/**
 * Save or update an AppUser in Firestore
 */
export async function saveUserToCloud(user: AppUser): Promise<void> {
  if (!user.id) return;
  try {
    const userRef = doc(db, USERS_COLLECTION, user.id);
    await setDoc(userRef, stripUndefined({
      ...user,
      updatedAt: new Date().toISOString()
    }), { merge: true });
    await refreshAccessList();
  } catch (error) {
    console.error('Error saving user to cloud:', error);
    throw error;
  }
}

/**
 * Delete an AppUser from Firestore
 */
export async function deleteUserFromCloud(userId: string): Promise<void> {
  if (!userId) return;
  try {
    const userRef = doc(db, USERS_COLLECTION, userId);
    await deleteDoc(userRef);
    await refreshAccessList();
  } catch (error) {
    console.error('Error deleting user from cloud:', error);
    throw error;
  }
}

/**
 * Batch save initial users to Firestore
 */
export async function batchSaveUsersToCloud(users: AppUser[]): Promise<void> {
  if (!users || users.length === 0) return;
  try {
    const batch = writeBatch(db);
    users.forEach((usr) => {
      const ref = doc(db, USERS_COLLECTION, usr.id);
      batch.set(ref, stripUndefined({
        ...usr,
        updatedAt: new Date().toISOString()
      }), { merge: true });
    });
    await batch.commit();
    await refreshAccessList();
  } catch (error) {
    console.error('Error batch saving users to cloud:', error);
  }
}

// -------------------------------------------------------------
// FIREBASE AUTH HELPERS
// -------------------------------------------------------------

/**
 * Listen to the Firebase Auth session (restored from the browser on reload). Firestore is only readable once this reports a user.
 */
export function subscribeToAuth(onChange: (user: FirebaseUser | null) => void) {
  return onAuthStateChanged(auth, onChange);
}

/**
 * Google refuses sign-in inside an app window, so it happens in the system browser: the Rust side opens the
 * login page there and hands back Google's ID token (src-tauri/src/login.rs). Null when cancelled.
 */
export async function signInWithGoogleAuth(): Promise<FirebaseUser | null> {
  const idToken = await invoke<string | null>('login_google');
  if (!idToken) return null;
  return (await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))).user;
}
export const cancelGoogleSignIn = () => invoke('batal_login');

/**
 * Sign out current Firebase Auth user
 */
export async function signOutAuth(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Firebase signOut error:', error);
  }
}

// -------------------------------------------------------------
// MASTER DATA CLOUD FIRESTORE SYNC & PERSISTENCE
// -------------------------------------------------------------
const MASTER_DATA_COLLECTION = 'master_data';

/**
 * Subscribe to a specific master data section (e.g. 'paket', 'addon', 'crew_rates', 'crew_dir', 'peralatan', 'bahan_subs')
 */
export function subscribeToMasterSection<T>(
  sectionName: string,
  onSuccess: (data: T[]) => void,
  onError?: (err: Error) => void
) {
  try {
    const sectionDocRef = doc(db, MASTER_DATA_COLLECTION, sectionName);
    return onSnapshot(
      sectionDocRef,
      (snapshot) => {
        if (notFetchedYet(snapshot)) return;
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (Array.isArray(data?.list)) {
            onSuccess(data.list as T[]);
          } else {
            onSuccess([]);
          }
        } else {
          onSuccess([]);
        }
      },
      (error) => {
        console.warn(`Firestore master_data/${sectionName} listener warning:`, error);
        if (onError) onError(error);
      }
    );
  } catch (err: any) {
    console.warn(`Failed to subscribe to master_data/${sectionName}:`, err);
    return () => {};
  }
}

/**
 * Save / update a master data section in Cloud Firestore
 */
export async function saveMasterSectionToCloud(sectionName: string, list: any[]): Promise<void> {
  if (!sectionName || !Array.isArray(list)) return;
  try {
    const sectionDocRef = doc(db, MASTER_DATA_COLLECTION, sectionName);
    await setDoc(sectionDocRef, stripUndefined({
      list,
      ...writerStamp(),
      updatedAt: new Date().toISOString()
    }), { merge: true });
    if (sectionName === 'calendar' || sectionName === 'paket') markCalendarDirty();
  } catch (error) {
    console.error(`Error saving master_data/${sectionName} to cloud:`, error);
    throw error;
  }
}

/**
 * Batch upload all master data to Cloud Firestore
 */
export async function batchSaveAllMasterDataToCloud(masterObj: Record<string, any[]>): Promise<void> {
  if (!masterObj) return;
  try {
    const batch = writeBatch(db);
    for (const [key, list] of Object.entries(masterObj)) {
      if (Array.isArray(list)) {
        const ref = doc(db, MASTER_DATA_COLLECTION, key);
        batch.set(ref, stripUndefined({
          list,
          ...writerStamp(),
          updatedAt: new Date().toISOString()
        }), { merge: true });
      }
    }
    await batch.commit();
    markCalendarDirty();
  } catch (error) {
    console.error('Error batch saving master data to cloud:', error);
  }
}


// -------------------------------------------------------------
// AUDIT TRAIL (append-only)
// -------------------------------------------------------------
const AUDIT_COLLECTION = 'audit_logs';

/**
 * Append one entry to the shared audit trail. Rules accept it only when `email` is the signed-in account and
 * `at` is the server's clock, and never allow an entry to be changed or deleted afterwards.
 */
export async function logAuditToCloud(entry: Omit<AuditLog, 'email'>): Promise<void> {
  const email = auth.currentUser?.email?.toLowerCase();
  if (!email) return;
  await setDoc(doc(db, AUDIT_COLLECTION, entry.id), {
    ...stripUndefined(entry),
    details: entry.details.slice(0, 2000),
    email,
    at: serverTimestamp()
  });
}

/**
 * Subscribe to the latest audit entries, newest first. Times shown come from the server stamp, not the writer's clock.
 */
export function subscribeToAuditLogs(
  onSuccess: (logs: AuditLog[]) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    query(collection(db, AUDIT_COLLECTION), orderBy('at', 'desc'), limit(500)),
    (snapshot) => {
      onSuccess(
        snapshot.docs.map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' });
          const at = data.at instanceof Timestamp ? data.at.toDate().toISOString() : data.timestamp;
          return { ...(data as AuditLog), timestamp: at };
        })
      );
    },
    (error) => {
      console.warn('Firestore audit_logs listener warning:', error);
      if (onError) onError(error);
    }
  );
}
