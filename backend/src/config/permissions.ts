export const USER_ROLES = [
  'owner',
  'admin',
  'manager',
  'staff',
  'receiving',
  'compliance',
  'viewer',
] as const;

export type UserRole = typeof USER_ROLES[number];

export const ALL_PERMISSIONS = [
  'dashboard:view',
  'moves:view',
  'moves:act',
  'inventory:view',
  'inventory:manage',
  'purchasing:view',
  'purchasing:create',
  'purchasing:confirm',
  'purchasing:void',
  'receiving:view',
  'receiving:check',
  'spot_count:view',
  'spot_count:manage',
  'day_close:view',
  'day_close:draft',
  'day_close:submit',
  'suppliers:view',
  'suppliers:manage',
  'waste:view',
  'waste:log',
  'surplus:view',
  'surplus:manage',
  'intelligence:view',
  'intelligence:run',
  'prep:view',
  'prep:manage',
  'safety:view',
  'safety:log',
  'safety:manage',
  'sustainability:view',
  'sustainability:manage',
  'reports:view',
  'reports:export',
  'staff:view',
  'staff:manage',
  'settings:view',
  'settings:manage',
  'audit:view',
  'community:view',
  'community:publish',
  'community:manage',
  'ngo:browse',
  'ngo:request',
  'ngo:manage',
  'platform:verify_ngo',
] as const;

export type Permission = typeof ALL_PERMISSIONS[number];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  owner: [...ALL_PERMISSIONS],
  admin: [...ALL_PERMISSIONS],
  manager: [
    'dashboard:view',
    'moves:view',
    'moves:act',
    'inventory:view',
    'inventory:manage',
    'purchasing:view',
    'purchasing:create',
    'purchasing:confirm',
    'purchasing:void',
    'receiving:view',
    'receiving:check',
    'spot_count:view',
    'spot_count:manage',
    'day_close:view',
    'day_close:draft',
    'day_close:submit',
    'suppliers:view',
    'suppliers:manage',
    'waste:view',
    'waste:log',
    'surplus:view',
    'surplus:manage',
    'intelligence:view',
    'intelligence:run',
    'prep:view',
    'prep:manage',
    'safety:view',
    'safety:log',
    'safety:manage',
    'sustainability:view',
    'sustainability:manage',
    'reports:view',
    'reports:export',
    'staff:view',
    'settings:view',
    'audit:view',
    'community:view',
    'community:publish',
    'community:manage',
  ],
  staff: [
    'dashboard:view',
    'moves:view',
    'moves:act',
    'inventory:view',
    'spot_count:view',
    'spot_count:manage',
    'day_close:view',
    'day_close:draft',
    'waste:view',
    'waste:log',
    'surplus:view',
    'surplus:manage',
    'prep:view',
    'safety:view',
    'safety:log',
    'community:view',
  ],
  receiving: [
    'dashboard:view',
    'inventory:view',
    'purchasing:view',
    'receiving:view',
    'receiving:check',
    'suppliers:view',
    'safety:view',
  ],
  compliance: [
    'dashboard:view',
    'safety:view',
    'safety:log',
    'safety:manage',
    'sustainability:view',
    'reports:view',
    'reports:export',
    'audit:view',
  ],
  viewer: [
    'dashboard:view',
    'moves:view',
    'inventory:view',
    'purchasing:view',
    'receiving:view',
    'spot_count:view',
    'day_close:view',
    'suppliers:view',
    'waste:view',
    'surplus:view',
    'intelligence:view',
    'prep:view',
    'safety:view',
    'sustainability:view',
    'reports:view',
  ],
};

export function getPermissionsForRole(role: UserRole, organizationType?: string): Permission[] {
  if (organizationType === 'ngo' || organizationType === 'community_org') {
    const baseNgo: Permission[] = ['dashboard:view', 'ngo:browse', 'ngo:request', 'ngo:manage'];
    if (role === 'owner' || role === 'admin') {
      return [...baseNgo, 'staff:view', 'staff:manage', 'settings:view', 'settings:manage'];
    }
    if (role === 'manager') {
      return [...baseNgo, 'staff:view', 'settings:view'];
    }
    if (role === 'viewer') {
      return ['dashboard:view', 'ngo:browse'];
    }
    return ['dashboard:view', 'ngo:browse', 'ngo:request'];
  }
  return [...(ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.viewer)];
}

export function hasPermission(role: UserRole, permission: Permission, organizationType?: string): boolean {
  return getPermissionsForRole(role, organizationType).includes(permission);
}
