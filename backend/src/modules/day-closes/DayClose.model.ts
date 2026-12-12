import mongoose, { Document, Schema } from 'mongoose';

export interface IDayClose extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  closeDate: string; // YYYY-MM-DD
  salesTotal: number;
  coversCount?: number;
  importantLeftovers: string;
  majorWasteEvents: string;
  operationalExceptions: string;
  notes: string;
  status: 'draft' | 'submitted';
  createdBy: mongoose.Types.ObjectId;
  submittedBy?: mongoose.Types.ObjectId;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DayCloseSchema = new Schema<IDayClose>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    closeDate: { type: String, required: true, trim: true }, // YYYY-MM-DD
    salesTotal: { type: Number, required: true, min: 0, default: 0 },
    coversCount: { type: Number, min: 0 },
    importantLeftovers: { type: String, trim: true, default: '' },
    majorWasteEvents: { type: String, trim: true, default: '' },
    operationalExceptions: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['draft', 'submitted'], default: 'draft', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    submittedAt: { type: Date },
  },
  { timestamps: true }
);

// One record per organization, branch, and date
DayCloseSchema.index({ organizationId: 1, branchId: 1, closeDate: 1 }, { unique: true });

export const DayCloseModel = mongoose.model<IDayClose>('DayClose', DayCloseSchema);
