import mongoose, { Document, Schema } from 'mongoose';

export interface IOrganization extends Document {
  name: string;
  slug: string;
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
    timezone: {
      type: String,
      default: 'UTC',
    },
    currency: {
      type: String,
      default: 'USD',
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
