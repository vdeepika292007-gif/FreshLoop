export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  createdAt: string;
}

export type UserRole = 'owner' | 'admin' | 'manager' | 'staff' | 'receiving' | 'compliance' | 'viewer';
export type OrganizationType = 'restaurant' | 'hotel' | 'ngo' | 'community_org';
export type VerificationStatus = 'pending_verification' | 'under_review' | 'verified' | 'rejected' | 'suspended';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  organizationType?: OrganizationType;
  verificationStatus?: VerificationStatus;
  timezone: string;
  currency: string;
  settings?: {
    reminderLeadDays?: number;
    allowNegativeStock?: boolean;
  };
  location?: {
    address?: string;
    city?: string;
    serviceAreas?: string[];
    operatingRadiusKm?: number;
    coordinates?: { lat: number; lng: number };
  };
  ngoProfile?: Record<string, any>;
  role: UserRole;
  permissions?: string[];
  createdAt: string;
}

export interface Membership {
  id: string;
  organizationId: string;
  userId: string;
  role: UserRole;
  status: 'active' | 'invited' | 'disabled';
  user?: User;
}

export interface Ingredient {
  id: string;
  organizationId: string;
  name: string;
  category: 'Produce' | 'Dairy' | 'Meat & Poultry' | 'Seafood' | 'Bakery' | 'Dry Goods & Grains' | 'Beverages' | 'Frozen' | 'Other';
  baseUnit: 'kg' | 'g' | 'liters' | 'ml' | 'count' | 'boxes' | 'packs';
  supplier?: string;
  storageNotes?: string;
  defaultUnitCost?: number;
  minStockLevel?: number;
  currentStock: number;
  batchCount: number;
  archivedAt?: string | null;
  createdAt: string;
}

export interface InventoryBatch {
  id: string;
  organizationId: string;
  ingredientId: string;
  ingredient?: {
    id: string;
    name: string;
    category: string;
    baseUnit: string;
  };
  batchNumber: string;
  receivedQuantity: number;
  currentQuantity: number;
  unit: string;
  location: string;
  supplier?: string;
  deliveryReference?: string;
  unitCost?: number;
  receivedAt: string;
  operatorRecordedDate?: string;
  dateLabelType: 'Best Before' | 'Use By' | 'Received Date' | 'Custom Review Date';
  notes?: string;
  status: 'active' | 'depleted' | 'archived';
  createdAt: string;
}

export interface StockMovement {
  id: string;
  organizationId: string;
  batchId?: string;
  ingredientId: string;
  ingredientName?: string;
  batchNumber?: string;
  type: 'receive' | 'use' | 'adjust' | 'waste';
  quantity: number;
  unit: string;
  actorId: string;
  actorName?: string;
  occurredAt: string;
  reason: string;
  reference?: string;
}

export interface WasteEvent {
  id: string;
  organizationId: string;
  batchId?: string;
  batchNumber?: string;
  ingredientId: string;
  ingredientName?: string;
  quantity: number;
  unit: string;
  unitCost?: number;
  estimatedCost?: number;
  reason: 'Spoilage' | 'Preparation Waste' | 'Plate Waste' | 'Overproduction' | 'Damage / Spill' | 'Quality Review' | 'Other';
  notes?: string;
  recordedAt: string;
  actorName?: string;
}

export interface DateAlert {
  batchId: string;
  batchNumber: string;
  ingredientId: string;
  ingredientName: string;
  category: string;
  location: string;
  currentQuantity: number;
  unit: string;
  operatorRecordedDate: string;
  dateLabelType: string;
  daysRemaining: number;
  urgency: 'overdue' | 'due_today' | 'upcoming';
  explanation: string;
}

export interface DashboardMetrics {
  totalActiveBatches: number;
  totalIngredients: number;
  recentMovementsCount: number;
  totalWasteRecorded30Days: {
    unit: string;
    quantity: number;
  }[];
  reviewRemindersCount: number;
  wasteByCategory: {
    category: string;
    totalQuantity: number;
    unit: string;
    count: number;
  }[];
  recentMovements: StockMovement[];
  recentWasteEvents: WasteEvent[];
}

export interface AdvisoryInsight {
  id: string;
  title: string;
  category: 'waste_pattern' | 'stock_velocity' | 'reminder_advisory' | 'general';
  summary: string;
  evidence: {
    label: string;
    value: string | number;
    context: string;
  }[];
  dataWindow: {
    startDate: string;
    endDate: string;
    recordsAnalyzed: number;
  };
  limitations: string[];
  modelVersion: string;
  createdAt: string;
  humanReviewRequired: true;
}
