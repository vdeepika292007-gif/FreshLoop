import mongoose from 'mongoose';
import { RecommendationModel, RecommendationStatus } from './Recommendation.model.js';
import { computeLeakRadar } from './leakRadarService.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';

export async function getTodaysMoves(orgId: mongoose.Types.ObjectId) {
  const [radar, expiringBatches, persisted] = await Promise.all([
    computeLeakRadar(orgId),
    InventoryBatchModel.find({
      organizationId: orgId,
      status: 'active',
      currentQuantity: { $gt: 0 },
      operatorRecordedDate: {
        $lte: new Date(Date.now() + 3 * 86400000),
      },
    })
      .populate('ingredientId', 'name')
      .sort({ operatorRecordedDate: 1 })
      .limit(3)
      .lean()
      .exec(),
    RecommendationModel.find({ organizationId: orgId }).lean().exec(),
  ]);

  const persistedMap = new Map(persisted.map((p) => [p.moveKey, p]));
  const candidates: Array<{
    moveKey: string;
    actionTitle: string;
    reason: string;
    evidence: Array<{ type: string; id?: string; label: string }>;
    priority: 'high' | 'medium' | 'low';
    confidence: 'high' | 'medium' | 'low';
    estimatedImpact?: string;
    link: string;
  }> = [];

  // Candidate from expiring batches
  if (expiringBatches.length > 0) {
    const b = expiringBatches[0] as any;
    const ingName = b.ingredientId?.name || 'Batch item';
    candidates.push({
      moveKey: `expiring-batch-${b._id.toString()}`,
      actionTitle: `Review ${ingName} batch (${b.batchNumber}) approaching recorded date`,
      reason: `${b.currentQuantity} ${b.unit} remaining in ${b.location || 'storage'} (${b.dateLabelType}).`,
      evidence: [{ type: 'InventoryBatch', id: b._id.toString(), label: `Batch ${b.batchNumber}` }],
      priority: 'high',
      confidence: 'high',
      link: '/app/alerts',
    });
  }

  // Candidates from Leak Radar findings
  for (const f of radar.findings) {
    candidates.push({
      moveKey: f.id,
      actionTitle: f.title,
      reason: f.whatChanged,
      evidence: f.evidence,
      priority: f.confidence === 'high' ? 'high' : 'medium',
      confidence: f.confidence,
      estimatedImpact: f.impactAmount ? `Recorded impact: ${f.impactAmount}` : undefined,
      link: f.link,
    });
  }

  const activeMoves: any[] = [];
  for (const c of candidates) {
    if (activeMoves.length >= 3) break;
    const existing = persistedMap.get(c.moveKey);
    if (existing && (existing.status === 'dismissed' || existing.status === 'done')) {
      continue;
    }
    if (existing && existing.status === 'snoozed' && existing.snoozedUntil && new Date(existing.snoozedUntil) > new Date()) {
      continue;
    }

    const saved = await RecommendationModel.findOneAndUpdate(
      { organizationId: orgId, moveKey: c.moveKey },
      {
        $setOnInsert: { status: 'open' },
        $set: {
          actionTitle: c.actionTitle,
          reason: c.reason,
          evidence: c.evidence,
          priority: c.priority,
          confidence: c.confidence,
          estimatedImpact: c.estimatedImpact,
          link: c.link,
        },
      },
      { upsert: true, new: true }
    )
      .lean()
      .exec();

    activeMoves.push({
      id: saved!._id,
      moveKey: saved!.moveKey,
      actionTitle: saved!.actionTitle,
      reason: saved!.reason,
      evidence: saved!.evidence,
      priority: saved!.priority,
      confidence: saved!.confidence,
      estimatedImpact: saved!.estimatedImpact,
      link: saved!.link,
      status: saved!.status,
    });
  }

  return activeMoves;
}

export async function updateMoveStatus(
  orgId: mongoose.Types.ObjectId,
  moveId: string,
  status: RecommendationStatus,
  userId: mongoose.Types.ObjectId
) {
  const update: Record<string, any> = {
    status,
    updatedBy: userId,
  };
  if (status === 'snoozed') {
    update.snoozedUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
  return RecommendationModel.findOneAndUpdate(
    { _id: moveId, organizationId: orgId },
    { $set: update },
    { new: true }
  )
    .lean()
    .exec();
}
