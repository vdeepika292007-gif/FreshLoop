import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import axios from 'axios';
import { env } from '../../config/env.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { CommunityListingModel } from '../community/CommunityListing.model.js';
import { CommunityRequestModel } from '../community/CommunityRequest.model.js';
import { OrganizationModel } from '../organizations/Organization.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { requireAuth, requireOrgMember } from '../../middleware/auth.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth, requireOrgMember);

dashboardRouter.get('/metrics', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const reminderLeadDays = req.organization?.settings?.reminderLeadDays || 3;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 1. Total Active Batches
    const activeBatchesCount = await InventoryBatchModel.countDocuments({
      organizationId: orgId,
      status: 'active',
    });

    // 2. Total Ingredients
    const totalIngredientsCount = await IngredientModel.countDocuments({
      organizationId: orgId,
      archivedAt: null,
    });

    // 3. Review Queue Count
    const batchesWithDates = await InventoryBatchModel.find({
      organizationId: orgId,
      status: 'active',
      operatorRecordedDate: { $ne: null },
    })
      .select('operatorRecordedDate')
      .lean()
      .exec();

    let reviewQueueCount = 0;
    for (const b of batchesWithDates) {
      if (!b.operatorRecordedDate) continue;
      const d = new Date(b.operatorRecordedDate);
      d.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= reminderLeadDays) {
        reviewQueueCount++;
      }
    }

    // 4. Waste Breakdown by Reason in last 30 days
    const wasteByReasonAgg = await WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          recordedAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: '$reason',
          totalQuantity: { $sum: '$quantity' },
          totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalQuantity: -1 } },
    ]);

    const wasteByReason = wasteByReasonAgg.map((w) => ({
      reason: w._id,
      totalQuantity: Math.round(w.totalQuantity * 100) / 100,
      totalCost: Math.round((w.totalCost || 0) * 100) / 100,
      count: w.count,
    }));

    const totalWasteCost30d = Math.round(
      wasteByReason.reduce((sum, w) => sum + (w.totalCost || 0), 0) * 100
    ) / 100;

    // 5. Total Waste in Last 30 Days Grouped by Unit
    const wasteByUnitAgg = await WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          recordedAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: '$unit',
          totalQuantity: { $sum: '$quantity' },
          count: { $sum: 1 },
        },
      },
    ]);

    const wasteByUnit = wasteByUnitAgg.map((u) => ({
      unit: u._id,
      quantity: Math.round(u.totalQuantity * 100) / 100,
      count: u.count,
    }));

    // 6. Recent Movements (last 5)
    const recentMovements = await StockMovementModel.find({ organizationId: orgId })
      .populate('ingredientId', 'name baseUnit')
      .populate('batchId', 'batchNumber')
      .populate('actorId', 'name')
      .sort({ occurredAt: -1 })
      .limit(6)
      .lean()
      .exec();

    // 7. Recent Waste Incidents (last 5)
    const recentWasteEvents = await WasteEventModel.find({ organizationId: orgId })
      .populate('ingredientId', 'name')
      .populate('batchId', 'batchNumber')
      .sort({ recordedAt: -1 })
      .limit(5)
      .lean()
      .exec();

    // 8. Movement totals by type in last 30 days
    const movementCountsByType = await StockMovementModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          occurredAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
        },
      },
    ]);

    const movementsByType: Record<string, number> = {
      receive: 0,
      use: 0,
      adjust: 0,
      waste: 0,
    };
    movementCountsByType.forEach((m) => {
      movementsByType[m._id] = m.count;
    });

    // 9. Total Inventory Valuation & Low-Stock Items
    const activeBatchesFull = await InventoryBatchModel.find({
      organizationId: orgId,
      status: 'active',
    })
      .populate('ingredientId', 'name category baseUnit defaultUnitCost minStockLevel supplier')
      .lean()
      .exec();

    let totalInventoryValue = 0;
    const stockOnHandByIng = new Map<string, number>();

    for (const b of activeBatchesFull) {
      const ing = b.ingredientId as any;
      const effectiveCost = (b.unitCost && b.unitCost > 0) ? b.unitCost : (ing?.defaultUnitCost || 0);
      totalInventoryValue += (b.currentQuantity || 0) * effectiveCost;
      if (ing?._id) {
        const key = ing._id.toString();
        stockOnHandByIng.set(key, (stockOnHandByIng.get(key) || 0) + (b.currentQuantity || 0));
      }
    }
    totalInventoryValue = Math.round(totalInventoryValue * 100) / 100;

    const trackedForLowStock = await IngredientModel.find({
      organizationId: orgId,
      archivedAt: null,
      minStockLevel: { $gt: 0 },
    })
      .lean()
      .exec();

    const lowStockItems: any[] = [];
    for (const ing of trackedForLowStock) {
      const onHand = Math.round((stockOnHandByIng.get(ing._id.toString()) || 0) * 100) / 100;
      const minLevel = ing.minStockLevel || 0;
      if (onHand <= minLevel) {
        lowStockItems.push({
          ingredientId: ing._id,
          name: ing.name,
          category: ing.category,
          unit: ing.baseUnit,
          supplier: ing.supplier || '',
          currentOnHand: onHand,
          minStockLevel: minLevel,
          status: onHand <= 0 ? 'out_of_stock' : 'low_stock',
        });
      }
    }

    // Check AI / Gemini configuration status (booleans only, never exposes secrets)
    let geminiConfigured =
      Boolean(process.env.GEMINI_API_KEY?.trim()) &&
      (process.env.ENABLE_LLM_OCR || 'false').toLowerCase() === 'true';
    let flaskReachable = false;
    if (env.NODE_ENV !== 'test') {
      try {
        const healthRes = await axios.get(`${env.AI_SERVICE_URL}/health`, { timeout: 800 });
        flaskReachable = healthRes.status === 200;
        if (typeof healthRes.data?.geminiConfigured === 'boolean') {
          geminiConfigured = geminiConfigured || healthRes.data.geminiConfigured;
        }
      } catch {
        flaskReachable = false;
      }
    }

    // Community Connect Pillar Summary + Purchasing Summary (real DB records)
    const [ccListings, ccRequests, verifiedNgoCount, recentPurchasesCount] = await Promise.all([
      CommunityListingModel.find({ organizationId: orgId }).lean().exec(),
      CommunityRequestModel.find({ restaurantOrgId: orgId }).lean().exec(),
      OrganizationModel.countDocuments({
        organizationType: { $in: ['ngo', 'community_org'] },
        verificationStatus: 'verified',
      }),
      PurchaseModel.countDocuments({ organizationId: orgId, invoiceDate: { $gte: thirtyDaysAgo } }),
    ]);

    const ccActiveListings = ccListings.filter((l) => ['published', 'partially_allocated'].includes(l.status));
    const ccIncomingRequests = ccRequests.filter((r) => ['requested', 'under_review'].includes(r.status));
    const ccAwaitingPickup = ccRequests.filter((r) => ['approved', 'pickup_scheduled'].includes(r.status));
    const ccActivePickups = ccRequests.filter((r) =>
      ['ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(r.status)
    );
    const ccCompleted = ccRequests.filter((r) => ['collected', 'partially_collected', 'completed'].includes(r.status));
    const ccTotalRecovered =
      Math.round(ccCompleted.reduce((s, r) => s + (r.collectedQuantity ?? r.approvedQuantity ?? 0), 0) * 100) / 100;

    res.json({
      success: true,
      data: {
        aiStatus: {
          geminiConfigured,
          flaskReachable,
        },
        recentPurchasesCount,
        communitySummary: {
          availableListingsCount: ccActiveListings.length,
          verifiedNgoCount,
          incomingRequestsCount: ccIncomingRequests.length,
          awaitingPickupCount: ccAwaitingPickup.length,
          activePickupsCount: ccActivePickups.length,
          completedCollectionsCount: ccCompleted.length,
          totalFoodRecovered: ccTotalRecovered,
        },
        currency: req.organization?.currency || 'USD',
        activeBatchesCount,
        totalIngredientsCount,
        reviewQueueCount,
        lowStockCount: lowStockItems.length,
        lowStockItems,
        totalInventoryValue,
        totalWasteCost30d,
        wasteByReason,
        wasteByUnit,
        movementsByType,
        recentMovements: recentMovements.map((m) => {
          const ing = m.ingredientId as any;
          const b = m.batchId as any;
          const a = m.actorId as any;
          return {
            id: m._id,
            type: m.type,
            quantity: m.quantity,
            unit: m.unit,
            reason: m.reason,
            occurredAt: m.occurredAt,
            ingredientName: ing?.name || 'Unknown',
            batchNumber: b?.batchNumber,
            actorName: a?.name || 'Staff User',
          };
        }),
        recentWasteEvents: recentWasteEvents.map((w) => {
          const ing = w.ingredientId as any;
          const b = w.batchId as any;
          return {
            id: w._id,
            quantity: w.quantity,
            unit: w.unit,
            reason: w.reason,
            recordedAt: w.recordedAt,
            ingredientName: ing?.name || 'Unknown',
            batchNumber: b?.batchNumber,
          };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
});
