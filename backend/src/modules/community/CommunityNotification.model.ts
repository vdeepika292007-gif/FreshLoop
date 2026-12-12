import mongoose, { Document, Schema } from 'mongoose';

export interface ICommunityNotification extends Document {
  organizationId: mongoose.Types.ObjectId;
  type: string;
  title: string;
  message: string;
  relatedType?: string;
  relatedId?: string;
  dedupeKey?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

const CommunityNotificationSchema = new Schema<ICommunityNotification>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    type: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedType: { type: String, trim: true },
    relatedId: { type: String, trim: true },
    dedupeKey: { type: String, trim: true },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

CommunityNotificationSchema.index({ organizationId: 1, createdAt: -1 });
CommunityNotificationSchema.index(
  { organizationId: 1, dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string', $gt: '' } },
  }
);

export const CommunityNotificationModel = mongoose.model<ICommunityNotification>(
  'CommunityNotification',
  CommunityNotificationSchema
);

export async function createUniqueNotification(input: {
  organizationId: mongoose.Types.ObjectId;
  type: string;
  title: string;
  message: string;
  relatedType?: string;
  relatedId?: string;
  dedupeKey?: string;
}) {
  try {
    return await CommunityNotificationModel.create(input);
  } catch (err: any) {
    if (err?.code === 11000) {
      return null; // Duplicate notification prevented
    }
    throw err;
  }
}
