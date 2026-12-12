import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ReceivingCheckModel, RESOLUTION_STATUSES } from './ReceivingCheck.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const receivingRouter = Router();

receivingRouter.use(requireAuth, requireOrgMember);

const receivingItemSchema = z.object({
  ingredientId: z.string().optional(),
  itemName: z.string().min(1).trim(),
  billedQty: z.number().min(0),
  receivedQty: z.number().min(0),
  unit: z.string().min(1).trim(),
  damagedQty: z.number().min(0).optional().default(0),
  qualityIssue: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

const createReceivingSchema = z.object({
  branchId: z.string().optional(),
  purchaseId: z.string().optional(),
  supplierId: z.string().optional(),
  supplierName: z.string().min(1).trim(),
  invoiceNumber: z.string().trim().optional().default(''),
  photoDocumentId: z.string().optional(),
  notes: z.string().trim().optional().default(''),
  items: z.array(receivingItemSchema).min(1),
});

receivingRouter.get('/', requirePermission('receiving:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { hasDiscrepancy, resolutionStatus } = req.query as Record<string, string | undefined>;
    const filter: Record<string, any> = { organizationId: orgId };
    if (hasDiscrepancy === 'true') filter.hasDiscrepancy = true;
    if (resolutionStatus && RESOLUTION_STATUSES.includes(resolutionStatus as any)) {
      filter.resolutionStatus = resolutionStatus;
    }

    const checks = await ReceivingCheckModel.find(filter)
      .sort({ checkedAt: -1 })
      .limit(100)
      .lean()
      .exec();

    res.json({
      success: true,
      data: checks.map((c) => ({ ...c, id: c._id })),
    });
  } catch (error) {
    next(error);
  }
});

receivingRouter.post('/', requirePermission('receiving:check'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const data = createReceivingSchema.parse(req.body);

    let purchaseIdObj: mongoose.Types.ObjectId | undefined;
    let supplierIdObj: mongoose.Types.ObjectId | undefined =
      data.supplierId && mongoose.Types.ObjectId.isValid(data.supplierId)
        ? new mongoose.Types.ObjectId(data.supplierId)
        : undefined;
    let resolvedSupplierName = data.supplierName;
    let resolvedInvoiceNumber = data.invoiceNumber;

    if (data.purchaseId) {
      if (!mongoose.Types.ObjectId.isValid(data.purchaseId)) {
        throw new BadRequestError('Invalid purchase ID');
      }
      const purchase = await PurchaseModel.findOne({ _id: data.purchaseId, organizationId: orgId }).lean().exec();
      if (!purchase) throw new NotFoundError('Purchase not found in this organization');
      purchaseIdObj = purchase._id as mongoose.Types.ObjectId;
      const existingCheck = await ReceivingCheckModel.findOne({
        organizationId: orgId,
        purchaseId: purchaseIdObj,
      })
        .lean()
        .exec();
      if (existingCheck) {
        throw new ConflictError('A receiving check has already been recorded for this delivery');
      }
      supplierIdObj = supplierIdObj || (purchase.supplierId as mongoose.Types.ObjectId | undefined);
      resolvedSupplierName = purchase.supplierName;
      resolvedInvoiceNumber = resolvedInvoiceNumber || purchase.invoiceNumber;
    }

    const computedItems = data.items.map((item) => {
      const discrepancyQty = Math.round((item.receivedQty - item.billedQty) * 1000) / 1000;
      return {
        ingredientId:
          item.ingredientId && mongoose.Types.ObjectId.isValid(item.ingredientId)
            ? new mongoose.Types.ObjectId(item.ingredientId)
            : undefined,
        itemName: item.itemName,
        billedQty: item.billedQty,
        receivedQty: item.receivedQty,
        unit: item.unit,
        discrepancyQty,
        damagedQty: item.damagedQty || 0,
        qualityIssue: item.qualityIssue || '',
        notes: item.notes || '',
      };
    });

    const hasDiscrepancy = computedItems.some(
      (i) => i.discrepancyQty !== 0 || i.damagedQty > 0 || Boolean(i.qualityIssue)
    );

    const check = await ReceivingCheckModel.create({
      organizationId: orgId,
      branchId:
        data.branchId && mongoose.Types.ObjectId.isValid(data.branchId)
          ? new mongoose.Types.ObjectId(data.branchId)
          : undefined,
      purchaseId: purchaseIdObj,
      supplierId: supplierIdObj,
      supplierName: resolvedSupplierName,
      invoiceNumber: resolvedInvoiceNumber,
      checkedBy: userId,
      checkedAt: new Date(),
      items: computedItems,
      photoDocumentId:
        data.photoDocumentId && mongoose.Types.ObjectId.isValid(data.photoDocumentId)
          ? new mongoose.Types.ObjectId(data.photoDocumentId)
          : undefined,
      hasDiscrepancy,
      resolutionStatus: hasDiscrepancy ? 'open' : 'resolved',
      notes: data.notes,
    });

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'RECEIVING_CHECK_CREATED',
      entityType: 'ReceivingCheck',
      entityId: check._id.toString(),
      metadata: { hasDiscrepancy, supplierName: check.supplierName, invoiceNumber: check.invoiceNumber },
    });

    res.status(201).json({
      success: true,
      data: { ...check.toObject(), id: check._id },
    });
  } catch (error) {
    next(error);
  }
});

receivingRouter.patch(
  '/:id/resolution',
  requirePermission('receiving:check'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid receiving check ID');
      }

      const body = z
        .object({
          resolutionStatus: z.enum(RESOLUTION_STATUSES),
          resolutionNotes: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      const check = await ReceivingCheckModel.findOneAndUpdate(
        { _id: id, organizationId: orgId },
        { $set: { resolutionStatus: body.resolutionStatus, resolutionNotes: body.resolutionNotes } },
        { new: true }
      ).exec();

      if (!check) {
        throw new NotFoundError('Receiving check not found in this organization');
      }

      await logAuditEvent({
        organizationId: orgId,
        actorId: userId,
        action: 'RECEIVING_DISCREPANCY_UPDATED',
        entityType: 'ReceivingCheck',
        entityId: check._id.toString(),
        metadata: { resolutionStatus: body.resolutionStatus },
      });

      res.json({ success: true, data: { ...check.toObject(), id: check._id } });
    } catch (error) {
      next(error);
    }
  }
);
