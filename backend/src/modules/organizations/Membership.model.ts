import mongoose, { Document, Schema } from 'mongoose';

import { USER_ROLES, UserRole } from '../../config/permissions.js';

export type { UserRole };

export interface IMembership extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: UserRole;
  status: 'active' | 'invited' | 'disabled';
  createdAt: Date;
  updatedAt: Date;
}

const MembershipSchema = new Schema<IMembership>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'staff',
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'invited', 'disabled'],
      default: 'active',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Enforce unique user per organization
MembershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });

export const MembershipModel = mongoose.model<IMembership>('Membership', MembershipSchema);
