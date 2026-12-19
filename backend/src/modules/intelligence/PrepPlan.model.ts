import mongoose, { Document, Schema } from 'mongoose';

export interface IPrepMenuItem extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  category: string;
  unit: string;
  defaultExpectedQty: number;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PrepMenuItemSchema = new Schema<IPrepMenuItem>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: 'Main' },
    unit: { type: String, trim: true, default: 'portions' },
    defaultExpectedQty: { type: Number, min: 0, default: 10 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

PrepMenuItemSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export const PrepMenuItemModel = mongoose.model<IPrepMenuItem>('PrepMenuItem', PrepMenuItemSchema);

export interface IPrepPlanDish {
  dishName: string;
  unit: string;
  lowEstimate: number;
  expectedEstimate: number;
  highEstimate: number;
  adjustedQty: number;
  source: 'calculated_estimate' | 'menu_item' | 'operator_edited';
  confidence: 'high' | 'medium' | 'low';
}

export interface IPrepPlan extends Document {
  organizationId: mongoose.Types.ObjectId;
  targetDate: string;
  festivalMultiplier: number;
  expectedCoversOverride?: number;
  notes?: string;
  status: 'draft' | 'approved';
  dishes: IPrepPlanDish[];
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PrepPlanSchema = new Schema<IPrepPlan>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    targetDate: { type: String, required: true, trim: true },
    festivalMultiplier: { type: Number, default: 1.0 },
    expectedCoversOverride: { type: Number },
    notes: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['draft', 'approved'], default: 'draft' },
    dishes: [
      {
        dishName: { type: String, required: true, trim: true },
        unit: { type: String, default: 'portions' },
        lowEstimate: { type: Number, default: 0 },
        expectedEstimate: { type: Number, default: 0 },
        highEstimate: { type: Number, default: 0 },
        adjustedQty: { type: Number, required: true, min: 0 },
        source: {
          type: String,
          enum: ['calculated_estimate', 'menu_item', 'operator_edited'],
          default: 'calculated_estimate',
        },
        confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'low' },
      },
    ],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

PrepPlanSchema.index({ organizationId: 1, targetDate: 1 });

export const PrepPlanModel = mongoose.model<IPrepPlan>('PrepPlan', PrepPlanSchema);
