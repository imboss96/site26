import { AdminAccessLevel, UserRole } from '../types';

export type AdminTab =
  | 'admin_manager'
  | 'mass_invites'
  | 'crm'
  | 'project_operations'
  | 'client_submissions'
  | 'profile_settings'
  | 'project_tasks'
  | 'payments'
  | 'approval_emails'
  | 'payout_operations'
  | 'referral_operations'
  | 'service_listings'
  | 'marketplace_settings'
  | 'client_cycles'
  | 'hr'
  | 'profile_information_requests';

const adminTabs: Record<AdminAccessLevel, ReadonlySet<AdminTab>> = {
  super_admin: new Set([
    'admin_manager',
    'mass_invites',
    'crm',
    'project_operations',
    'client_submissions',
    'profile_settings',
    'project_tasks',
    'payments',
    'approval_emails',
    'payout_operations',
    'referral_operations',
    'service_listings',
    'marketplace_settings',
    'client_cycles',
    'hr',
    'profile_information_requests'
  ]),
  project_manager: new Set([
    'admin_manager',
    'mass_invites',
    'crm',
    'project_operations',
    'client_submissions',
    'profile_settings',
    'project_tasks',
    'service_listings',
    'client_cycles',
    'profile_information_requests'
  ]),
  reviewer: new Set(['client_submissions', 'profile_settings', 'project_tasks'])
};

export const canAccessAdminTab = (level: AdminAccessLevel, tab: string): tab is AdminTab =>
  adminTabs[level].has(tab as AdminTab);

export const getDefaultAdminTab = (level: AdminAccessLevel): AdminTab =>
  level === 'super_admin' || level === 'project_manager' ? 'admin_manager' : 'client_submissions';

export const getWorkspaceRoleForAuthenticatedAccount = (
  authenticatedRole: UserRole,
  savedAccountRole: string | null,
  savedWorkspaceRole: string | null
): UserRole => {
  if (savedAccountRole !== authenticatedRole) return authenticatedRole;
  if (authenticatedRole === 'admin' && savedWorkspaceRole === 'tester') return 'tester';
  return authenticatedRole;
};
