import mongoose, { Document, Schema } from 'mongoose';

export const COMMUNITY_LISTING_STATUSES = [
  'draft',
  'published',
  'partially_allocated',
  'allocated',
  'completed',
  'expired',
  'cancelled',
] as const;
export type CommunityListingStatus = typeof COMMUNITY_LISTING_STATUSES[number];

export interface ICommunityListing extends Document {
  organizationId: mongoose.Types.ObjectId;
  organizationName: string;
  branchId?: mongoose.Types.ObjectId;
  foodName: string;
  foodCategory: string;
  description: string;
  quantityAvailable: number;
  quantityRemaining: number;
  unit: string;
  estimatedServings?: number;
  preparedAt: Date;
  availableUntil: Date;
  pickupLocation: {
    address: string;
    city: string;
    area?: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  photoDocumentIds: mongoose.Types.ObjectId[];
  storageInfo: string;
  handlingInfo: string;
  collectionInstructions: string;
  contactPerson: string;
  specialRequirements?: string;
  dietaryType?: 'veg' | 'non_veg' | 'vegan' | 'mixed';
  allergens?: string;
  packaging?: string;
  qualityNotes?: string;
  operatorReviewed: boolean;
  notifiedNgosCount?: number;
  status: CommunityListingStatus;
  publishedAt?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityListingSchema = new Schema<ICommunityListing>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    organizationName: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    foodName: { type: String, required: true, trim: true },
    foodCategory: { type: String, required: true, trim: true, index: true },
    description: { type: String, trim: true, default: '' },
    quantityAvailable: { type: Number, required: true, min: 0.01 },
    quantityRemaining: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, trim: true },
    estimatedServings: { type: Number, min: 1 },
    preparedAt: { type: Date, required: true },
    availableUntil: { type: Date, required: true, index: true },
    pickupLocation: {
      address: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true, index: true },
      area: { type: String, trim: true, default: '' },
      coordinates: {
        lat: { type: Number },
        lng: { type: Number },
      },
    },
    photoDocumentIds: { type: [Schema.Types.ObjectId], ref: 'Document', default: [] },
    storageInfo: { type: String, required: true, trim: true },
    handlingInfo: { type: String, trim: true, default: '' },
    collectionInstructions: { type: String, trim: true, default: '' },
    contactPerson: { type: String, required: true, trim: true },
    specialRequirements: { type: String, trim: true, default: '' },
    dietaryType: { type: String, enum: ['veg', 'non_veg', 'vegan', 'mixed'], default: 'veg' },
    allergens: { type: String, trim: true, default: '' },
    packaging: { type: String, trim: true, default: '' },
    qualityNotes: { type: String, trim: true, default: '' },
    operatorReviewed: { type: Boolean, default: false, required: true },
    notifiedNgosCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: COMMUNITY_LISTING_STATUSES,
      default: 'draft',
      required: true,
      index: true,
    },
    publishedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

CommunityListingSchema.index({ status: 1, availableUntil: 1, 'pickupLocation.city': 1 });

export const CommunityListingModel = mongoose.model<ICommunityListing>('CommunityListing', CommunityListingSchema);
