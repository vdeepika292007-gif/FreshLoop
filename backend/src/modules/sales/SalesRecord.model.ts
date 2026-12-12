import mongoose, { Document, Schema } from 'mongoose';

export interface ISalesRecord extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  saleDate: string; // YYYY-MM-DD
  dishName: string;
  recipeId?: mongoose.Types.ObjectId;
  quantitySold: number;
  revenue: number;
  source: 'csv' | 'manual' | 'external_pos';
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SalesRecordSchema = new Schema<ISalesRecord>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', index: true },
    saleDate: { type: String, required: true, trim: true, index: true },
    dishName: { type: String, required: true, trim: true },
    recipeId: { type: Schema.Types.ObjectId, ref: 'Recipe' },
    quantitySold: { type: Number, required: true, min: 0 },
    revenue: { type: Number, required: true, min: 0, default: 0 },
    source: { type: String, enum: ['csv', 'manual', 'external_pos'], default: 'manual' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

SalesRecordSchema.index({ organizationId: 1, saleDate: -1 });
SalesRecordSchema.index({ organizationId: 1, dishName: 1, saleDate: -1 });

export const SalesRecordModel = mongoose.model<ISalesRecord>('SalesRecord', SalesRecordSchema);
