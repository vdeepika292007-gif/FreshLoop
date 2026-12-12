import mongoose, { Document, Schema } from 'mongoose';

export const RECOMMENDATION_STATUSES = ['open', 'done', 'snoozed', 'dismissed'] as const;
export type RecommendationStatus = typeof RECOMMENDATION_STATUSES[number];

export interface IRecommendation extends Document {
  organizationId: mongoose.Types.ObjectId;
  moveKey: string;
  actionTitle: string;
  reason: string;
  evidence: Array<{ type: string; id?: string; label: string }>;
  priority: 'high' | 'medium' | 'low';
  confidence: 'high' | 'medium' | 'low';
  estimatedImpact?: string;
  link: string;
  status: RecommendationStatus;
  snoozedUntil?: Date;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RecommendationSchema = new Schema<IRecommendation>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    moveKey: { type: String, required: true, trim: true },
    actionTitle: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
    evidence: {
      type: [{ type: { type: String }, id: { type: String }, label: { type: String } }],
      default: [],
    },
    priority: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    estimatedImpact: { type: String, trim: true },
    link: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: RECOMMENDATION_STATUSES,
      default: 'open',
      required: true,
      index: true,
    },
    snoozedUntil: { type: Date },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

RecommendationSchema.index({ organizationId: 1, moveKey: 1 }, { unique: true });

export const RecommendationModel = mongoose.model<IRecommendation>('Recommendation', RecommendationSchema);
