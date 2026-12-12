import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { DayCloseModel } from './DayClose.model.js';
import { BranchModel } from '../branches/Branch.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, ConflictError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const dayCloseRouter = Router();

dayCloseRouter.use(requireAuth, requireOrgMember);

const dayCloseSchema = z.object({
  branchId: z.string().optional(),
  closeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'closeDate must be YYYY-MM-DD'),
  salesTotal: z.number().min(0),
  coversCount: z.number().int().min(0).optional(),
  importantLeftovers: z.string().trim().optional().default(''),
  majorWasteEvents: z.string().trim().optional().default(''),
  operationalExceptions: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
  status: z.enum(['draft', 'submitted']).default('draft'),
});

dayCloseRouter.get('/', requirePermission('day_close:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const records = await DayCloseModel.find({ organizationId: orgId })
      .sort({ closeDate: -1 })
      .limit(60)
      .lean()
      .exec();

    const data = records.map((rec, idx) => {
      const prior = records[idx + 1] || null;
      return {
        ...rec,
        id: rec._id,
        priorComparison: prior
          ? {
              priorDate: prior.closeDate,
              priorSalesTotal: prior.salesTotal,
              salesDelta: Math.round((rec.salesTotal - prior.salesTotal) * 100) / 100,
            }
          : null,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

dayCloseRouter.post('/', requirePermission('day_close:draft'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const data = dayCloseSchema.parse(req.body);

    if (data.status === 'submitted') {
      const role = req.membership?.role;
      if (role === 'staff' || role === 'viewer' || role === 'receiving') {
        throw new BadRequestError('Only manager, admin, or owner can submit a final Day Close (staff may save drafts)');
      }
    }

    let branchObjId: mongoose.Types.ObjectId | null = null;
    if (data.branchId && mongoose.Types.ObjectId.isValid(data.branchId)) {
      branchObjId = new mongoose.Types.ObjectId(data.branchId);
    } else {
      const defaultBranch = await BranchModel.findOne({ organizationId: orgId, isDefault: true }).lean().exec();
      if (defaultBranch) branchObjId = defaultBranch._id as mongoose.Types.ObjectId;
    }

    const existingRecord = await DayCloseModel.findOne({
      organizationId: orgId,
      branchId: branchObjId,
      closeDate: data.closeDate,
    })
      .lean()
      .exec();

    if (existingRecord && existingRecord.status === 'submitted') {
      throw new ConflictError(`Day Close for ${data.closeDate} has already been submitted`);
    }

    const updateFields: Record<string, any> = {
      salesTotal: data.salesTotal,
      coversCount: data.coversCount,
      importantLeftovers: data.importantLeftovers,
      majorWasteEvents: data.majorWasteEvents,
      operationalExceptions: data.operationalExceptions,
      notes: data.notes,
      status: data.status,
      ...(data.status === 'submitted' ? { submittedBy: userId, submittedAt: new Date() } : {}),
    };

    const record = await DayCloseModel.findOneAndUpdate(
      { organizationId: orgId, branchId: branchObjId, closeDate: data.closeDate },
      {
        $set: updateFields,
        $setOnInsert: { createdBy: userId },
      },
      { upsert: true, new: true }
    ).exec();

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: data.status === 'submitted' ? 'DAY_CLOSE_SUBMITTED' : 'DAY_CLOSE_DRAFT_SAVED',
      entityType: 'DayClose',
      entityId: record._id.toString(),
      metadata: { closeDate: record.closeDate, salesTotal: record.salesTotal, status: record.status },
    });

    res.status(201).json({ success: true, data: { ...record.toObject(), id: record._id } });
  } catch (error) {
    next(error);
  }
});
