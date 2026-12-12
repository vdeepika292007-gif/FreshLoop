import mongoose, { Document, Schema } from 'mongoose';

export interface ISpotCountItem {
  ingredientId: mongoose.Types.ObjectId;
  ingredientName: string;
  unit: string;
  expectedQty: number;
  countedQty: number | null;
  varianceQty: number | null;
  reason?: string;
}

export interface ISpotCount extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  title: string;
  status: 'draft' | 'submitted' | 'confirmed';
  items: ISpotCountItem[];
  createdBy: mongoose.Types.ObjectId;
  submittedBy?: mongoose.Types.ObjectId;
  submittedAt?: Date;
  confirmedBy?: mongoose.Types.ObjectId;
  confirmedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SpotCountItemSchema = new Schema<ISpotCountItem>(
  {
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient', required: true },
    ingredientName: { type: String, required: true },
    unit: { type: String, required: true },
    expectedQty: { type: Number, required: true, min: 0 },
    countedQty: { type: Number, default: null },
    varianceQty: { type: Number, default: null },
    reason: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const SpotCountSchema = new Schema<ISpotCount>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', index: true },
    title: { type: String, required: true, trim: true },
    status: { type: String, enum: ['draft', 'submitted', 'confirmed'], default: 'draft', required: true, index: true },
    items: { type: [SpotCountItemSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    submittedAt: { type: Date },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    confirmedAt: { type: Date },
  },
  { timestamps: true }
);

SpotCountSchema.index({ organizationId: 1, createdAt: -1 });

export const SpotCountModel = mongoose.model<ISpotCount>('SpotCount', SpotCountSchema);
