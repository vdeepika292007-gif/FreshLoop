import mongoose, { Document, Schema } from 'mongoose';

export interface ICommunityDistribution extends Document {
  ngoOrgId: mongoose.Types.ObjectId;
  requestId: mongoose.Types.ObjectId;
  listingId: mongoose.Types.ObjectId;
  foodName: string;
  quantityDistributed: number;
  unit: string;
  distributedAt: Date;
  distributionMethod: string;
  beneficiaryCount?: number;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityDistributionSchema = new Schema<ICommunityDistribution>(
  {
    ngoOrgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    requestId: { type: Schema.Types.ObjectId, ref: 'CommunityRequest', required: true, index: true },
    listingId: { type: Schema.Types.ObjectId, ref: 'CommunityListing', required: true },
    foodName: { type: String, required: true, trim: true },
    quantityDistributed: { type: Number, required: true, min: 0.01 },
    unit: { type: String, required: true, trim: true },
    distributedAt: { type: Date, required: true, default: Date.now },
    distributionMethod: { type: String, required: true, trim: true },
    beneficiaryCount: { type: Number, min: 1 },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

CommunityDistributionSchema.index({ ngoOrgId: 1, distributedAt: -1 });

export const CommunityDistributionModel = mongoose.model<ICommunityDistribution>(
  'CommunityDistribution',
  CommunityDistributionSchema
);
