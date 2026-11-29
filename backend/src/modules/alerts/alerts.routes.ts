import { Router, Request, Response, NextFunction } from 'express';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { requireAuth, requireOrgMember } from '../../middleware/auth.js';

export const alertsRouter = Router();

// All alerts require auth and active organization
alertsRouter.use(requireAuth, requireOrgMember);

alertsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const org = req.organization!;
    const reminderLeadDays = org.settings?.reminderLeadDays || 3;

    // Find all active batches with an operatorRecordedDate
    const batches = await InventoryBatchModel.find({
      organizationId: org._id,
      status: 'active',
      operatorRecordedDate: { $ne: null },
    })
      .populate('ingredientId', 'name category baseUnit')
      .sort({ operatorRecordedDate: 1 })
      .lean()
      .exec();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const alerts: any[] = [];

    for (const b of batches) {
      if (!b.operatorRecordedDate) continue;

      const recordDate = new Date(b.operatorRecordedDate);
      recordDate.setHours(0, 0, 0, 0);

      const diffTime = recordDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      // Show in review queue if overdue, due today, or within configured reminder window
      if (diffDays <= reminderLeadDays) {
        let urgency: 'overdue' | 'due_today' | 'upcoming';
        let explanation: string;

        if (diffDays < 0) {
          urgency = 'overdue';
          explanation = `Operator-recorded date was ${Math.abs(diffDays)} day(s) ago. Inspect stock and apply organization procedures.`;
        } else if (diffDays === 0) {
          urgency = 'due_today';
          explanation = 'Recorded date is today. Review batch condition and prioritize usage or processing.';
        } else {
          urgency = 'upcoming';
          explanation = `Due for review in ${diffDays} day(s) according to your organization's ${reminderLeadDays}-day reminder policy.`;
        }

        const ing = b.ingredientId as any;

        alerts.push({
          batchId: b._id,
          batchNumber: b.batchNumber,
          ingredientId: ing?._id,
          ingredientName: ing?.name || 'Unknown',
          category: ing?.category || 'General',
          location: b.location,
          currentQuantity: b.currentQuantity,
          unit: b.unit,
          operatorRecordedDate: b.operatorRecordedDate,
          dateLabelType: b.dateLabelType,
          daysRemaining: diffDays,
          urgency,
          explanation,
        });
      }
    }

    // Low-stock condition checks across active ingredients with minStockLevel > 0
    const trackedIngredients = await IngredientModel.find({
      organizationId: org._id,
      archivedAt: null,
      minStockLevel: { $gt: 0 },
    })
      .lean()
      .exec();

    const stockByIngredientAgg = await InventoryBatchModel.aggregate([
      {
        $match: {
          organizationId: org._id,
          status: 'active',
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          totalOnHand: { $sum: '$currentQuantity' },
          batchCount: { $sum: 1 },
        },
      },
    ]);

    const stockMap = new Map<string, { totalOnHand: number; batchCount: number }>();
    for (const row of stockByIngredientAgg) {
      stockMap.set(row._id.toString(), {
        totalOnHand: row.totalOnHand,
        batchCount: row.batchCount,
      });
    }

    const lowStockAlerts: any[] = [];
    for (const ing of trackedIngredients) {
      const minLevel = ing.minStockLevel || 0;
      const stats = stockMap.get(ing._id.toString()) || { totalOnHand: 0, batchCount: 0 };
      const onHand = Math.round(stats.totalOnHand * 100) / 100;

      if (onHand <= minLevel) {
        const deficit = Math.round(Math.max(0, minLevel - onHand) * 100) / 100;
        lowStockAlerts.push({
          ingredientId: ing._id,
          ingredientName: ing.name,
          category: ing.category,
          supplier: ing.supplier || '',
          unit: ing.baseUnit,
          currentOnHand: onHand,
          minStockLevel: minLevel,
          deficit,
          activeBatchesCount: stats.batchCount,
          status: onHand <= 0 ? 'out_of_stock' : 'low_stock',
          explanation:
            onHand <= 0
              ? `Out of stock (0 ${ing.baseUnit} on hand; minimum par level is ${minLevel} ${ing.baseUnit}).`
              : `Low stock: ${onHand} ${ing.baseUnit} remaining (at or below ${minLevel} ${ing.baseUnit} par level).`,
        });
      }
    }

    lowStockAlerts.sort((a, b) => {
      if (a.status === 'out_of_stock' && b.status !== 'out_of_stock') return -1;
      if (a.status !== 'out_of_stock' && b.status === 'out_of_stock') return 1;
      return a.currentOnHand / a.minStockLevel - b.currentOnHand / b.minStockLevel;
    });

    // Unusual consumption alerts (last 7d daily avg vs prior 23d daily avg)
    const multiplier = org.notificationPrefs?.unusualConsumptionMultiplier || 2.0;
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

    const recentUseAgg = await StockMovementModel.aggregate([
      {
        $match: {
          organizationId: org._id,
          type: 'use',
          occurredAt: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          recentQty: { $sum: '$quantity' },
          recentCount: { $sum: 1 },
          unit: { $first: '$unit' },
        },
      },
    ]);

    const baselineUseAgg = await StockMovementModel.aggregate([
      {
        $match: {
          organizationId: org._id,
          type: 'use',
          occurredAt: { $gte: thirtyDaysAgo, $lt: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          baselineQty: { $sum: '$quantity' },
          baselineCount: { $sum: 1 },
        },
      },
    ]);

    const baselineMap = new Map<string, { baselineQty: number; baselineCount: number }>();
    for (const row of baselineUseAgg) {
      baselineMap.set(row._id.toString(), { baselineQty: row.baselineQty, baselineCount: row.baselineCount });
    }

    const unusualConsumptionAlerts: any[] = [];
    if (recentUseAgg.length > 0 && baselineMap.size > 0) {
      const ingIds = recentUseAgg.map((r) => r._id);
      const ingDocs = await IngredientModel.find({ _id: { $in: ingIds } }).select('name category').lean().exec();
      const ingNameMap = new Map(ingDocs.map((d) => [d._id.toString(), d]));

      for (const r of recentUseAgg) {
        const base = baselineMap.get(r._id.toString());
        if (!base || base.baselineQty <= 0 || base.baselineCount < 2) continue;

        const recentDailyAvg = r.recentQty / 7;
        const baselineDailyAvg = base.baselineQty / 23;
        const ratio = recentDailyAvg / baselineDailyAvg;

        if (ratio >= multiplier) {
          const ing = ingNameMap.get(r._id.toString());
          unusualConsumptionAlerts.push({
            ingredientId: r._id,
            ingredientName: ing?.name || 'Unknown',
            category: ing?.category || 'General',
            unit: r.unit,
            recent7dQty: Math.round(r.recentQty * 100) / 100,
            recentDailyAvg: Math.round(recentDailyAvg * 100) / 100,
            baselineDailyAvg: Math.round(baselineDailyAvg * 100) / 100,
            spikeMultiplier: Math.round(ratio * 10) / 10,
            explanation: `Recent 7-day usage (${Math.round(recentDailyAvg * 100) / 100} ${r.unit}/day) is ${Math.round(ratio * 10) / 10}x higher than the prior 23-day baseline (${Math.round(baselineDailyAvg * 100) / 100} ${r.unit}/day).`,
          });
        }
      }
    }

    res.json({
      success: true,
      meta: {
        reminderLeadDays,
        totalItemsInQueue: alerts.length,
        totalLowStockAlerts: lowStockAlerts.length,
        totalUnusualConsumptionAlerts: unusualConsumptionAlerts.length,
        foodSafetyNotice:
          'Mandatory Notice: Review prompts are advisory procedural reminders based strictly on physical packaging dates entered by kitchen staff. FreshLoop never makes food-safety determinations or modifies recorded dates.',
      },
      data: alerts,
      lowStockAlerts,
      unusualConsumptionAlerts,
    });
  } catch (error) {
    next(error);
  }
});
