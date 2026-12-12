import mongoose, { Document, Schema } from 'mongoose';

export const ORGANIZATION_TYPES = ['restaurant', 'hotel', 'ngo', 'community_org'] as const;
export type OrganizationType = typeof ORGANIZATION_TYPES[number];

export const VERIFICATION_STATUSES = [
  'pending_verification',
  'under_review',
  'verified',
  'rejected',
  'suspended',
] as const;
export type VerificationStatus = typeof VERIFICATION_STATUSES[number];

export interface IOrganization extends Document {
  name: string;
  slug: string;
  organizationType: OrganizationType;
  verificationStatus: VerificationStatus;
  verificationNotes?: string;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  timezone: string;
  currency: string;
  settings: {
    reminderLeadDays: number;
    allowNegativeStock: boolean;
  };
  businessProfile?: {
    cuisineType?: string;
    address?: string;
    phone?: string;
  };
  location?: {
    address?: string;
    city?: string;
    serviceAreas?: string[];
    operatingRadiusKm?: number;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  ngoProfile?: {
    orgSubType?: string;
    registrationNumber?: string;
    contactPerson?: string;
    officialEmail?: string;
    phone?: string;
    acceptedFoodCategories?: string[];
    collectionCapacityKg?: number;
    operatingHours?: string;
    pickupAvailability?: string;
    supportingDocIds?: mongoose.Types.ObjectId[];
  };
  notificationPrefs?: {
    enableLowStockAlerts: boolean;
    enableDateAlerts: boolean;
    enableUnusualConsumptionAlerts: boolean;
    emailDigestEnabled: boolean;
    unusualConsumptionMultiplier: number;
  };
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    organizationType: {
      type: String,
      enum: ORGANIZATION_TYPES,
      default: 'restaurant',
      required: true,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'verified',
      required: true,
      index: true,
    },
    verificationNotes: { type: String, trim: true, default: '' },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    currency: {
      type: String,
      default: 'INR',
    },
    settings: {
      reminderLeadDays: {
        type: Number,
        default: 3,
        min: 1,
        max: 30,
      },
      allowNegativeStock: {
        type: Boolean,
        default: false,
      },
    },
    businessProfile: {
      cuisineType: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },
    location: {
      address: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      serviceAreas: { type: [String], default: [] },
      operatingRadiusKm: { type: Number, min: 1, max: 500, default: 15 },
      coordinates: {
        lat: { type: Number },
        lng: { type: Number },
      },
    },
    ngoProfile: {
      orgSubType: { type: String, trim: true, default: '' },
      registrationNumber: { type: String, trim: true, default: '' },
      contactPerson: { type: String, trim: true, default: '' },
      officialEmail: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
      acceptedFoodCategories: { type: [String], default: [] },
      collectionCapacityKg: { type: Number, min: 0, default: 50 },
      operatingHours: { type: String, trim: true, default: '' },
      pickupAvailability: { type: String, trim: true, default: '' },
      supportingDocIds: { type: [Schema.Types.ObjectId], ref: 'Document', default: [] },
    },
    notificationPrefs: {
      enableLowStockAlerts: { type: Boolean, default: true },
      enableDateAlerts: { type: Boolean, default: true },
      enableUnusualConsumptionAlerts: { type: Boolean, default: true },
      emailDigestEnabled: { type: Boolean, default: false },
      unusualConsumptionMultiplier: { type: Number, default: 2.0, min: 1.2, max: 10 },
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export const OrganizationModel = mongoose.model<IOrganization>('Organization', OrganizationSchema);
