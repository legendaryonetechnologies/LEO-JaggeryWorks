import { ActionPermission, DemoRole, ModuleKey } from './types';

export interface RoleMeta {
  id: DemoRole;
  label: string;
  shortLabel: string;
  description: string;
  isGlobalAdmin: boolean;
}

export const DEMO_ROLES: RoleMeta[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full cross-branch demo access, configuration, backup/restore, and approvals.',
    isGlobalAdmin: true,
  },
  {
    id: 'business_admin',
    label: 'Business Admin',
    shortLabel: 'Admin',
    description: 'Operational & commercial oversight across modules and reports.',
    isGlobalAdmin: true,
  },
  {
    id: 'unit_owner',
    label: 'Unit Owner',
    shortLabel: 'Unit Owner',
    description: 'Monitors yield, stock, orders, approvals, costs, and balances.',
    isGlobalAdmin: true,
  },
  {
    id: 'procurement_clerk',
    label: 'Procurement Clerk',
    shortLabel: 'Procurement',
    description: 'Records cane weighment, supplier lots, and procurement status updates.',
    isGlobalAdmin: false,
  },
  {
    id: 'batch_recorder',
    label: 'Batch Recorder',
    shortLabel: 'Batch Clerk',
    description: 'Records batch allocations, input/output quantities, and packing movements.',
    isGlobalAdmin: false,
  },
  {
    id: 'quality_reviewer',
    label: 'Quality Reviewer',
    shortLabel: 'Reviewer',
    description: 'Enters manual review observations, grades, and accepted/held/rejected splits.',
    isGlobalAdmin: false,
  },
  {
    id: 'accounts',
    label: 'Accounts',
    shortLabel: 'Accounts',
    description: 'Manages batch costs, wholesale invoices, supplier dues, and local receipts.',
    isGlobalAdmin: false,
  },
  {
    id: 'employee',
    label: 'Employee (Read-Only View)',
    shortLabel: 'Employee',
    description: 'General viewing access for daily operations and assistant queries.',
    isGlobalAdmin: false,
  },
];

type ModulePermMap = Partial<Record<ModuleKey, ActionPermission[]>>;

const ALL_ACTIONS: ActionPermission[] = [
  'view',
  'create',
  'edit',
  'approve',
  'review',
  'archive',
  'export',
  'configure',
];

export const ROLE_PERMISSIONS: Record<DemoRole, ModulePermMap> = {
  super_admin: {
    dashboard: ['view', 'export'],
    procurement: ALL_ACTIONS,
    batches: ALL_ACTIONS,
    review: ALL_ACTIONS,
    packing: ALL_ACTIONS,
    orders: ALL_ACTIONS,
    accounts: ALL_ACTIONS,
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit', 'export'],
    settings: ALL_ACTIONS,
  },
  business_admin: {
    dashboard: ['view', 'export'],
    procurement: ALL_ACTIONS,
    batches: ALL_ACTIONS,
    review: ALL_ACTIONS,
    packing: ALL_ACTIONS,
    orders: ALL_ACTIONS,
    accounts: ALL_ACTIONS,
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    settings: ['view', 'configure', 'export'],
  },
  unit_owner: {
    dashboard: ['view', 'export'],
    procurement: ['view', 'create', 'edit', 'approve', 'export'],
    batches: ['view', 'create', 'edit', 'approve', 'export'],
    review: ['view', 'review', 'approve', 'export'],
    packing: ['view', 'create', 'edit', 'approve', 'export'],
    orders: ['view', 'create', 'edit', 'approve', 'export'],
    accounts: ['view', 'create', 'edit', 'approve', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
    settings: ['view'],
  },
  procurement_clerk: {
    dashboard: ['view'],
    procurement: ['view', 'create', 'edit', 'export'],
    batches: ['view'],
    review: ['view'],
    packing: ['view'],
    orders: ['view'],
    accounts: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
    settings: [],
  },
  batch_recorder: {
    dashboard: ['view'],
    procurement: ['view'],
    batches: ['view', 'create', 'edit', 'export'],
    review: ['view'],
    packing: ['view', 'create', 'edit', 'export'],
    orders: ['view'],
    accounts: ['view'],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view'],
    settings: [],
  },
  quality_reviewer: {
    dashboard: ['view'],
    procurement: ['view'],
    batches: ['view'],
    review: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    packing: ['view'],
    orders: ['view'],
    accounts: [],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
    settings: [],
  },
  accounts: {
    dashboard: ['view', 'export'],
    procurement: ['view', 'export'],
    batches: ['view'],
    review: ['view'],
    packing: ['view'],
    orders: ['view', 'edit', 'approve', 'export'],
    accounts: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
    settings: ['view'],
  },
  employee: {
    dashboard: ['view'],
    procurement: ['view'],
    batches: ['view'],
    review: ['view'],
    packing: ['view'],
    orders: ['view'],
    accounts: [],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view'],
    settings: [],
  },
};

export function can(role: DemoRole, module: ModuleKey, action: ActionPermission): boolean {
  const perms = ROLE_PERMISSIONS[role]?.[module] ?? [];
  return perms.includes(action);
}

export function getRoleMeta(role: DemoRole): RoleMeta {
  return DEMO_ROLES.find((r) => r.id === role) ?? DEMO_ROLES[0];
}
