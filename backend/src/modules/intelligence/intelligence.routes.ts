import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { computeLeakRadar, computePriceSpikes } from './leakRadarService.js';
import { getTodaysMoves, updateMoveStatus } from './movesService.js';
import { computePrepPlan } from './prepPlannerService.js';
import { computeSmartOpsIntelligence } from './smartOpsService.js';
import { RECOMMENDATION_STATUSES } from './Recommendation.model.js';

export const intelligenceRouter = Router();

intelligenceRouter.use(requireAuth, requireOrgMember);

intelligenceRouter.get('/leak-radar', requirePermission('intelligence:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const data = await computeLeakRadar(orgId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.get('/price-spikes', requirePermission('intelligence:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const data = await computePriceSpikes(orgId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.get('/moves', requirePermission('moves:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const data = await getTodaysMoves(orgId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.patch('/moves/:id/status', requirePermission('moves:act'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid move ID');
    const { status } = z.object({ status: z.enum(RECOMMENDATION_STATUSES) }).parse(req.body);

    const updated = await updateMoveStatus(orgId, id, status, userId);
    if (!updated) throw new NotFoundError('Recommendation not found');
    res.json({ success: true, data: { ...updated, id: updated._id } });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.get('/prep-planner', requirePermission('prep:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const targetDate = typeof req.query.targetDate === 'string' ? req.query.targetDate : undefined;
    const festivalMultiplier = req.query.festivalMultiplier ? Number(req.query.festivalMultiplier) : undefined;
    const expectedCoversOverride = req.query.expectedCovers ? Number(req.query.expectedCovers) : undefined;

    const data = await computePrepPlan(orgId, { targetDate, festivalMultiplier, expectedCoversOverride });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.get('/smart-ops', requirePermission('intelligence:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const data = await computeSmartOpsIntelligence(orgId, branchId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});
