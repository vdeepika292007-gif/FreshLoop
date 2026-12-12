import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplierCredit extends Document {
  organizationId: mongoose.Types.ObjectId;
  supplierId?: mongoose.Types.ObjectId;
  supplierName: string;
  receivingCheckId?: mongoose.Types.ObjectId;
  purchaseId?: mongoose.Types.ObjectId;
  amount: number;
  reason: string;
  status: 'requested' | 'approved' | 'settled' | 'rejected';
  reference?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SupplierCreditSchema = new Schema<ISupplierCredit>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', index: true },
    supplierName: { type: String, required: true, trim: true },
    receivingCheckId: { type: Schema.Types.ObjectId, ref: 'ReceivingCheck' },
    purchaseId: { type: Schema.Types.ObjectId, ref: 'Purchase' },
    amount: { type: Number, required: true, min: 0.01 },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['requested', 'approved', 'settled', 'rejected'],
      default: 'requested',
      required: true,
    },
    reference: { type: String, trim: true, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

SupplierCreditSchema.index({ organizationId: 1, supplierId: 1, createdAt: -1 });

export const SupplierCreditModel = mongoose.model<ISupplierCredit>('SupplierCredit', SupplierCreditSchema);
