import mongoose, { Document, Schema } from 'mongoose';

export interface ILeftover extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  itemName: string;
  quantity: number;
  unit: string;
  preparedAt?: Date;
  storageInfo?: string;
  reviewStatus: 'pending_review' | 'approved_for_reuse' | 'routed_to_surplus' | 'discarded';
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const LeftoverSchema = new Schema<ILeftover>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.01 },
    unit: { type: String, required: true, trim: true },
    preparedAt: { type: Date },
    storageInfo: { type: String, trim: true, default: '' },
    reviewStatus: {
      type: String,
      enum: ['pending_review', 'approved_for_reuse', 'routed_to_surplus', 'discarded'],
      default: 'pending_review',
      required: true,
    },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

LeftoverSchema.index({ organizationId: 1, createdAt: -1 });

export const LeftoverModel = mongoose.model<ILeftover>('Leftover', LeftoverSchema);
