import { Router, Request, Response, NextFunction } from 'express';
import { AuditEventModel } from './AuditEvent.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';

export const auditRouter = Router();

auditRouter.use(requireAuth, requireOrgMember, requireRole(['owner', 'admin', 'manager']));

auditRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const { action, entityType, page = '1', limit = '40' } = req.query;

    const filter: any = { organizationId: orgId };
    if (action && typeof action === 'string') filter.action = action;
    if (entityType && typeof entityType === 'string') filter.entityType = entityType;

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 40));
    const skip = (pageNum - 1) * limitNum;

    const total = await AuditEventModel.countDocuments(filter);
    const events = await AuditEventModel.find(filter)
      .populate('actorId', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean()
      .exec();

    res.json({
      success: true,
      data: events.map((e) => {
        const actor = e.actorId as any;
        return {
          id: e._id,
          action: e.action,
          entityType: e.entityType,
          entityId: e.entityId,
          metadata: e.metadata,
          actorName: actor?.name || 'System',
          actorEmail: actor?.email || '',
          createdAt: e.createdAt,
        };
      }),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    next(error);
  }
});
