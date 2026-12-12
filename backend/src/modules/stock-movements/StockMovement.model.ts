import mongoose, { Document, Schema } from 'mongoose';

export const MOVEMENT_TYPES = ['receive', 'use', 'adjust', 'waste', 'transfer', 'return'] as const;
export type MovementType = typeof MOVEMENT_TYPES[number];

export interface IStockMovement extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  toBranchId?: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  ingredientId: mongoose.Types.ObjectId;
  type: MovementType;
  quantity: number; // Positive quantity moved/used/adjusted
  unit: string;
  actorId: mongoose.Types.ObjectId;
  occurredAt: Date;
  reason: string;
  reference?: string;
  source?: 'manual' | 'system' | 'external_pos';
  idempotencyKey?: string;
  refType?: string;
  refId?: string;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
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
    toBranchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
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
    type: {
      type: String,
      enum: MOVEMENT_TYPES,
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
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    reference: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      enum: ['manual', 'system', 'external_pos'],
      default: 'manual',
    },
    idempotencyKey: {
      type: String,
      trim: true,
    },
    refType: {
      type: String,
      trim: true,
    },
    refId: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

StockMovementSchema.index({ organizationId: 1, occurredAt: -1 });
StockMovementSchema.index({ organizationId: 1, ingredientId: 1, occurredAt: -1 });
StockMovementSchema.index({ organizationId: 1, batchId: 1, occurredAt: -1 });
StockMovementSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string', $gt: '' } },
  }
);

export const StockMovementModel = mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);
