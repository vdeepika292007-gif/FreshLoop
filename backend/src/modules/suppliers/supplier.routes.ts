import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SupplierModel } from './Supplier.model.js';
import { SupplierCreditModel } from './SupplierCredit.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { ReceivingCheckModel } from '../receiving/ReceivingCheck.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { requireAuth, requireOrgMember, requireRole, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const supplierRouter = Router();

supplierRouter.use(requireAuth, requireOrgMember);

const createSupplierSchema = z.object({
  name: z.string().min(2, 'Supplier name is required').trim(),
  contactName: z.string().trim().optional(),
  email: z.string().email('Please enter a valid email address').optional().or(z.literal('')),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  category: z.string().trim().optional(),
  leadTimeDays: z.number().min(0).max(90).optional(),
  notes: z.string().trim().optional(),
});

const updateSupplierSchema = createSupplierSchema.partial().extend({
  isActive: z.boolean().optional(),
});

// 1. List suppliers
supplierRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const includeInactive = req.query.includeInactive === 'true';

    const filter: any = { organizationId: orgId };
    if (!includeInactive) filter.isActive = true;

    const suppliers = await SupplierModel.find(filter).sort({ name: 1 }).lean().exec();

    res.json({
      success: true,
      data: suppliers.map((s) => ({
        id: s._id,
        name: s.name,
        contactName: s.contactName,
        email: s.email,
        phone: s.phone,
        address: s.address || '',
        category: s.category,
        leadTimeDays: s.leadTimeDays ?? 1,
        notes: s.notes,
        isActive: s.isActive,
        createdAt: s.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// 2. Create supplier
supplierRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = createSupplierSchema.parse(req.body);
      const orgId = req.organization!._id;

      const duplicate = await SupplierModel.findOne({
        organizationId: orgId,
        name: { $regex: `^${data.name.trim()}$`, $options: 'i' },
      }).exec();

      if (duplicate) {
        throw new ConflictError(`Supplier '${data.name}' already exists`);
      }

      const supplier = await SupplierModel.create({
        organizationId: orgId,
        name: data.name,
        contactName: data.contactName || '',
        email: data.email || '',
        phone: data.phone || '',
        address: data.address || '',
        category: data.category || 'General',
        leadTimeDays: data.leadTimeDays ?? 1,
        notes: data.notes || '',
        isActive: true,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'SUPPLIER_CREATED',
        entityType: 'Supplier',
        entityId: supplier._id.toString(),
        metadata: { name: supplier.name },
      });

      res.status(201).json({
        success: true,
        message: 'Supplier created successfully',
        data: {
          id: supplier._id,
          name: supplier.name,
          contactName: supplier.contactName,
          email: supplier.email,
          phone: supplier.phone,
          address: supplier.address || '',
          category: supplier.category,
          leadTimeDays: supplier.leadTimeDays,
          notes: supplier.notes,
          isActive: supplier.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 2b. Supplier Scorecard (computed from purchases + receiving checks)
supplierRouter.get('/scorecards', requirePermission('suppliers:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const [suppliers, purchases, checks, batches] = await Promise.all([
      SupplierModel.find({ organizationId: orgId, isActive: true }).lean().exec(),
      PurchaseModel.find({ organizationId: orgId, status: 'confirmed' }).lean().exec(),
      ReceivingCheckModel.find({ organizationId: orgId }).lean().exec(),
      InventoryBatchModel.find({ organizationId: orgId }).lean().exec(),
    ]);

    const scorecards = suppliers.map((s) => {
      const supChecks = checks.filter(
        (c) => (c.supplierId && c.supplierId.toString() === s._id.toString()) || c.supplierName === s.name
      );
      const supPurchases = purchases.filter(
        (p) => (p.supplierId && p.supplierId.toString() === s._id.toString()) || p.supplierName === s.name
      );
      const supBatches = batches.filter((b) => b.supplier === s.name);

      const sampleSize = Math.max(supChecks.length, supPurchases.length, supBatches.length);
      const discrepancyCount = supChecks.filter((c) => c.hasDiscrepancy).length;
      const qualityIssuesCount = supChecks.filter((c) =>
        (c.items || []).some((i: any) => Boolean(i.qualityIssue) || (i.damagedQty || 0) > 0)
      ).length;

      const hasEnoughHistory = sampleSize >= 3;
      const deliveryAccuracyPct =
        supChecks.length > 0
          ? Math.round(((supChecks.length - discrepancyCount) / supChecks.length) * 1000) / 10
          : null;

      return {
        supplierId: s._id,
        supplierName: s.name,
        category: s.category,
        sampleSize,
        receivingChecksCount: supChecks.length,
        confirmedPurchasesCount: supPurchases.length,
        discrepancyCount,
        qualityIssuesCount,
        deliveryAccuracyPct: hasEnoughHistory ? deliveryAccuracyPct : null,
        status: hasEnoughHistory
          ? discrepancyCount > 0
            ? 'Needs Review'
            : 'Reliable'
          : 'Not enough history',
      };
    });

    res.json({ success: true, data: scorecards });
  } catch (error) {
    next(error);
  }
});

// 2c. Supplier Credit Ledger
supplierRouter.get('/credits', requirePermission('suppliers:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const credits = await SupplierCreditModel.find({ organizationId: orgId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
      .exec();
    res.json({ success: true, data: credits.map((c) => ({ ...c, id: c._id })) });
  } catch (error) {
    next(error);
  }
});

supplierRouter.post('/credits', requirePermission('suppliers:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        supplierId: z.string().optional(),
        supplierName: z.string().min(1).trim(),
        receivingCheckId: z.string().optional(),
        purchaseId: z.string().optional(),
        amount: z.number().positive(),
        reason: z.string().min(2).trim(),
        reference: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const credit = await SupplierCreditModel.create({
      organizationId: orgId,
      supplierId: body.supplierId && mongoose.Types.ObjectId.isValid(body.supplierId) ? body.supplierId : undefined,
      supplierName: body.supplierName,
      receivingCheckId: body.receivingCheckId && mongoose.Types.ObjectId.isValid(body.receivingCheckId) ? body.receivingCheckId : undefined,
      purchaseId: body.purchaseId && mongoose.Types.ObjectId.isValid(body.purchaseId) ? body.purchaseId : undefined,
      amount: body.amount,
      reason: body.reason,
      reference: body.reference,
      status: 'requested',
      createdBy: userId,
    });

    res.status(201).json({ success: true, data: { ...credit.toObject(), id: credit._id } });
  } catch (error) {
    next(error);
  }
});

supplierRouter.patch('/credits/:creditId', requirePermission('suppliers:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { creditId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(creditId)) throw new BadRequestError('Invalid credit ID');
    const body = z.object({ status: z.enum(['requested', 'approved', 'settled', 'rejected']) }).parse(req.body);
    const updated = await SupplierCreditModel.findOneAndUpdate(
      { _id: creditId, organizationId: orgId },
      { $set: { status: body.status } },
      { new: true }
    ).exec();
    if (!updated) throw new NotFoundError('Supplier credit not found');
    res.json({ success: true, data: { ...updated.toObject(), id: updated._id } });
  } catch (error) {
    next(error);
  }
});

// 3. Update supplier
supplierRouter.patch(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid supplier ID');
      }
      const data = updateSupplierSchema.parse(req.body);
      const orgId = req.organization!._id;

      const supplier = await SupplierModel.findOne({ _id: id, organizationId: orgId }).exec();
      if (!supplier) {
        throw new NotFoundError('Supplier not found');
      }

      Object.assign(supplier, data);
      await supplier.save();

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'SUPPLIER_UPDATED',
        entityType: 'Supplier',
        entityId: supplier._id.toString(),
        metadata: data,
      });

      res.json({
        success: true,
        message: 'Supplier updated successfully',
        data: {
          id: supplier._id,
          name: supplier.name,
          contactName: supplier.contactName,
          email: supplier.email,
          phone: supplier.phone,
          address: supplier.address || '',
          category: supplier.category,
          leadTimeDays: supplier.leadTimeDays,
          notes: supplier.notes,
          isActive: supplier.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 4. Safe Delete / Deactivate supplier (preserves historical purchase references)
supplierRouter.delete(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid supplier ID');
      }
      const orgId = req.organization!._id;
      const supplier = await SupplierModel.findOne({ _id: id, organizationId: orgId }).exec();
      if (!supplier) {
        throw new NotFoundError('Supplier not found');
      }

      const hasPurchases = await PurchaseModel.exists({ organizationId: orgId, supplierId: supplier._id });
      if (hasPurchases) {
        supplier.isActive = false;
        await supplier.save();
        await logAuditEvent({
          organizationId: orgId,
          actorId: req.user!._id,
          action: 'SUPPLIER_DEACTIVATED',
          entityType: 'Supplier',
          entityId: supplier._id.toString(),
          metadata: { reason: 'Referenced by historical purchases' },
        });
        res.json({
          success: true,
          deactivated: true,
          message: 'Supplier has historical purchases and was deactivated instead of deleted.',
        });
        return;
      }

      await SupplierModel.deleteOne({ _id: supplier._id, organizationId: orgId }).exec();
      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'SUPPLIER_DELETED',
        entityType: 'Supplier',
        entityId: supplier._id.toString(),
        metadata: { name: supplier.name },
      });

      res.json({ success: true, deleted: true, message: 'Supplier deleted successfully.' });
    } catch (error) {
      next(error);
    }
  }
);
