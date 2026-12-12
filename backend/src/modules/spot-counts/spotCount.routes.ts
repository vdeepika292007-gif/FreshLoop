import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SpotCountModel } from './SpotCount.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { createIdempotentStockMovement, getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const spotCountRouter = Router();

spotCountRouter.use(requireAuth, requireOrgMember);

function sanitizeSpotCountForResponse(doc: any) {
  // Blind spot-count: expectedQty and varianceQty MUST remain hidden throughout the entire
  // 'draft' session (both uncounted and partially/fully counted items) until explicitly submitted
  // for variance review ('submitted' or 'confirmed').
  const revealExpectedAndVariance = doc.status === 'submitted' || doc.status === 'confirmed';
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    branchId: doc.branchId,
    title: doc.title,
    status: doc.status,
    submittedAt: doc.submittedAt,
    confirmedAt: doc.confirmedAt,
    createdAt: doc.createdAt,
    items: (doc.items || []).map((item: any) => ({
      ingredientId: item.ingredientId,
      ingredientName: item.ingredientName,
      unit: item.unit,
      countedQty: item.countedQty,
      reason: item.reason || '',
      ...(revealExpectedAndVariance
        ? {
            expectedQty: item.expectedQty,
            varianceQty: item.varianceQty,
          }
        : {}),
    })),
  };
}

spotCountRouter.get('/', requirePermission('spot_count:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const counts = await SpotCountModel.find({ organizationId: orgId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();

    res.json({
      success: true,
      data: counts.map(sanitizeSpotCountForResponse),
    });
  } catch (error) {
    next(error);
  }
});

// Start a blind spot-count session
spotCountRouter.post('/', requirePermission('spot_count:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        title: z.string().min(2).trim().optional().default(`Spot Count ${new Date().toISOString().slice(0, 10)}`),
        branchId: z.string().optional(),
        ingredientIds: z.array(z.string()).min(1, 'Select at least one ingredient'),
      })
      .parse(req.body);

    const validIds = body.ingredientIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    if (validIds.length === 0) {
      throw new BadRequestError('No valid ingredient IDs provided');
    }

    const ingredients = await IngredientModel.find({
      _id: { $in: validIds },
      organizationId: orgId,
      archivedAt: null,
    })
      .lean()
      .exec();

    if (ingredients.length === 0) {
      throw new NotFoundError('No matching ingredients found in this organization');
    }

    const batchFilter: Record<string, any> = {
      organizationId: orgId,
      status: 'active',
      ingredientId: { $in: ingredients.map((i) => i._id) },
    };
    if (body.branchId && mongoose.Types.ObjectId.isValid(body.branchId)) {
      batchFilter.branchId = new mongoose.Types.ObjectId(body.branchId);
    }

    const balances = await InventoryBatchModel.aggregate([
      { $match: batchFilter },
      { $group: { _id: '$ingredientId', total: { $sum: '$currentQuantity' } } },
    ]).exec();

    const balanceMap = new Map(balances.map((b) => [b._id.toString(), b.total]));

    const items = ingredients.map((ing) => ({
      ingredientId: ing._id,
      ingredientName: ing.name,
      unit: ing.baseUnit,
      expectedQty: Math.round((balanceMap.get(ing._id.toString()) || 0) * 1000) / 1000,
      countedQty: null,
      varianceQty: null,
      reason: '',
    }));

    const spotCount = await SpotCountModel.create({
      organizationId: orgId,
      branchId:
        body.branchId && mongoose.Types.ObjectId.isValid(body.branchId)
          ? new mongoose.Types.ObjectId(body.branchId)
          : undefined,
      title: body.title,
      status: 'draft',
      items,
      createdBy: userId,
    });

    res.status(201).json({
      success: true,
      data: sanitizeSpotCountForResponse(spotCount.toObject()),
    });
  } catch (error) {
    next(error);
  }
});

// Save draft physical counts (expectedQty & varianceQty remain strictly hidden while in 'draft')
spotCountRouter.patch('/:id/counts', requirePermission('spot_count:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid spot-count ID');

    const spotCount = await SpotCountModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!spotCount) throw new NotFoundError('Spot-count not found in this organization');
    if (spotCount.status !== 'draft') {
      throw new BadRequestError('Physical counts can only be edited while the session is a draft');
    }

    const body = z
      .object({
        items: z
          .array(
            z.object({
              ingredientId: z.string(),
              countedQty: z.number().min(0),
              reason: z.string().trim().optional().default(''),
            })
          )
          .min(1),
      })
      .parse(req.body);

    const inputMap = new Map(body.items.map((i) => [i.ingredientId, i]));
    for (const item of spotCount.items) {
      const entry = inputMap.get(item.ingredientId.toString());
      if (entry) {
        item.countedQty = entry.countedQty;
        item.varianceQty = Math.round((entry.countedQty - item.expectedQty) * 1000) / 1000;
        item.reason = entry.reason || item.reason || '';
      }
    }

    await spotCount.save();
    res.json({ success: true, data: sanitizeSpotCountForResponse(spotCount.toObject()) });
  } catch (error) {
    next(error);
  }
});

// Submit completed physical counts for variance review (reveals expectedQty & varianceQty)
spotCountRouter.post('/:id/submit', requirePermission('spot_count:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid spot-count ID');

    const spotCount = await SpotCountModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!spotCount) throw new NotFoundError('Spot-count not found in this organization');

    if (spotCount.status === 'submitted' || spotCount.status === 'confirmed') {
      res.json({ success: true, data: sanitizeSpotCountForResponse(spotCount.toObject()) });
      return;
    }

    const missingCount = spotCount.items.some((i) => i.countedQty === null || i.countedQty === undefined);
    if (missingCount) {
      throw new BadRequestError('All items must have a physical count before submitting for variance review');
    }

    const updated = await SpotCountModel.findOneAndUpdate(
      { _id: id, organizationId: orgId, status: 'draft' },
      { $set: { status: 'submitted', submittedBy: userId, submittedAt: new Date() } },
      { new: true }
    ).exec();

    if (!updated) {
      const refetched = await SpotCountModel.findOne({ _id: id, organizationId: orgId }).lean().exec();
      res.json({ success: true, data: sanitizeSpotCountForResponse(refetched) });
      return;
    }

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'SPOT_COUNT_SUBMITTED',
      entityType: 'SpotCount',
      entityId: updated._id.toString(),
      metadata: { title: updated.title, itemCount: updated.items.length },
    });

    res.json({ success: true, data: sanitizeSpotCountForResponse(updated.toObject()) });
  } catch (error) {
    next(error);
  }
});

// Confirm submitted spot-count and create idempotent stock-adjustment movements
spotCountRouter.post('/:id/confirm', requirePermission('spot_count:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid spot-count ID');

    const existing = await SpotCountModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!existing) throw new NotFoundError('Spot-count not found in this organization');
    if (existing.status === 'confirmed') {
      res.json({
        success: true,
        alreadyConfirmed: true,
        data: sanitizeSpotCountForResponse(existing.toObject()),
      });
      return;
    }
    if (existing.status !== 'submitted') {
      throw new BadRequestError('Spot-count must be submitted for variance review before confirming adjustments');
    }

    const missingCount = existing.items.some((i) => i.countedQty === null || i.countedQty === undefined);
    if (missingCount) {
      throw new BadRequestError('All items must have a physical count before confirming');
    }

    // Conditional transition
    const locked = await SpotCountModel.findOneAndUpdate(
      { _id: id, organizationId: orgId, status: 'submitted' },
      { $set: { status: 'confirmed', confirmedBy: userId, confirmedAt: new Date() } },
      { new: true }
    ).exec();

    if (!locked) {
      const refetched = await SpotCountModel.findOne({ _id: id, organizationId: orgId }).lean().exec();
      res.json({ success: true, alreadyConfirmed: true, data: sanitizeSpotCountForResponse(refetched) });
      return;
    }

    let adjustmentsCreated = 0;

    for (const item of locked.items) {
      const variance = item.varianceQty ?? 0;
      if (variance === 0) continue;

      const idempotencyKey = `spot_count:${locked._id.toString()}:ing:${item.ingredientId.toString()}`;
      const moveRes = await createIdempotentStockMovement({
        organizationId: orgId,
        branchId: locked.branchId,
        ingredientId: item.ingredientId,
        type: 'adjust',
        quantity: Math.abs(variance),
        unit: item.unit,
        actorId: userId,
        occurredAt: new Date(),
        reason: `Spot-count variance (${variance > 0 ? '+' : ''}${variance} ${item.unit})${item.reason ? `: ${item.reason}` : ''}`,
        reference: locked.title,
        source: 'system',
        idempotencyKey,
        refType: 'SpotCount',
        refId: locked._id.toString(),
      });

      if (moveRes.created) {
        adjustmentsCreated++;
        // Reconcile active batch balances (FEFO order for negative variance, latest batch for positive)
        if (variance < 0) {
          let remainingToDeduct = Math.abs(variance);
          const activeBatches = await InventoryBatchModel.find({
            organizationId: orgId,
            ingredientId: item.ingredientId,
            status: 'active',
            currentQuantity: { $gt: 0 },
          })
            .sort({ operatorRecordedDate: 1, receivedAt: 1 })
            .exec();

          for (const batch of activeBatches) {
            if (remainingToDeduct <= 0) break;
            const deduct = Math.min(batch.currentQuantity, remainingToDeduct);
            batch.currentQuantity = Math.round((batch.currentQuantity - deduct) * 1000) / 1000;
            if (batch.currentQuantity <= 0) batch.status = 'depleted';
            await batch.save();
            remainingToDeduct = Math.round((remainingToDeduct - deduct) * 1000) / 1000;
          }
        } else {
          const latestBatch = await InventoryBatchModel.findOne({
            organizationId: orgId,
            ingredientId: item.ingredientId,
            status: 'active',
          })
            .sort({ receivedAt: -1 })
            .exec();
          if (latestBatch) {
            latestBatch.currentQuantity = Math.round((latestBatch.currentQuantity + variance) * 1000) / 1000;
            await latestBatch.save();
          }
        }
      }
    }

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'SPOT_COUNT_CONFIRMED',
      entityType: 'SpotCount',
      entityId: locked._id.toString(),
      metadata: { title: locked.title, adjustmentsCreated },
    });

    res.json({
      success: true,
      alreadyConfirmed: false,
      adjustmentsCreated,
      data: sanitizeSpotCountForResponse(locked.toObject()),
    });
  } catch (error) {
    next(error);
  }
});
