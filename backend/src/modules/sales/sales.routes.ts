import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SalesRecordModel } from './SalesRecord.model.js';
import { RecipeModel } from '../recipes/Recipe.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const salesRouter = Router();

salesRouter.use(requireAuth, requireOrgMember);

const saleLineSchema = z.object({
  saleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'saleDate must be YYYY-MM-DD'),
  dishName: z.string().min(1).trim(),
  quantitySold: z.number().min(0),
  revenue: z.number().min(0).optional().default(0),
  branchId: z.string().optional(),
  source: z.enum(['csv', 'manual', 'external_pos']).optional().default('csv'),
});

salesRouter.get('/', requirePermission('intelligence:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const days = Math.min(180, Math.max(1, Number(req.query.days) || 30));
    const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

    const records = await SalesRecordModel.find({
      organizationId: orgId,
      saleDate: { $gte: cutoff },
    })
      .sort({ saleDate: -1 })
      .limit(500)
      .lean()
      .exec();

    res.json({
      success: true,
      data: records.map((r) => ({ ...r, id: r._id })),
    });
  } catch (error) {
    next(error);
  }
});

salesRouter.post('/import', requirePermission('inventory:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z.object({ lines: z.array(saleLineSchema).min(1).max(1000) }).parse(req.body);

    const recipes = await RecipeModel.find({ organizationId: orgId, isActive: true }).lean().exec();
    const recipeMap = new Map(recipes.map((r) => [r.name.toLowerCase(), r._id]));

    const docs = body.lines.map((line) => ({
      organizationId: orgId,
      branchId:
        line.branchId && mongoose.Types.ObjectId.isValid(line.branchId)
          ? new mongoose.Types.ObjectId(line.branchId)
          : undefined,
      saleDate: line.saleDate,
      dishName: line.dishName,
      recipeId: recipeMap.get(line.dishName.toLowerCase()),
      quantitySold: line.quantitySold,
      revenue: line.revenue,
      source: line.source,
      createdBy: userId,
    }));

    const inserted = await SalesRecordModel.insertMany(docs);

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'SALES_IMPORTED',
      entityType: 'SalesRecord',
      entityId: orgId.toString(),
      metadata: { count: inserted.length },
    });

    res.status(201).json({
      success: true,
      importedCount: inserted.length,
    });
  } catch (error) {
    next(error);
  }
});
