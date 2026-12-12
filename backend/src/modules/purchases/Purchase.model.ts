import mongoose, { Document, Schema } from 'mongoose';

export const PURCHASE_STATUSES = ['draft', 'confirming', 'confirmed', 'void'] as const;
export type PurchaseStatus = typeof PURCHASE_STATUSES[number];

export interface IPurchaseLineItem {
  rawName: string;
  ingredientId?: mongoose.Types.ObjectId;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
  taxAmount: number;
  batchId?: mongoose.Types.ObjectId;
}

export interface IPurchase extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  supplierId?: mongoose.Types.ObjectId;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: Date;
  documentId?: mongoose.Types.ObjectId;
  lineItems: IPurchaseLineItem[];
  subtotal: number;
  taxTotal: number;
  total: number;
  status: PurchaseStatus;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  confirmedBy?: mongoose.Types.ObjectId;
  confirmedAt?: Date;
  voidedBy?: mongoose.Types.ObjectId;
  voidedAt?: Date;
  voidReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseLineItemSchema = new Schema<IPurchaseLineItem>(
  {
    rawName: { type: String, required: true, trim: true },
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient' },
    quantity: { type: Number, required: true, min: 0.0001 },
    unit: { type: String, required: true, trim: true },
    rate: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    batchId: { type: Schema.Types.ObjectId, ref: 'InventoryBatch' },
  },
  { _id: false }
);

const PurchaseSchema = new Schema<IPurchase>(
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
    supplierId: {
      type: Schema.Types.ObjectId,
      ref: 'Supplier',
      index: true,
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },
    invoiceDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'Document',
    },
    lineItems: {
      type: [PurchaseLineItemSchema],
      default: [],
    },
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    taxTotal: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: PURCHASE_STATUSES,
      default: 'draft',
      required: true,
      index: true,
    },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    confirmedAt: { type: Date },
    voidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    voidedAt: { type: Date },
    voidReason: { type: String, trim: true },
  },
  { timestamps: true }
);

PurchaseSchema.index({ organizationId: 1, invoiceDate: -1 });
PurchaseSchema.index({ organizationId: 1, supplierId: 1, invoiceNumber: 1 });

export const PurchaseModel = mongoose.model<IPurchase>('Purchase', PurchaseSchema);
