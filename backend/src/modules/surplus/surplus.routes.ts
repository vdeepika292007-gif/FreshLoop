import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  SurplusItemModel,
  SURPLUS_DISPOSITIONS,
  SURPLUS_STATUSES,
  SurplusStatus,
  VALID_SURPLUS_TRANSITIONS,
} from './SurplusItem.model.js';
import { CommunityPartnerModel } from './Partner.model.js';
import { LeftoverModel } from './Leftover.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const surplusRouter = Router();

surplusRouter.use(requireAuth, requireOrgMember);

// --- Surplus Items ---
surplusRouter.get('/items', requirePermission('surplus:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const items = await SurplusItemModel.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(100).lean().exec();
    res.json({ success: true, data: items.map((i) => ({ ...i, id: i._id })) });
  } catch (error) {
    next(error);
  }
});

surplusRouter.post('/items', requirePermission('surplus:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        itemName: z.string().min(1).trim(),
        description: z.string().trim().optional().default(''),
        quantity: z.number().positive(),
        unit: z.string().min(1).trim(),
        source: z.string().trim().optional().default('Kitchen Prep'),
        preparedAt: z.string().optional(),
        availableUntil: z.string().optional(),
        storageInfo: z.string().trim().optional().default(''),
        dietaryType: z.enum(['veg', 'non_veg', 'vegan', 'mixed']).optional().default('veg'),
        allergens: z.string().trim().optional().default(''),
        packaging: z.string().trim().optional().default(''),
        pickupInstructions: z.string().trim().optional().default(''),
        qualityNotes: z.string().trim().optional().default(''),
        disposition: z.enum(SURPLUS_DISPOSITIONS).default('community_redistribution'),
        partnerId: z.string().optional(),
        partnerName: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    let resolvedPartnerName = body.partnerName;
    if (body.partnerId && mongoose.Types.ObjectId.isValid(body.partnerId)) {
      const partner = await CommunityPartnerModel.findOne({ _id: body.partnerId, organizationId: orgId }).lean().exec();
      if (!partner) throw new NotFoundError('Community partner not found in this organization');
      resolvedPartnerName = partner.name;
    }

    const item = await SurplusItemModel.create({
      organizationId: orgId,
      itemName: body.itemName,
      description: body.description,
      quantity: body.quantity,
      unit: body.unit,
      source: body.source,
      preparedAt: body.preparedAt ? new Date(body.preparedAt) : undefined,
      availableUntil: body.availableUntil ? new Date(body.availableUntil) : undefined,
      storageInfo: body.storageInfo,
      dietaryType: body.dietaryType,
      allergens: body.allergens,
      packaging: body.packaging,
      pickupInstructions: body.pickupInstructions,
      qualityNotes: body.qualityNotes,
      disposition: body.disposition,
      status: 'listed',
      partnerId: body.partnerId && mongoose.Types.ObjectId.isValid(body.partnerId) ? body.partnerId : undefined,
      partnerName: resolvedPartnerName,
      responsibleUserId: userId,
      auditHistory: [{ status: 'listed', actorId: userId, at: new Date(), note: 'Surplus item listed' }],
    });

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'SURPLUS_ITEM_LISTED',
      entityType: 'SurplusItem',
      entityId: item._id.toString(),
      metadata: { itemName: item.itemName, disposition: item.disposition },
    });

    res.status(201).json({ success: true, data: { ...item.toObject(), id: item._id } });
  } catch (error) {
    next(error);
  }
});

surplusRouter.patch('/items/:id/transition', requirePermission('surplus:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid surplus item ID');

    const body = z
      .object({
        status: z.enum(SURPLUS_STATUSES),
        note: z.string().trim().optional(),
        collectionDetails: z.string().trim().optional(),
        handoverNotes: z.string().trim().optional(),
        reviewChecklist: z
          .object({
            storageVerified: z.boolean().optional(),
            packagingIntact: z.boolean().optional(),
            operatorApproved: z.boolean().optional(),
          })
          .optional(),
      })
      .parse(req.body);

    const item = await SurplusItemModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!item) throw new NotFoundError('Surplus item not found');

    const allowedNext = VALID_SURPLUS_TRANSITIONS[item.status as SurplusStatus] || [];
    if (!allowedNext.includes(body.status)) {
      throw new BadRequestError(`Invalid surplus transition from '${item.status}' to '${body.status}'`);
    }

    item.status = body.status;
    if (body.collectionDetails !== undefined) item.collectionDetails = body.collectionDetails;
    if (body.handoverNotes !== undefined) item.handoverNotes = body.handoverNotes;
    if (body.reviewChecklist) {
      item.reviewChecklist = {
        storageVerified: body.reviewChecklist.storageVerified ?? item.reviewChecklist.storageVerified,
        packagingIntact: body.reviewChecklist.packagingIntact ?? item.reviewChecklist.packagingIntact,
        operatorApproved: body.reviewChecklist.operatorApproved ?? item.reviewChecklist.operatorApproved,
      };
    }
    item.auditHistory.push({ status: body.status, actorId: userId, at: new Date(), note: body.note || `Moved to ${body.status}` });
    await item.save();

    res.json({ success: true, data: { ...item.toObject(), id: item._id } });
  } catch (error) {
    next(error);
  }
});

// --- Community Partners ---
surplusRouter.get('/partners', requirePermission('surplus:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const partners = await CommunityPartnerModel.find({ organizationId: orgId }).sort({ name: 1 }).lean().exec();
    res.json({ success: true, data: partners.map((p) => ({ ...p, id: p._id })) });
  } catch (error) {
    next(error);
  }
});

surplusRouter.post('/partners', requirePermission('surplus:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        name: z.string().min(2).trim(),
        type: z.enum(['NGO', 'Community Kitchen', 'Organic Recovery', 'Discount Channel']).default('NGO'),
        contactName: z.string().trim().optional().default(''),
        phone: z.string().trim().optional().default(''),
        email: z.string().trim().optional().default(''),
        area: z.string().trim().optional().default(''),
        verificationNotes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const partner = await CommunityPartnerModel.create({
      ...body,
      organizationId: orgId,
      verificationStatus: 'unverified',
      isSample: false,
      createdBy: userId,
    });
    res.status(201).json({ success: true, data: { ...partner.toObject(), id: partner._id } });
  } catch (error) {
    next(error);
  }
});

// --- Leftovers ---
surplusRouter.get('/leftovers', requirePermission('surplus:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const leftovers = await LeftoverModel.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(100).lean().exec();
    res.json({ success: true, data: leftovers.map((l) => ({ ...l, id: l._id })) });
  } catch (error) {
    next(error);
  }
});

surplusRouter.post('/leftovers', requirePermission('waste:log'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        itemName: z.string().min(1).trim(),
        quantity: z.number().positive(),
        unit: z.string().min(1).trim(),
        preparedAt: z.string().optional(),
        storageInfo: z.string().trim().optional().default(''),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const leftover = await LeftoverModel.create({
      organizationId: orgId,
      itemName: body.itemName,
      quantity: body.quantity,
      unit: body.unit,
      preparedAt: body.preparedAt ? new Date(body.preparedAt) : undefined,
      storageInfo: body.storageInfo,
      reviewStatus: 'pending_review',
      notes: body.notes,
      recordedBy: userId,
    });
    res.status(201).json({ success: true, data: { ...leftover.toObject(), id: leftover._id } });
  } catch (error) {
    next(error);
  }
});

surplusRouter.patch('/leftovers/:id', requirePermission('surplus:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid leftover ID');
    const body = z
      .object({
        reviewStatus: z.enum(['pending_review', 'approved_for_reuse', 'routed_to_surplus', 'discarded']),
        notes: z.string().trim().optional(),
      })
      .parse(req.body);

    const leftover = await LeftoverModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!leftover) throw new NotFoundError('Leftover record not found');

    leftover.reviewStatus = body.reviewStatus;
    if (body.notes !== undefined) leftover.notes = body.notes;
    await leftover.save();

    res.json({ success: true, data: { ...leftover.toObject(), id: leftover._id } });
  } catch (error) {
    next(error);
  }
});
