import mongoose, { Document, Schema } from 'mongoose';

export const RESOLUTION_STATUSES = ['open', 'acknowledged', 'credit_requested', 'resolved'] as const;
export type ResolutionStatus = typeof RESOLUTION_STATUSES[number];

export interface IReceivingCheckItem {
  ingredientId?: mongoose.Types.ObjectId;
  itemName: string;
  billedQty: number;
  receivedQty: number;
  unit: string;
  discrepancyQty: number; // receivedQty - billedQty
  damagedQty: number;
  qualityIssue?: string;
  notes?: string;
}

export interface IReceivingCheck extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  purchaseId?: mongoose.Types.ObjectId;
  supplierId?: mongoose.Types.ObjectId;
  supplierName: string;
  invoiceNumber?: string;
  checkedBy: mongoose.Types.ObjectId;
  checkedAt: Date;
  items: IReceivingCheckItem[];
  photoDocumentId?: mongoose.Types.ObjectId;
  hasDiscrepancy: boolean;
  resolutionStatus: ResolutionStatus;
  resolutionNotes?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ReceivingCheckItemSchema = new Schema<IReceivingCheckItem>(
  {
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient' },
    itemName: { type: String, required: true, trim: true },
    billedQty: { type: Number, required: true, min: 0 },
    receivedQty: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, trim: true },
    discrepancyQty: { type: Number, required: true },
    damagedQty: { type: Number, default: 0, min: 0 },
    qualityIssue: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const ReceivingCheckSchema = new Schema<IReceivingCheck>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', index: true },
    purchaseId: { type: Schema.Types.ObjectId, ref: 'Purchase', index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', index: true },
    supplierName: { type: String, required: true, trim: true },
    invoiceNumber: { type: String, trim: true, default: '' },
    checkedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    checkedAt: { type: Date, default: Date.now, index: true },
    items: { type: [ReceivingCheckItemSchema], default: [] },
    photoDocumentId: { type: Schema.Types.ObjectId, ref: 'Document' },
    hasDiscrepancy: { type: Boolean, default: false, index: true },
    resolutionStatus: {
      type: String,
      enum: RESOLUTION_STATUSES,
      default: 'open',
      required: true,
      index: true,
    },
    resolutionNotes: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

ReceivingCheckSchema.index({ organizationId: 1, checkedAt: -1 });
ReceivingCheckSchema.index({ organizationId: 1, supplierId: 1, hasDiscrepancy: 1 });

export const ReceivingCheckModel = mongoose.model<IReceivingCheck>('ReceivingCheck', ReceivingCheckSchema);
