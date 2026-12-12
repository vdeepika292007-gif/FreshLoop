import mongoose, { Document, Schema } from 'mongoose';

export interface IUtilityLog extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  logDate: string; // YYYY-MM-DD
  electricityKwh: number;
  waterLiters: number;
  lpgKg: number;
  coversServed?: number;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const UtilityLogSchema = new Schema<IUtilityLog>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    logDate: { type: String, required: true, trim: true },
    electricityKwh: { type: Number, default: 0, min: 0 },
    waterLiters: { type: Number, default: 0, min: 0 },
    lpgKg: { type: Number, default: 0, min: 0 },
    coversServed: { type: Number, min: 0 },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

UtilityLogSchema.index({ organizationId: 1, logDate: -1 });

export const UtilityLogModel = mongoose.model<IUtilityLog>('UtilityLog', UtilityLogSchema);
