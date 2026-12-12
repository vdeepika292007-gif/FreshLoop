import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UtilityLogModel } from './UtilityLog.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { SurplusItemModel } from '../surplus/SurplusItem.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';

export const sustainabilityRouter = Router();

sustainabilityRouter.use(requireAuth, requireOrgMember);

sustainabilityRouter.get('/summary', requirePermission('sustainability:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    const cutoffDate = new Date(Date.now() - days * 86400000);
    const cutoffStr = cutoffDate.toISOString().slice(0, 10);

    const [wasteEvents, surplusItems, utilityLogs] = await Promise.all([
      WasteEventModel.find({ organizationId: orgId, recordedAt: { $gte: cutoffDate } }).lean().exec(),
      SurplusItemModel.find({ organizationId: orgId, createdAt: { $gte: cutoffDate } }).lean().exec(),
      UtilityLogModel.find({ organizationId: orgId, logDate: { $gte: cutoffStr } }).sort({ logDate: -1 }).lean().exec(),
    ]);

    const totalWasteCostEstimated = Math.round(wasteEvents.reduce((s, w) => s + (w.estimatedCost || 0), 0) * 100) / 100;
    const collectedOrClosed = surplusItems.filter((i) => i.status === 'collected' || i.status === 'closed');
    const communityRedistributedCount = collectedOrClosed.filter((i) => i.disposition === 'community_redistribution').length;
    const organicRecoveryCount = collectedOrClosed.filter((i) => i.disposition === 'organic_recovery').length;

    const totalElectricityKwh = Math.round(utilityLogs.reduce((s, u) => s + (u.electricityKwh || 0), 0) * 100) / 100;
    const totalWaterLiters = Math.round(utilityLogs.reduce((s, u) => s + (u.waterLiters || 0), 0) * 100) / 100;
    const totalLpgKg = Math.round(utilityLogs.reduce((s, u) => s + (u.lpgKg || 0), 0) * 100) / 100;
    const totalCovers = utilityLogs.reduce((s, u) => s + (u.coversServed || 0), 0);

    res.json({
      success: true,
      data: {
        periodDays: days,
        recorded: {
          wasteEventsCount: wasteEvents.length,
          surplusRecoveredItemsCount: collectedOrClosed.length,
          communityRedistributedCount,
          organicRecoveryCount,
          electricityKwh: totalElectricityKwh,
          waterLiters: totalWaterLiters,
          lpgKg: totalLpgKg,
          coversServed: totalCovers,
        },
        estimated: {
          wasteCost: totalWasteCostEstimated,
          electricityPerCoverKwh: totalCovers > 0 ? Math.round((totalElectricityKwh / totalCovers) * 1000) / 1000 : null,
          waterPerCoverLiters: totalCovers > 0 ? Math.round((totalWaterLiters / totalCovers) * 100) / 100 : null,
          lpgPerCoverKg: totalCovers > 0 ? Math.round((totalLpgKg / totalCovers) * 1000) / 1000 : null,
        },
        utilityLogs: utilityLogs.map((u) => ({ ...u, id: u._id })),
        note: 'Recorded metrics reflect logged kitchen entries. Estimated values are clearly separated and no unverified carbon conversions are fabricated.',
      },
    });
  } catch (error) {
    next(error);
  }
});

sustainabilityRouter.post('/utilities', requirePermission('sustainability:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'logDate must be YYYY-MM-DD'),
        electricityKwh: z.number().min(0).default(0),
        waterLiters: z.number().min(0).default(0),
        lpgKg: z.number().min(0).default(0),
        coversServed: z.number().int().min(0).optional(),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const log = await UtilityLogModel.create({
      ...body,
      organizationId: orgId,
      recordedBy: userId,
    });

    res.status(201).json({ success: true, data: { ...log.toObject(), id: log._id } });
  } catch (error) {
    next(error);
  }
});
