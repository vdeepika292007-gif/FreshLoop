import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuditEventModel } from './AuditEvent.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';

export const auditRouter = Router();

auditRouter.use(requireAuth, requireOrgMember, requireRole(['owner', 'admin', 'manager']));

function buildAuditFilter(orgId: mongoose.Types.ObjectId, query: Request['query']) {
  const { action, entityType, actorId, startDate, endDate, search } = query;
  const filter: any = { organizationId: orgId };
  if (action && typeof action === 'string' && action !== 'all') filter.action = action;
  if (entityType && typeof entityType === 'string' && entityType !== 'all') filter.entityType = entityType;
  if (actorId && typeof actorId === 'string' && mongoose.Types.ObjectId.isValid(actorId)) {
    filter.actorId = new mongoose.Types.ObjectId(actorId);
  }
  if ((startDate && typeof startDate === 'string') || (endDate && typeof endDate === 'string')) {
    filter.createdAt = {};
    if (startDate && typeof startDate === 'string') filter.createdAt.$gte = new Date(startDate);
    if (endDate && typeof endDate === 'string') {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  if (search && typeof search === 'string' && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { action: { $regex: escaped, $options: 'i' } },
      { entityType: { $regex: escaped, $options: 'i' } },
      { entityId: { $regex: escaped, $options: 'i' } },
    ];
  }
  return filter;
}

auditRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const { page = '1', limit = '40' } = req.query;

    const filter = buildAuditFilter(orgId, req.query);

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

auditRouter.get('/export.csv', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const filter = buildAuditFilter(orgId, req.query);
    const events = await AuditEventModel.find(filter)
      .populate('actorId', 'name email')
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean()
      .exec();

    const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Timestamp', 'Action', 'Entity Type', 'Entity ID', 'Actor', 'Actor Email', 'Metadata'];
    const rows = events.map((e: any) => [
      new Date(e.createdAt).toISOString(),
      e.action,
      e.entityType,
      e.entityId || '',
      e.actorId?.name || 'System',
      e.actorId?.email || '',
      e.metadata ? JSON.stringify(e.metadata) : '',
    ]);
    const csv = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="freshloop_audit_trail.csv"');
    res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
});
