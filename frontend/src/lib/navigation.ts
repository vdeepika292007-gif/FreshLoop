import {
  LayoutDashboard,
  Apple,
  Boxes,
  ArrowLeftRight,
  ClipboardList,
  AlertTriangle,
  Receipt,
  Truck,
  ClipboardCheck,
  Moon,
  Trash2,
  CalendarDays,
  HandHeart,
  HeartHandshake,
  Radar,
  BrainCircuit,
  Sprout,
  ShieldCheck,
  BarChart3,
  Users,
  Settings,
  Utensils,
  History,
  Building2,
} from 'lucide-react';
import React from 'react';

export interface NavItemConfig {
  id: string;
  label: string;
  secondaryLabel?: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  keywords?: string[];
}

export interface NavGroupConfig {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: NavItemConfig[];
}

export interface QuickActionConfig {
  id: string;
  label: string;
  description: string;
  to: string;
  permission?: string;
  orgTypes: Array<'restaurant' | 'hotel' | 'ngo' | 'community_org'>;
}

export const RESTAURANT_NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'home',
    title: 'Home',
    defaultOpen: true,
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        secondaryLabel: 'Needs Attention & Today’s 3 Priorities',
        to: '/app/dashboard',
        icon: LayoutDashboard,
        permission: 'dashboard:view',
        keywords: ['home', 'priorities', 'moves', 'overview'],
      },
    ],
  },
  {
    id: 'stock',
    title: 'Stock',
    defaultOpen: true,
    items: [
      {
        id: 'batches',
        label: 'Inventory & Batches',
        secondaryLabel: 'FEFO Stock & Expiry Dates',
        to: '/app/batches',
        icon: Boxes,
        permission: 'inventory:view',
        keywords: ['inventory', 'batches', 'stock', 'expiry', 'fefo'],
      },
      {
        id: 'spot-counts',
        label: 'Count Stock',
        secondaryLabel: 'Blind Spot-Count',
        to: '/app/spot-counts',
        icon: ClipboardList,
        permission: 'spot_count:view',
        keywords: ['spot-count', 'audit', 'physical count', 'variance'],
      },
      {
        id: 'ingredients',
        label: 'Ingredients',
        secondaryLabel: 'Catalogue & Min Levels',
        to: '/app/ingredients',
        icon: Apple,
        permission: 'inventory:view',
        keywords: ['items', 'units', 'par level'],
      },
      {
        id: 'stock-movements',
        label: 'Stock Movements',
        secondaryLabel: 'Append-Only Ledger',
        to: '/app/stock-movements',
        icon: ArrowLeftRight,
        permission: 'inventory:view',
        keywords: ['ledger', 'transfers', 'receive', 'adjust'],
      },
      {
        id: 'alerts',
        label: 'Stock Alerts',
        secondaryLabel: 'Low Stock & Recorded Dates',
        to: '/app/alerts',
        icon: AlertTriangle,
        permission: 'inventory:view',
        keywords: ['expiry alerts', 'low stock', 'reminders'],
      },
    ],
  },
  {
    id: 'purchasing',
    title: 'Purchasing',
    items: [
      {
        id: 'purchases',
        label: 'Deliveries & Bills',
        secondaryLabel: 'Purchases, Bill Snap & History',
        to: '/app/purchases',
        icon: Receipt,
        permission: 'purchasing:view',
        keywords: ['bill snap', 'ocr', 'invoice', 'purchase history'],
      },
      {
        id: 'receiving',
        label: 'Check a Delivery',
        secondaryLabel: 'Receiving Check',
        to: '/app/receiving',
        icon: ClipboardCheck,
        permission: 'receiving:view',
        keywords: ['receiving check', 'shortfall', 'discrepancy'],
      },
      {
        id: 'suppliers',
        label: 'Suppliers',
        secondaryLabel: 'Directory, Performance & Credits',
        to: '/app/suppliers',
        icon: Truck,
        permission: 'suppliers:view',
        keywords: ['supplier scorecard', 'performance', 'credit ledger'],
      },
    ],
  },
  {
    id: 'daily-operations',
    title: 'Daily Operations',
    items: [
      {
        id: 'day-close',
        label: 'Close the Day',
        secondaryLabel: 'Day Close',
        to: '/app/day-close',
        icon: Moon,
        permission: 'day_close:view',
        keywords: ['day close', 'sales', 'covers', 'closing'],
      },
      {
        id: 'waste',
        label: 'Waste & Leftovers',
        secondaryLabel: 'Loss & Spoilage Log',
        to: '/app/waste',
        icon: Trash2,
        permission: 'waste:view',
        keywords: ['spoilage', 'plate leftovers', 'overproduction'],
      },
      {
        id: 'prep-planner',
        label: 'Prep Planner',
        secondaryLabel: 'Demand & Leftover Guidance',
        to: '/app/prep-planner',
        icon: CalendarDays,
        permission: 'prep:view',
        keywords: ['preparation', 'forecast', 'festivals'],
      },
    ],
  },
  {
    id: 'food-recovery',
    title: 'Food Recovery',
    defaultOpen: true,
    items: [
      {
        id: 'community',
        label: 'Community Connect',
        secondaryLabel: 'Live Collection Tracker, NGO Requests & Partners',
        to: '/app/community',
        icon: HandHeart,
        permission: 'community:view',
        keywords: ['ngo requests', 'live collection tracker', 'verified partners', 'recovery history'],
      },
      {
        id: 'surplus',
        label: 'Surplus & Pickups',
        secondaryLabel: 'Surplus Router & Leftovers',
        to: '/app/surplus',
        icon: HeartHandshake,
        permission: 'surplus:view',
        keywords: ['surplus router', 'redistribution', 'handover'],
      },
    ],
  },
  {
    id: 'insights',
    title: 'Insights',
    items: [
      {
        id: 'intelligence',
        label: 'Where Money Leaks',
        secondaryLabel: 'Leak Radar & Price Spikes',
        to: '/app/intelligence',
        icon: Radar,
        permission: 'intelligence:view',
        keywords: ['leak radar', 'price spike', 'today 3 priorities'],
      },
      {
        id: 'insights',
        label: 'AI Assistant',
        secondaryLabel: 'Operational Insights & Forecast',
        to: '/app/insights',
        icon: BrainCircuit,
        permission: 'intelligence:view',
        keywords: ['operational insights', 'ask ai', 'forecast'],
      },
      {
        id: 'sustainability',
        label: 'Sustainability Impact',
        secondaryLabel: 'Recovery & Utility Logs',
        to: '/app/sustainability',
        icon: Sprout,
        permission: 'sustainability:view',
        keywords: ['electricity', 'water', 'lpg', 'surplus impact'],
      },
    ],
  },
  {
    id: 'safety',
    title: 'Safety',
    items: [
      {
        id: 'safety',
        label: 'Safety Today',
        secondaryLabel: 'Fridge Temps, Hold Timers, Frying Oil, Binder & Trace a Batch',
        to: '/app/safety',
        icon: ShieldCheck,
        permission: 'safety:view',
        keywords: [
          'cold-room guard',
          'fridge freezer temps',
          'hold-clock',
          'food hold timers',
          'frying oil tracker',
          'compliance documents',
          'batch traceability',
          'trace a batch',
          'try a change',
          'what-if simulator',
        ],
      },
    ],
  },
  {
    id: 'reports',
    title: 'Reports',
    items: [
      {
        id: 'monthly-performance',
        label: 'Monthly Performance',
        secondaryLabel: 'Business P&L & PDF Report',
        to: '/app/reports/monthly',
        icon: BarChart3,
        permission: 'reports:view',
        keywords: ['monthly', 'financial', 'profit', 'loss', 'pdf', 'revenue', 'expenses'],
      },
      {
        id: 'reports',
        label: 'Reports & Exports',
        secondaryLabel: 'CSV & Waste Summaries',
        to: '/app/reports',
        icon: BarChart3,
        permission: 'reports:view',
        keywords: ['csv', 'export', 'valuation', 'waste report'],
      },
    ],
  },
  {
    id: 'administration',
    title: 'Administration',
    items: [
      {
        id: 'organizations',
        label: 'Team & Branches',
        secondaryLabel: 'Staff, Roles & Outlets',
        to: '/app/organizations',
        icon: Users,
        permission: 'staff:view',
        keywords: ['team', 'roles', 'branches', 'organisation'],
      },
      {
        id: 'settings',
        label: 'Settings',
        secondaryLabel: 'Preferences & Audit Logs',
        to: '/app/settings',
        icon: Settings,
        permission: 'settings:view',
        keywords: ['audit logs', 'organisation', 'currency', 'timezone'],
      },
    ],
  },
];

export const NGO_NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'ngo-home',
    label: 'Home',
    secondaryLabel: 'NGO Overview',
    to: '/ngo/dashboard',
    icon: LayoutDashboard,
    keywords: ['overview', 'dashboard'],
  },
  {
    id: 'ngo-available',
    label: 'Food Nearby',
    secondaryLabel: 'Available Surplus Food',
    to: '/ngo/available',
    icon: Utensils,
    keywords: ['surplus', 'discover', 'nearby'],
  },
  {
    id: 'ngo-requests',
    label: 'Requests',
    secondaryLabel: 'My Food Requests',
    to: '/ngo/requests',
    icon: ClipboardList,
    keywords: ['status', 'pending', 'approved'],
  },
  {
    id: 'ngo-pickups',
    label: 'Pickups',
    secondaryLabel: 'Scheduled & Live Tracking',
    to: '/ngo/pickups',
    icon: Truck,
    keywords: ['collection', 'tracking', 'handover'],
  },
  {
    id: 'ngo-history',
    label: 'History',
    secondaryLabel: 'Collections & Distribution Records',
    to: '/ngo/history',
    icon: History,
    keywords: ['distributions', 'completed', 'beneficiaries'],
  },
  {
    id: 'ngo-profile',
    label: 'Profile',
    secondaryLabel: 'Organisation & Service Area',
    to: '/ngo/profile',
    icon: Building2,
    keywords: ['verification', 'hours', 'capacity'],
  },
];

export const QUICK_ACTIONS: QuickActionConfig[] = [
  {
    id: 'new-purchase',
    label: 'Record Delivery / Bill',
    description: 'Create a purchase draft or Bill Snap',
    to: '/app/purchases',
    permission: 'purchasing:create',
    orgTypes: ['restaurant', 'hotel'],
  },
  {
    id: 'new-spot-count',
    label: 'Count Stock',
    description: 'Start a blind physical stock count',
    to: '/app/spot-counts',
    permission: 'spot_count:manage',
    orgTypes: ['restaurant', 'hotel'],
  },
  {
    id: 'new-waste',
    label: 'Record Waste',
    description: 'Log spoilage, expiry, or leftovers',
    to: '/app/waste',
    permission: 'waste:log',
    orgTypes: ['restaurant', 'hotel'],
  },
  {
    id: 'new-day-close',
    label: 'Close the Day',
    description: 'Submit daily sales, covers & leftovers',
    to: '/app/day-close',
    permission: 'day_close:draft',
    orgTypes: ['restaurant', 'hotel'],
  },
  {
    id: 'new-surplus',
    label: 'Publish Surplus Food',
    description: 'Share eligible surplus with verified NGOs',
    to: '/app/community',
    permission: 'community:publish',
    orgTypes: ['restaurant', 'hotel'],
  },
  {
    id: 'ngo-browse',
    label: 'Browse Food Nearby',
    description: 'Discover available restaurant surplus',
    to: '/ngo/available',
    orgTypes: ['ngo', 'community_org'],
  },
  {
    id: 'ngo-dist',
    label: 'Record Distribution',
    description: 'Log completed community meal distribution',
    to: '/ngo/history?tab=distributions',
    orgTypes: ['ngo', 'community_org'],
  },
];

export function resolveBreadcrumb(pathname: string, isNgo: boolean): Array<{ label: string; to?: string }> {
  if (isNgo) {
    if (pathname.startsWith('/ngo/collections/')) {
      return [
        { label: 'Home', to: '/ngo/dashboard' },
        { label: 'Pickups', to: '/ngo/pickups' },
        { label: 'Live Collection Tracking' },
      ];
    }
    if (pathname === '/ngo/notifications') {
      return [{ label: 'Home', to: '/ngo/dashboard' }, { label: 'Notifications' }];
    }
    if (pathname === '/ngo/distributions') {
      return [
        { label: 'Home', to: '/ngo/dashboard' },
        { label: 'History', to: '/ngo/history' },
        { label: 'Distribution Records' },
      ];
    }
    const item = NGO_NAV_ITEMS.find((i) => pathname.startsWith(i.to));
    if (!item || item.to === '/ngo/dashboard') return [{ label: 'Home' }];
    return [{ label: 'Home', to: '/ngo/dashboard' }, { label: item.label }];
  }

  if (pathname.startsWith('/app/community/collections/')) {
    return [
      { label: 'Home', to: '/app/dashboard' },
      { label: 'Food Recovery', to: '/app/community' },
      { label: 'Community Connect', to: '/app/community' },
      { label: 'Live Collection Tracking' },
    ];
  }

  for (const group of RESTAURANT_NAV_GROUPS) {
    for (const item of group.items) {
      if (pathname === item.to || pathname.startsWith(`${item.to}/`)) {
        if (item.to === '/app/dashboard') return [{ label: 'Home' }];
        return [
          { label: 'Home', to: '/app/dashboard' },
          { label: group.title },
          { label: item.label },
        ];
      }
    }
  }

  return [{ label: 'Home', to: '/app/dashboard' }];
}
