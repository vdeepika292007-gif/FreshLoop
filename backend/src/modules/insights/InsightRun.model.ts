import mongoose, { Document, Schema } from 'mongoose';

export interface IInsightItem {
  id: string;
  title: string;
  category: string;
  summary: string;
  evidence: Array<{
    label: string;
    value: string | number;
    context: string;
  }>;
  limitations: string[];
  modelVersion: string;
  createdAt: string;
  humanReviewRequired: boolean;
}

export interface IInsightRun extends Document {
  organizationId: mongoose.Types.ObjectId;
  requestedBy: mongoose.Types.ObjectId;
  inputWindow: {
    startDate: Date;
    endDate: Date;
    recordsAnalyzed: number;
  };
  insights: IInsightItem[];
  modelVersion: string;
  createdAt: Date;
}

const InsightItemSchema = new Schema<IInsightItem>(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    summary: { type: String, required: true },
    evidence: {
      type: [
        {
          label: String,
          value: Schema.Types.Mixed,
          context: String,
        },
      ],
      default: [],
    },
    limitations: { type: [String], default: [] },
    modelVersion: { type: String, required: true },
    createdAt: { type: String, required: true },
    humanReviewRequired: { type: Boolean, default: true },
  },
  { _id: false }
);

const InsightRunSchema = new Schema<IInsightRun>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    inputWindow: {
      startDate: { type: Date, required: true },
      endDate: { type: Date, required: true },
      recordsAnalyzed: { type: Number, required: true },
    },
    insights: {
      type: [InsightItemSchema],
      default: [],
    },
    modelVersion: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

InsightRunSchema.index({ organizationId: 1, createdAt: -1 });

export const InsightRunModel = mongoose.model<IInsightRun>('InsightRun', InsightRunSchema);
