import mongoose, { Document, Schema } from 'mongoose';

export const DATE_LABEL_TYPES = [
  'Expiry Date',
  'Use By',
  'Best Before',
  'Internal Review Date',
  'Received Date',
  'Custom Review Date',
] as const;

export type DateLabelType = typeof DATE_LABEL_TYPES[number];

export interface IInventoryBatch extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  ingredientId: mongoose.Types.ObjectId;
  batchNumber: string;
  receivedQuantity: number;
  currentQuantity: number;
  unit: string;
  location: string;
  supplier?: string;
  deliveryReference?: string;
  unitCost?: number;
  receivedAt: Date;
  operatorRecordedDate?: Date;
  dateLabelType: DateLabelType;
  notes?: string;
  status: 'active' | 'depleted' | 'archived';
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryBatchSchema = new Schema<IInventoryBatch>(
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
    ingredientId: {
      type: Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
      index: true,
    },
    batchNumber: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    receivedQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    currentQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unit: {
      type: String,
      required: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      default: 'Main Storage',
    },
    supplier: {
      type: String,
      trim: true,
      default: '',
    },
    deliveryReference: {
      type: String,
      trim: true,
      default: '',
    },
    unitCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    receivedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    operatorRecordedDate: {
      type: Date,
      index: true,
    },
    dateLabelType: {
      type: String,
      enum: DATE_LABEL_TYPES,
      default: 'Use By',
      required: true,
    },
    notes: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['active', 'depleted', 'archived'],
      default: 'active',
      index: true,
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

// Compound indexes for high-frequency queries
InventoryBatchSchema.index({ organizationId: 1, status: 1, operatorRecordedDate: 1 });
InventoryBatchSchema.index({ organizationId: 1, ingredientId: 1, status: 1 });
InventoryBatchSchema.index({ organizationId: 1, batchNumber: 1 });

export const InventoryBatchModel = mongoose.model<IInventoryBatch>('InventoryBatch', InventoryBatchSchema);
