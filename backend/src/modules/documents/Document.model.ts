import mongoose, { Document, Schema } from 'mongoose';

export const DOCUMENT_TYPES = ['invoice', 'waste_photo', 'licence', 'checklist', 'other'] as const;
export type DocumentType = typeof DOCUMENT_TYPES[number];

export interface IDocumentRecord extends Document {
  organizationId: mongoose.Types.ObjectId;
  type: DocumentType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  sha256: string;
  relatedType?: string;
  relatedId?: string;
  uploadedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DocumentSchema = new Schema<IDocumentRecord>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: DOCUMENT_TYPES,
      default: 'other',
      required: true,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
    },
    sha256: {
      type: String,
      required: true,
      index: true,
    },
    relatedType: {
      type: String,
      trim: true,
    },
    relatedId: {
      type: String,
      trim: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

DocumentSchema.index({ organizationId: 1, type: 1, createdAt: -1 });

export const DocumentModel = mongoose.model<IDocumentRecord>('Document', DocumentSchema);
