import mongoose, { Document, Schema } from 'mongoose';

export interface ICommunityPartner extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  type: 'NGO' | 'Community Kitchen' | 'Organic Recovery' | 'Discount Channel';
  contactName?: string;
  phone?: string;
  email?: string;
  area?: string;
  verificationStatus: 'sample_demo' | 'unverified' | 'verified';
  verificationNotes?: string;
  isSample: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityPartnerSchema = new Schema<ICommunityPartner>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['NGO', 'Community Kitchen', 'Organic Recovery', 'Discount Channel'],
      default: 'NGO',
      required: true,
    },
    contactName: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    area: { type: String, trim: true, default: '' },
    verificationStatus: {
      type: String,
      enum: ['sample_demo', 'unverified', 'verified'],
      default: 'unverified',
    },
    verificationNotes: { type: String, trim: true, default: '' },
    isSample: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

CommunityPartnerSchema.index({ organizationId: 1, name: 1 });

export const CommunityPartnerModel = mongoose.model<ICommunityPartner>('CommunityPartner', CommunityPartnerSchema);
