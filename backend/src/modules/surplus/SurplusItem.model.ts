import mongoose, { Document, Schema } from 'mongoose';

export const SURPLUS_STATUSES = ['listed', 'under_review', 'offered', 'collected', 'closed'] as const;
export type SurplusStatus = typeof SURPLUS_STATUSES[number];

export const SURPLUS_DISPOSITIONS = [
  'prevent_future_overproduction',
  'discounted_sale',
  'community_redistribution',
  'organic_recovery',
  'disposal',
] as const;
export type SurplusDisposition = typeof SURPLUS_DISPOSITIONS[number];

export const VALID_SURPLUS_TRANSITIONS: Record<SurplusStatus, readonly SurplusStatus[]> = {
  listed: ['under_review', 'closed'],
  under_review: ['offered', 'closed'],
  offered: ['collected', 'closed'],
  collected: ['closed'],
  closed: [],
};

export interface ISurplusItem extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  itemName: string;
  description?: string;
  quantity: number;
  unit: string;
  source: string;
  preparedAt?: Date;
  availableUntil?: Date;
  storageInfo?: string;
  dietaryType?: 'veg' | 'non_veg' | 'vegan' | 'mixed';
  allergens?: string;
  packaging?: string;
  pickupInstructions?: string;
  qualityNotes?: string;
  disposition: SurplusDisposition;
  status: SurplusStatus;
  partnerId?: mongoose.Types.ObjectId;
  partnerName?: string;
  reviewChecklist: {
    storageVerified: boolean;
    packagingIntact: boolean;
    operatorApproved: boolean;
  };
  collectionDetails?: string;
  handoverNotes?: string;
  responsibleUserId: mongoose.Types.ObjectId;
  auditHistory: Array<{
    status: SurplusStatus;
    actorId: mongoose.Types.ObjectId;
    at: Date;
    note?: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const SurplusItemSchema = new Schema<ISurplusItem>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    itemName: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: 0.01 },
    unit: { type: String, required: true, trim: true },
    source: { type: String, trim: true, default: 'Kitchen Prep' },
    preparedAt: { type: Date },
    availableUntil: { type: Date },
    storageInfo: { type: String, trim: true, default: '' },
    dietaryType: { type: String, enum: ['veg', 'non_veg', 'vegan', 'mixed'], default: 'veg' },
    allergens: { type: String, trim: true, default: '' },
    packaging: { type: String, trim: true, default: '' },
    pickupInstructions: { type: String, trim: true, default: '' },
    qualityNotes: { type: String, trim: true, default: '' },
    disposition: { type: String, enum: SURPLUS_DISPOSITIONS, default: 'community_redistribution', required: true },
    status: { type: String, enum: SURPLUS_STATUSES, default: 'listed', required: true, index: true },
    partnerId: { type: Schema.Types.ObjectId, ref: 'CommunityPartner' },
    partnerName: { type: String, trim: true, default: '' },
    reviewChecklist: {
      storageVerified: { type: Boolean, default: false },
      packagingIntact: { type: Boolean, default: false },
      operatorApproved: { type: Boolean, default: false },
    },
    collectionDetails: { type: String, trim: true, default: '' },
    handoverNotes: { type: String, trim: true, default: '' },
    responsibleUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    auditHistory: {
      type: [
        {
          status: { type: String, enum: SURPLUS_STATUSES },
          actorId: { type: Schema.Types.ObjectId, ref: 'User' },
          at: { type: Date, default: Date.now },
          note: { type: String },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

SurplusItemSchema.index({ organizationId: 1, createdAt: -1 });

export const SurplusItemModel = mongoose.model<ISurplusItem>('SurplusItem', SurplusItemSchema);
