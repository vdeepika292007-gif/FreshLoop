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
import { PrepMenuItemModel, PrepPlanModel } from './PrepPlan.model.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';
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

// Menu Items for Prep Planner
intelligenceRouter.get('/menu-items', requirePermission('prep:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const items = await PrepMenuItemModel.find({ organizationId: orgId, isActive: true })
      .sort({ name: 1 })
      .lean()
      .exec();
    res.json({
      success: true,
      data: items.map((i) => ({ ...i, id: i._id })),
    });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.post('/menu-items', requirePermission('prep:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        name: z.string().min(2, 'Menu item name is required').trim(),
        category: z.string().trim().optional().default('Main'),
        unit: z.string().trim().optional().default('portions'),
        defaultExpectedQty: z.number().min(0).max(10000).optional().default(10),
      })
      .parse(req.body);

    const item = await PrepMenuItemModel.findOneAndUpdate(
      { organizationId: orgId, name: body.name },
      {
        $set: {
          category: body.category,
          unit: body.unit,
          defaultExpectedQty: body.defaultExpectedQty,
          isActive: true,
        },
        $setOnInsert: {
          organizationId: orgId,
          name: body.name,
          createdBy: userId,
        },
      },
      { upsert: true, new: true }
    ).exec();

    res.status(201).json({ success: true, data: { ...item.toObject(), id: item._id } });
  } catch (error) {
    next(error);
  }
});

// Saved Prep Plans
intelligenceRouter.get('/prep-plans', requirePermission('prep:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const plans = await PrepPlanModel.find({ organizationId: orgId })
      .sort({ targetDate: -1, updatedAt: -1 })
      .limit(30)
      .lean()
      .exec();
    res.json({
      success: true,
      data: plans.map((p) => ({ ...p, id: p._id })),
    });
  } catch (error) {
    next(error);
  }
});

const savePrepPlanSchema = z.object({
  targetDate: z.string().min(8),
  festivalMultiplier: z.number().min(0.1).max(5).optional().default(1),
  expectedCoversOverride: z.number().min(0).optional(),
  notes: z.string().trim().optional().default(''),
  status: z.enum(['draft', 'approved']).optional().default('draft'),
  dishes: z
    .array(
      z.object({
        dishName: z.string().min(1).trim(),
        unit: z.string().trim().optional().default('portions'),
        lowEstimate: z.number().min(0).default(0),
        expectedEstimate: z.number().min(0).default(0),
        highEstimate: z.number().min(0).default(0),
        adjustedQty: z.number().min(0),
        source: z.enum(['calculated_estimate', 'menu_item', 'operator_edited']).default('operator_edited'),
        confidence: z.enum(['high', 'medium', 'low']).default('low'),
      })
    )
    .min(1, 'At least one dish is required to save a prep plan'),
});

intelligenceRouter.post('/prep-plans', requirePermission('prep:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = savePrepPlanSchema.parse(req.body);

    const saved = await PrepPlanModel.create({
      organizationId: orgId,
      targetDate: body.targetDate,
      festivalMultiplier: body.festivalMultiplier,
      expectedCoversOverride: body.expectedCoversOverride,
      notes: body.notes,
      status: body.status,
      dishes: body.dishes,
      createdBy: userId,
      updatedBy: userId,
    });

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'PREP_PLAN_SAVED',
      entityType: 'PrepPlan',
      entityId: saved._id.toString(),
      metadata: { targetDate: saved.targetDate, status: saved.status, dishCount: saved.dishes.length },
    });

    res.status(201).json({ success: true, data: { ...saved.toObject(), id: saved._id } });
  } catch (error) {
    next(error);
  }
});

intelligenceRouter.patch('/prep-plans/:id', requirePermission('prep:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    const body = savePrepPlanSchema.partial().parse(req.body);

    const plan = await PrepPlanModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!plan) throw new NotFoundError('Prep plan not found');

    if (body.targetDate !== undefined) plan.targetDate = body.targetDate;
    if (body.festivalMultiplier !== undefined) plan.festivalMultiplier = body.festivalMultiplier;
    if (body.expectedCoversOverride !== undefined) plan.expectedCoversOverride = body.expectedCoversOverride;
    if (body.notes !== undefined) plan.notes = body.notes;
    if (body.status !== undefined) plan.status = body.status;
    if (body.dishes !== undefined) plan.dishes = body.dishes;
    plan.updatedBy = userId as any;
    await plan.save();

    res.json({ success: true, data: { ...plan.toObject(), id: plan._id } });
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
