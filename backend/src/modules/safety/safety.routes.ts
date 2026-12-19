import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  EquipmentModel,
  TemperatureLogModel,
  HoldTimerModel,
  OilLogModel,
  ComplianceDocModel,
} from './SafetyModels.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';

export const safetyRouter = Router();

safetyRouter.use(requireAuth, requireOrgMember);

// --- Cold-Room Guard ---
safetyRouter.get('/equipment', requirePermission('safety:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const items = await EquipmentModel.find({ organizationId: orgId, isActive: true }).sort({ name: 1 }).lean().exec();
    res.json({ success: true, data: items.map((i) => ({ ...i, id: i._id })) });
  } catch (error) {
    next(error);
  }
});

safetyRouter.post('/equipment', requirePermission('safety:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        name: z.string().min(1).trim(),
        equipmentType: z.enum(['chiller', 'freezer', 'cold_room', 'hot_hold', 'other']).default('cold_room'),
        minTempC: z.number(),
        maxTempC: z.number(),
      })
      .parse(req.body);

    if (body.minTempC >= body.maxTempC) {
      throw new BadRequestError('minTempC must be less than maxTempC');
    }

    const eq = await EquipmentModel.create({ ...body, organizationId: orgId, createdBy: userId });
    res.status(201).json({ success: true, data: { ...eq.toObject(), id: eq._id } });
  } catch (error) {
    next(error);
  }
});

safetyRouter.get('/temperatures', requirePermission('safety:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const rawBranchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const filter: any = { organizationId: orgId };
    if (rawBranchId && mongoose.Types.ObjectId.isValid(rawBranchId)) {
      filter.branchId = rawBranchId;
    }
    const logs = await TemperatureLogModel.find(filter).sort({ recordedAt: -1 }).limit(100).lean().exec();
    res.json({ success: true, data: logs.map((l) => ({ ...l, id: l._id })) });
  } catch (error) {
    next(error);
  }
});

safetyRouter.post('/temperatures', requirePermission('safety:log'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        equipmentId: z.string(),
        tempC: z.number(),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    if (!mongoose.Types.ObjectId.isValid(body.equipmentId)) throw new BadRequestError('Invalid equipment ID');
    const eq = await EquipmentModel.findOne({ _id: body.equipmentId, organizationId: orgId }).lean().exec();
    if (!eq) throw new NotFoundError('Equipment not found in this organization');

    const isBreach = body.tempC < eq.minTempC || body.tempC > eq.maxTempC;
    const log = await TemperatureLogModel.create({
      organizationId: orgId,
      branchId: eq.branchId,
      equipmentId: eq._id,
      equipmentName: eq.name,
      tempC: body.tempC,
      isBreach,
      notes: body.notes,
      recordedAt: new Date(),
      recordedBy: userId,
    });

    res.status(201).json({ success: true, data: { ...log.toObject(), id: log._id } });
  } catch (error) {
    next(error);
  }
});

// --- Hold-Clock ---
safetyRouter.get('/hold-timers', requirePermission('safety:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const rawBranchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const filter: any = { organizationId: orgId };
    if (rawBranchId && mongoose.Types.ObjectId.isValid(rawBranchId)) {
      filter.branchId = rawBranchId;
    }
    const timers = await HoldTimerModel.find(filter).sort({ createdAt: -1 }).limit(50).lean().exec();
    res.json({
      success: true,
      data: timers.map((t) => ({ ...t, id: t._id })),
      disclaimer: 'Hold-Clock tracks user-configured timers only. Food handling decisions remain with qualified staff.',
    });
  } catch (error) {
    next(error);
  }
});

safetyRouter.post('/hold-timers', requirePermission('safety:log'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        itemName: z.string().min(1).trim(),
        durationMinutes: z.number().int().min(1).max(1440),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + body.durationMinutes * 60000);
    const timer = await HoldTimerModel.create({
      ...body,
      organizationId: orgId,
      startedAt,
      expiresAt,
      status: 'active',
      createdBy: userId,
    });
    res.status(201).json({ success: true, data: { ...timer.toObject(), id: timer._id } });
  } catch (error) {
    next(error);
  }
});

// --- Frying-Oil Tracker ---
safetyRouter.get('/oil-logs', requirePermission('safety:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const logs = await OilLogModel.find({ organizationId: orgId }).sort({ recordedAt: -1 }).limit(100).lean().exec();
    res.json({ success: true, data: logs.map((l) => ({ ...l, id: l._id })) });
  } catch (error) {
    next(error);
  }
});

safetyRouter.post('/oil-logs', requirePermission('safety:log'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        fryerName: z.string().min(1).trim(),
        actionType: z.enum(['usage', 'inspection', 'test_reading', 'replacement', 'disposal']),
        readingValue: z.string().trim().optional().default(''),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const log = await OilLogModel.create({ ...body, organizationId: orgId, recordedAt: new Date(), recordedBy: userId });
    res.status(201).json({ success: true, data: { ...log.toObject(), id: log._id } });
  } catch (error) {
    next(error);
  }
});

// --- Compliance Binder ---
safetyRouter.get('/compliance-docs', requirePermission('safety:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const docs = await ComplianceDocModel.find({ organizationId: orgId }).sort({ createdAt: -1 }).lean().exec();
    res.json({
      success: true,
      data: docs.map((d) => ({ ...d, id: d._id })),
      disclaimer: 'Verify all requirements against current FSSAI and applicable local rules. FreshLoop does not certify regulatory compliance.',
    });
  } catch (error) {
    next(error);
  }
});

safetyRouter.post('/compliance-docs', requirePermission('safety:manage'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const body = z
      .object({
        category: z.enum(['Licence', 'Cleaning Record', 'Hygiene Record', 'Temperature Record', 'Pest Control', 'Training Record', 'Checklist']),
        title: z.string().min(2).trim(),
        documentId: z.string().optional(),
        expiryDate: z.string().optional(),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const doc = await ComplianceDocModel.create({
      organizationId: orgId,
      category: body.category,
      title: body.title,
      documentId: body.documentId && mongoose.Types.ObjectId.isValid(body.documentId) ? body.documentId : undefined,
      expiryDate: body.expiryDate ? new Date(body.expiryDate) : undefined,
      notes: body.notes,
      uploadedBy: userId,
    });
    res.status(201).json({ success: true, data: { ...doc.toObject(), id: doc._id } });
  } catch (error) {
    next(error);
  }
});

// --- Batch & Recall-Lite Traceability ---
safetyRouter.get('/trace/:batchId', requirePermission('safety:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { batchId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(batchId)) throw new BadRequestError('Invalid batch ID');

    const batch = await InventoryBatchModel.findOne({ _id: batchId, organizationId: orgId })
      .populate('ingredientId', 'name baseUnit')
      .lean()
      .exec();
    if (!batch) throw new NotFoundError('Batch not found in this organization');

    const [movements, wasteEvents, linkedPurchase] = await Promise.all([
      StockMovementModel.find({ organizationId: orgId, batchId: batch._id }).sort({ occurredAt: 1 }).lean().exec(),
      WasteEventModel.find({ organizationId: orgId, batchId: batch._id }).sort({ recordedAt: 1 }).lean().exec(),
      batch.deliveryReference
        ? PurchaseModel.findOne({ organizationId: orgId, invoiceNumber: batch.deliveryReference }).lean().exec()
        : Promise.resolve(null),
    ]);

    res.json({
      success: true,
      data: {
        batch: { ...batch, id: batch._id },
        supplier: batch.supplier || linkedPurchase?.supplierName || 'Unknown',
        linkedPurchase: linkedPurchase ? { id: linkedPurchase._id, invoiceNumber: linkedPurchase.invoiceNumber, invoiceDate: linkedPurchase.invoiceDate } : null,
        movements: movements.map((m) => ({ id: m._id, type: m.type, quantity: m.quantity, unit: m.unit, occurredAt: m.occurredAt, reason: m.reason })),
        wasteEvents: wasteEvents.map((w) => ({ id: w._id, quantity: w.quantity, unit: w.unit, reason: w.reason, recordedAt: w.recordedAt })),
      },
    });
  } catch (error) {
    next(error);
  }
});

// --- What-If Simulator ---
safetyRouter.post('/what-if', requirePermission('intelligence:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const body = z
      .object({
        wasteReductionPct: z.number().min(0).max(100).default(20),
        purchaseQtyChangePct: z.number().min(-50).max(50).default(0),
        supplierPriceChangePct: z.number().min(-30).max(50).default(0),
      })
      .parse(req.body || {});

    const cutoff = new Date(Date.now() - 30 * 86400000);
    const [waste30d, purchases30d] = await Promise.all([
      WasteEventModel.find({ organizationId: orgId, recordedAt: { $gte: cutoff } }).lean().exec(),
      PurchaseModel.find({ organizationId: orgId, status: 'confirmed', invoiceDate: { $gte: cutoff } }).lean().exec(),
    ]);

    const baselineWasteCost = Math.round(waste30d.reduce((s, w) => s + (w.estimatedCost || 0), 0) * 100) / 100;
    const baselinePurchaseSpend = Math.round(purchases30d.reduce((s, p) => s + (p.total || 0), 0) * 100) / 100;

    const estimatedWasteSavings = Math.round(baselineWasteCost * (body.wasteReductionPct / 100) * 100) / 100;
    const projectedSpend =
      Math.round(
        baselinePurchaseSpend * (1 + body.purchaseQtyChangePct / 100) * (1 + body.supplierPriceChangePct / 100) * 100
      ) / 100;

    res.json({
      success: true,
      data: {
        baseline30d: {
          wasteCost: baselineWasteCost,
          purchaseSpend: baselinePurchaseSpend,
        },
        assumptions: body,
        projected30d: {
          estimatedWasteSavings,
          projectedPurchaseSpend: projectedSpend,
          netSpendDelta: Math.round((projectedSpend - baselinePurchaseSpend - estimatedWasteSavings) * 100) / 100,
        },
        disclaimer: 'Scenario outputs are illustrative estimates based on the last 30 days of recorded data and do not guarantee savings.',
      },
    });
  } catch (error) {
    next(error);
  }
});
