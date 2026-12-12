import mongoose, { Document, Schema } from 'mongoose';

export const COMMUNITY_REQUEST_STATUSES = [
  'requested',
  'under_review',
  'approved',
  'rejected',
  'pickup_scheduled',
  'ngo_preparing',
  'en_route',
  'arrived',
  'handover_in_progress',
  'collected',
  'partially_collected',
  'completed',
  'cancelled',
  'expired',
] as const;
export type CommunityRequestStatus = typeof COMMUNITY_REQUEST_STATUSES[number];

export const ACTIVE_COLLECTION_STATUSES: readonly CommunityRequestStatus[] = [
  'requested',
  'under_review',
  'approved',
  'pickup_scheduled',
  'ngo_preparing',
  'en_route',
  'arrived',
  'handover_in_progress',
];

export interface ICommunityRequest extends Document {
  listingId: mongoose.Types.ObjectId;
  restaurantOrgId: mongoose.Types.ObjectId;
  restaurantName: string;
  ngoOrgId: mongoose.Types.ObjectId;
  ngoName: string;
  ngoVerificationStatus: string;
  foodName: string;
  unit: string;
  requestedQuantity: number;
  approvedQuantity?: number;
  collectedQuantity?: number;
  preferredPickupTime: Date;
  scheduledPickupTime?: Date;
  pickupInstructions?: string;
  ngoNotes?: string;
  rejectionReason?: string;
  status: CommunityRequestStatus;
  restaurantHandoverConfirmed: boolean;
  restaurantConfirmedBy?: mongoose.Types.ObjectId;
  restaurantConfirmedAt?: Date;
  ngoReceiptConfirmed: boolean;
  ngoConfirmedBy?: mongoose.Types.ObjectId;
  ngoConfirmedAt?: Date;
  tracking: {
    isLocationSharingActive: boolean;
    locationPermissionState: 'not_requested' | 'granted' | 'denied' | 'unavailable';
    latestLocation?: {
      lat: number;
      lng: number;
      accuracyMeters?: number;
      updatedAt: Date;
    };
    distanceToRestaurantKm?: number | null;
    stoppedAt?: Date;
    stopReason?: string;
  };
  requestedBy: mongoose.Types.ObjectId;
  respondedBy?: mongoose.Types.ObjectId;
  respondedAt?: Date;
  auditTrail: Array<{
    status: CommunityRequestStatus;
    actorId: mongoose.Types.ObjectId;
    actorOrgType: string;
    at: Date;
    note?: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityRequestSchema = new Schema<ICommunityRequest>(
  {
    listingId: { type: Schema.Types.ObjectId, ref: 'CommunityListing', required: true, index: true },
    restaurantOrgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    restaurantName: { type: String, required: true, trim: true },
    ngoOrgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    ngoName: { type: String, required: true, trim: true },
    ngoVerificationStatus: { type: String, required: true },
    foodName: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    requestedQuantity: { type: Number, required: true, min: 0.01 },
    approvedQuantity: { type: Number, min: 0 },
    collectedQuantity: { type: Number, min: 0 },
    preferredPickupTime: { type: Date, required: true },
    scheduledPickupTime: { type: Date },
    pickupInstructions: { type: String, trim: true, default: '' },
    ngoNotes: { type: String, trim: true, default: '' },
    rejectionReason: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: COMMUNITY_REQUEST_STATUSES,
      default: 'requested',
      required: true,
      index: true,
    },
    restaurantHandoverConfirmed: { type: Boolean, default: false },
    restaurantConfirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    restaurantConfirmedAt: { type: Date },
    ngoReceiptConfirmed: { type: Boolean, default: false },
    ngoConfirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    ngoConfirmedAt: { type: Date },
    tracking: {
      isLocationSharingActive: { type: Boolean, default: false },
      locationPermissionState: {
        type: String,
        enum: ['not_requested', 'granted', 'denied', 'unavailable'],
        default: 'not_requested',
      },
      latestLocation: {
        lat: { type: Number },
        lng: { type: Number },
        accuracyMeters: { type: Number },
        updatedAt: { type: Date },
      },
      distanceToRestaurantKm: { type: Number, default: null },
      stoppedAt: { type: Date },
      stopReason: { type: String, trim: true },
    },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    respondedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    respondedAt: { type: Date },
    auditTrail: {
      type: [
        {
          status: { type: String, enum: COMMUNITY_REQUEST_STATUSES },
          actorId: { type: Schema.Types.ObjectId, ref: 'User' },
          actorOrgType: { type: String },
          at: { type: Date, default: Date.now },
          note: { type: String },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

CommunityRequestSchema.index({ restaurantOrgId: 1, status: 1, createdAt: -1 });
CommunityRequestSchema.index({ ngoOrgId: 1, status: 1, createdAt: -1 });

export const CommunityRequestModel = mongoose.model<ICommunityRequest>('CommunityRequest', CommunityRequestSchema);
