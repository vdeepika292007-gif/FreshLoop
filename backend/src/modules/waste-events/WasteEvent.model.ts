import mongoose, { Document, Schema } from 'mongoose';

export const WASTE_REASONS = [
  'Spoilage',
  'Expiry',
  'Preparation Waste',
  'Overproduction',
  'Plate Leftovers',
  'Damaged Delivery',
  'Plate Waste',
  'Damage / Spill',
  'Quality Review',
  'Other',
] as const;

export type WasteReason = typeof WASTE_REASONS[number];

export interface IWasteEvent extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  ingredientId: mongoose.Types.ObjectId;
  quantity: number;
  unit: string;
  unitCost?: number;
  estimatedCost?: number;
  reason: WasteReason;
  photoDocumentId?: mongoose.Types.ObjectId;
  notes?: string;
  recordedAt: Date;
  actorId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const WasteEventSchema = new Schema<IWasteEvent>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      index: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryBatch',
      index: true,
    },
    ingredientId: {
      type: Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.0001,
    },
    unit: {
      type: String,
      required: true,
    },
    unitCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    estimatedCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    reason: {
      type: String,
      enum: WASTE_REASONS,
      required: true,
      index: true,
    },
    notes: {
      type: String,
      default: '',
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for report generation and period queries
WasteEventSchema.index({ organizationId: 1, recordedAt: -1 });
WasteEventSchema.index({ organizationId: 1, reason: 1, recordedAt: -1 });
WasteEventSchema.index({ organizationId: 1, ingredientId: 1, recordedAt: -1 });

export const WasteEventModel = mongoose.model<IWasteEvent>('WasteEvent', WasteEventSchema);
