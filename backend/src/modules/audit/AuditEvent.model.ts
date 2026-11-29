import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditEvent extends Document {
  organizationId?: mongoose.Types.ObjectId;
  actorId?: mongoose.Types.ObjectId;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const AuditEventSchema = new Schema<IAuditEvent>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      required: true,
      index: true,
    },
    entityId: {
      type: String,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
    },
    userAgent: {
      type: String,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

AuditEventSchema.index({ organizationId: 1, createdAt: -1 });

export const AuditEventModel = mongoose.model<IAuditEvent>('AuditEvent', AuditEventSchema);

export async function logAuditEvent(params: {
  organizationId?: mongoose.Types.ObjectId | string;
  actorId?: mongoose.Types.ObjectId | string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}) {
  try {
    await AuditEventModel.create({
      ...params,
      organizationId: params.organizationId ? new mongoose.Types.ObjectId(params.organizationId) : undefined,
      actorId: params.actorId ? new mongoose.Types.ObjectId(params.actorId) : undefined,
    });
  } catch (err) {
    console.error('[AuditEvent] Failed to write audit event:', err);
  }
}
