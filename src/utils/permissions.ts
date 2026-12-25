import { AppFeature, RoleConfig } from '../types';

export const ALL_FEATURES: AppFeature[] = [
  'view_dashboard', 'view_spreadsheet', 'view_invoice', 'view_crew_payroll', 'view_log_ops',
  'view_financial_reports', 'view_cashflow_escrow', 'view_feasibility',
  'view_sop', 'view_master_data', 'view_timeline', 'view_settings',
  'delete_row', 'view_audit_trail', 'manage_users'
];

/** Admin & Super Admin always hold every permission (the Role page shows their boxes locked on) */
export const LOCKED_ROLES = ['Super Admin', 'Admin'];

/**
 * The one place a role turns into permissions. The app uses it for menus, and the access list
 * (access/members.permsOf) is built from it, which is what firestore.rules actually enforces.
 */
export function permissionsForRole(roleName: string, roles: RoleConfig[]): AppFeature[] {
  if (LOCKED_ROLES.includes(roleName)) return ALL_FEATURES;
  return roles.find(r => r.name === roleName)?.permissions || [];
}

// Which permissions open which data in Firestore — keep in step with firestore.rules
export const EXPENSE_READ_PERMISSIONS: AppFeature[] = ['view_log_ops', 'view_crew_payroll', 'view_financial_reports', 'view_feasibility', 'view_cashflow_escrow'];
export const LEDGER_READ_PERMISSIONS: AppFeature[] = ['view_cashflow_escrow', 'view_financial_reports'];
