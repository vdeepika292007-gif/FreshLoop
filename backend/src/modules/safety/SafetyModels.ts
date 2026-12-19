import mongoose, { Document, Schema } from 'mongoose';

export interface IEquipment extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  name: string;
  equipmentType: 'chiller' | 'freezer' | 'cold_room' | 'hot_hold' | 'other';
  minTempC: number;
  maxTempC: number;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
}

const EquipmentSchema = new Schema<IEquipment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    name: { type: String, required: true, trim: true },
    equipmentType: { type: String, enum: ['chiller', 'freezer', 'cold_room', 'hot_hold', 'other'], default: 'chiller' },
    minTempC: { type: Number, required: true },
    maxTempC: { type: Number, required: true },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const EquipmentModel = mongoose.model<IEquipment>('Equipment', EquipmentSchema);

export interface ITemperatureLog extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  equipmentId: mongoose.Types.ObjectId;
  equipmentName: string;
  tempC: number;
  isBreach: boolean;
  recordedAt: Date;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
}

const TemperatureLogSchema = new Schema<ITemperatureLog>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', index: true },
    equipmentId: { type: Schema.Types.ObjectId, ref: 'Equipment', required: true, index: true },
    equipmentName: { type: String, required: true },
    tempC: { type: Number, required: true },
    isBreach: { type: Boolean, default: false, index: true },
    recordedAt: { type: Date, default: Date.now, index: true },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const TemperatureLogModel = mongoose.model<ITemperatureLog>('TemperatureLog', TemperatureLogSchema);

export interface IHoldTimer extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  itemName: string;
  durationMinutes: number;
  startedAt: Date;
  expiresAt: Date;
  status: 'active' | 'completed' | 'discarded';
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
}

const HoldTimerSchema = new Schema<IHoldTimer>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', index: true },
    itemName: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: ['active', 'completed', 'discarded'], default: 'active' },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const HoldTimerModel = mongoose.model<IHoldTimer>('HoldTimer', HoldTimerSchema);

export interface IOilLog extends Document {
  organizationId: mongoose.Types.ObjectId;
  fryerName: string;
  actionType: 'usage' | 'inspection' | 'test_reading' | 'replacement' | 'disposal';
  readingValue?: string;
  notes?: string;
  recordedAt: Date;
  recordedBy: mongoose.Types.ObjectId;
}

const OilLogSchema = new Schema<IOilLog>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    fryerName: { type: String, required: true, trim: true },
    actionType: { type: String, enum: ['usage', 'inspection', 'test_reading', 'replacement', 'disposal'], required: true },
    readingValue: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    recordedAt: { type: Date, default: Date.now, index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const OilLogModel = mongoose.model<IOilLog>('OilLog', OilLogSchema);

export interface IComplianceDoc extends Document {
  organizationId: mongoose.Types.ObjectId;
  category: 'Licence' | 'Cleaning Record' | 'Hygiene Record' | 'Temperature Record' | 'Pest Control' | 'Training Record' | 'Checklist';
  title: string;
  documentId?: mongoose.Types.ObjectId;
  expiryDate?: Date;
  notes?: string;
  uploadedBy: mongoose.Types.ObjectId;
}

const ComplianceDocSchema = new Schema<IComplianceDoc>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    category: {
      type: String,
      enum: ['Licence', 'Cleaning Record', 'Hygiene Record', 'Temperature Record', 'Pest Control', 'Training Record', 'Checklist'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    documentId: { type: Schema.Types.ObjectId, ref: 'Document' },
    expiryDate: { type: Date },
    notes: { type: String, trim: true, default: '' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const ComplianceDocModel = mongoose.model<IComplianceDoc>('ComplianceDoc', ComplianceDocSchema);
