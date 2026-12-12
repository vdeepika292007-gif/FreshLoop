import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import axios from 'axios';
import { z } from 'zod';
import { PurchaseModel, PURCHASE_STATUSES } from './Purchase.model.js';
import { SupplierModel } from '../suppliers/Supplier.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { BranchModel } from '../branches/Branch.model.js';
import { DocumentModel } from '../documents/Document.model.js';
import { defaultStorageProvider } from '../documents/storageProvider.js';
import { env } from '../../config/env.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../middleware/errorHandler.js';
import { createIdempotentStockMovement, getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const purchaseRouter = Router();

purchaseRouter.use(requireAuth, requireOrgMember);

const lineItemSchema = z.object({
  rawName: z.string().min(1).trim(),
  ingredientId: z.string().optional(),
  quantity: z.number().positive(),
  unit: z.string().min(1).trim(),
  rate: z.number().min(0),
  taxAmount: z.number().min(0).optional().default(0),
});

const createPurchaseSchema = z.object({
  branchId: z.string().optional(),
  supplierId: z.string().optional(),
  supplierName: z.string().min(1).trim(),
  invoiceNumber: z.string().min(1).trim(),
  invoiceDate: z.string().or(z.date()).optional(),
  documentId: z.string().optional(),
  notes: z.string().trim().optional().default(''),
  allowDuplicateInvoice: z.boolean().optional().default(false),
  lineItems: z.array(lineItemSchema).min(1, 'At least one line item is required'),
});

const updatePurchaseSchema = createPurchaseSchema.partial();

function computeTotals(items: Array<z.infer<typeof lineItemSchema>>) {
  let subtotal = 0;
  let taxTotal = 0;
  const normalized = items.map((item) => {
    const amount = Math.round(item.quantity * item.rate * 100) / 100;
    const taxAmount = Math.round((item.taxAmount || 0) * 100) / 100;
    subtotal += amount;
    taxTotal += taxAmount;
    return {
      rawName: item.rawName,
      ingredientId: item.ingredientId && mongoose.Types.ObjectId.isValid(item.ingredientId)
        ? new mongoose.Types.ObjectId(item.ingredientId)
        : undefined,
      quantity: item.quantity,
      unit: item.unit,
      rate: item.rate,
      amount,
      taxAmount,
    };
  });
  return {
    lineItems: normalized,
    subtotal: Math.round(subtotal * 100) / 100,
    taxTotal: Math.round(taxTotal * 100) / 100,
    total: Math.round((subtotal + taxTotal) * 100) / 100,
  };
}

// 1. List purchases
purchaseRouter.get('/', requirePermission('purchasing:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { status, search, supplierId } = req.query as Record<string, string | undefined>;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const filter: Record<string, any> = { organizationId: orgId };
    if (status && PURCHASE_STATUSES.includes(status as any)) {
      filter.status = status;
    }
    if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) {
      filter.supplierId = supplierId;
    }
    if (search) {
      filter.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { supplierName: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      PurchaseModel.find(filter)
        .sort({ invoiceDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      PurchaseModel.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items.map((p) => ({
        id: p._id,
        branchId: p.branchId,
        supplierId: p.supplierId,
        supplierName: p.supplierName,
        invoiceNumber: p.invoiceNumber,
        invoiceDate: p.invoiceDate,
        documentId: p.documentId,
        lineItems: p.lineItems,
        subtotal: p.subtotal,
        taxTotal: p.taxTotal,
        total: p.total,
        status: p.status,
        notes: p.notes,
        confirmedAt: p.confirmedAt,
        voidedAt: p.voidedAt,
        voidReason: p.voidReason,
        createdAt: p.createdAt,
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
});

// 2. Get single purchase
purchaseRouter.get('/:id', requirePermission('purchasing:view'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid purchase ID');
    }

    const purchase = await PurchaseModel.findOne({ _id: id, organizationId: orgId }).lean().exec();
    if (!purchase) {
      throw new NotFoundError('Purchase not found in this organization');
    }

    res.json({
      success: true,
      data: { ...purchase, id: purchase._id },
    });
  } catch (error) {
    next(error);
  }
});

// 3. Create draft purchase (does NOT mutate stock)
purchaseRouter.post('/', requirePermission('purchasing:create'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const data = createPurchaseSchema.parse(req.body);

    // Duplicate invoice detection
    const dupQuery: Record<string, any> = {
      organizationId: orgId,
      invoiceNumber: data.invoiceNumber,
      status: { $ne: 'void' },
    };
    if (data.supplierId && mongoose.Types.ObjectId.isValid(data.supplierId)) {
      dupQuery.supplierId = data.supplierId;
    } else {
      dupQuery.supplierName = data.supplierName;
    }

    const existingDuplicate = await PurchaseModel.findOne(dupQuery).lean().exec();
    if (existingDuplicate && !data.allowDuplicateInvoice) {
      throw new ConflictError(
        `Duplicate invoice detected: Invoice ${data.invoiceNumber} already exists for ${data.supplierName}`
      );
    }

    let resolvedSupplierName = data.supplierName;
    if (data.supplierId && mongoose.Types.ObjectId.isValid(data.supplierId)) {
      const sup = await SupplierModel.findOne({ _id: data.supplierId, organizationId: orgId }).lean().exec();
      if (!sup) throw new NotFoundError('Supplier not found in this organization');
      resolvedSupplierName = sup.name;
    }

    // Validate matched ingredients belong to org
    for (const item of data.lineItems) {
      if (item.ingredientId) {
        if (!mongoose.Types.ObjectId.isValid(item.ingredientId)) {
          throw new BadRequestError(`Invalid ingredient ID: ${item.ingredientId}`);
        }
        const ing = await IngredientModel.findOne({ _id: item.ingredientId, organizationId: orgId }).lean().exec();
        if (!ing) throw new NotFoundError(`Ingredient not found: ${item.ingredientId}`);
      }
    }

    let branchId = data.branchId && mongoose.Types.ObjectId.isValid(data.branchId)
      ? new mongoose.Types.ObjectId(data.branchId)
      : undefined;
    if (!branchId) {
      const defaultBranch = await BranchModel.findOne({ organizationId: orgId, isDefault: true }).lean().exec();
      if (defaultBranch) branchId = defaultBranch._id as mongoose.Types.ObjectId;
    }

    const totals = computeTotals(data.lineItems);

    const purchase = await PurchaseModel.create({
      organizationId: orgId,
      branchId,
      supplierId: data.supplierId && mongoose.Types.ObjectId.isValid(data.supplierId)
        ? new mongoose.Types.ObjectId(data.supplierId)
        : undefined,
      supplierName: resolvedSupplierName,
      invoiceNumber: data.invoiceNumber,
      invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : new Date(),
      documentId: data.documentId && mongoose.Types.ObjectId.isValid(data.documentId)
        ? new mongoose.Types.ObjectId(data.documentId)
        : undefined,
      ...totals,
      status: 'draft',
      notes: data.notes,
      createdBy: userId,
    });

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'PURCHASE_DRAFT_CREATED',
      entityType: 'Purchase',
      entityId: purchase._id.toString(),
      metadata: { invoiceNumber: purchase.invoiceNumber, total: purchase.total },
    });

    res.status(201).json({
      success: true,
      data: { ...purchase.toObject(), id: purchase._id },
    });
  } catch (error) {
    next(error);
  }
});

// 3b. Bill Snap: extract invoice fields via internal Flask OCR (never auto-confirms)
purchaseRouter.post('/bill-snap', requirePermission('purchasing:create'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const body = z
      .object({
        documentId: z.string().optional(),
        rawText: z.string().optional(),
      })
      .parse(req.body);

    let payload: Record<string, any> = {};
    if (body.rawText) {
      payload = { rawText: body.rawText };
    } else if (body.documentId && mongoose.Types.ObjectId.isValid(body.documentId)) {
      const doc = await DocumentModel.findOne({ _id: body.documentId, organizationId: orgId }).lean().exec();
      if (!doc) throw new NotFoundError('Document not found in this organization');
      const buf = await defaultStorageProvider.read(doc.storageKey);
      payload = { mimeType: doc.mimeType, contentBase64: buf.toString('base64') };
    } else {
      throw new BadRequestError('Provide documentId or rawText for Bill Snap');
    }

    let ocrResult: any = {
      ocrAvailable: false,
      message: 'OCR service unavailable. Proceed with manual invoice entry.',
      lineItems: [],
      fieldConfidence: {},
    };

    try {
      const flaskRes = await axios.post(`${env.AI_SERVICE_URL}/api/v1/ocr/invoice`, payload, {
        headers: { 'X-Internal-Service-Key': env.AI_SERVICE_SECRET },
        timeout: env.AI_SERVICE_TIMEOUT_MS,
      });
      ocrResult = flaskRes.data;
    } catch {
      // Safe fallback when Flask AI service is offline
    }

    const [suppliers, ingredients] = await Promise.all([
      SupplierModel.find({ organizationId: orgId, isActive: true }).lean().exec(),
      IngredientModel.find({ organizationId: orgId, archivedAt: null }).lean().exec(),
    ]);

    const matchedSupplier = ocrResult.supplierName
      ? suppliers.find((s) => s.name.toLowerCase().includes(String(ocrResult.supplierName).toLowerCase()))
      : undefined;

    const matchedItems = (ocrResult.lineItems || []).map((line: any) => {
      const match = ingredients.find((i) =>
        i.name.toLowerCase().includes(String(line.rawName || '').toLowerCase()) ||
        String(line.rawName || '').toLowerCase().includes(i.name.replace(' [Sample]', '').toLowerCase())
      );
      return {
        ...line,
        ingredientId: match?._id?.toString() || '',
        matchedIngredientName: match?.name || null,
      };
    });

    res.json({
      success: true,
      data: {
        ...ocrResult,
        matchedSupplierId: matchedSupplier?._id?.toString() || '',
        lineItems: matchedItems,
        requiresOperatorReview: true,
      },
    });
  } catch (error) {
    next(error);
  }
});

// 4. Update draft purchase
purchaseRouter.patch('/:id', requirePermission('purchasing:create'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid purchase ID');
    }

    const purchase = await PurchaseModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!purchase) {
      throw new NotFoundError('Purchase not found in this organization');
    }
    if (purchase.status !== 'draft') {
      throw new BadRequestError(`Cannot edit purchase in '${purchase.status}' status`);
    }

    const data = updatePurchaseSchema.parse(req.body);
    if (data.supplierName) purchase.supplierName = data.supplierName;
    if (data.invoiceNumber) purchase.invoiceNumber = data.invoiceNumber;
    if (data.invoiceDate) purchase.invoiceDate = new Date(data.invoiceDate);
    if (data.notes !== undefined) purchase.notes = data.notes;
    if (data.documentId && mongoose.Types.ObjectId.isValid(data.documentId)) {
      purchase.documentId = new mongoose.Types.ObjectId(data.documentId);
    }
    if (data.lineItems) {
      const totals = computeTotals(data.lineItems);
      purchase.lineItems = totals.lineItems;
      purchase.subtotal = totals.subtotal;
      purchase.taxTotal = totals.taxTotal;
      purchase.total = totals.total;
    }

    await purchase.save();
    res.json({ success: true, data: { ...purchase.toObject(), id: purchase._id } });
  } catch (error) {
    next(error);
  }
});

// 5. Confirm purchase (idempotent state machine: draft -> confirming -> confirmed)
purchaseRouter.post('/:id/confirm', requirePermission('purchasing:confirm'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid purchase ID');
    }

    const existing = await PurchaseModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!existing) {
      throw new NotFoundError('Purchase not found in this organization');
    }
    if (existing.status === 'void') {
      throw new BadRequestError('Cannot confirm a voided purchase');
    }
    if (existing.status === 'confirmed') {
      res.json({
        success: true,
        alreadyConfirmed: true,
        message: 'Purchase already confirmed',
        data: { ...existing.toObject(), id: existing._id },
      });
      return;
    }

    // Conditional transition to 'confirming' (also allows safe reconciliation if interrupted in 'confirming')
    const purchase = await PurchaseModel.findOneAndUpdate(
      { _id: id, organizationId: orgId, status: { $in: ['draft', 'confirming'] } },
      { $set: { status: 'confirming' } },
      { new: true }
    ).exec();

    if (!purchase) {
      const refetched = await PurchaseModel.findOne({ _id: id, organizationId: orgId }).lean().exec();
      res.json({
        success: true,
        alreadyConfirmed: true,
        data: refetched ? { ...refetched, id: refetched._id } : null,
      });
      return;
    }

    let batchesCreated = 0;

    for (let idx = 0; idx < purchase.lineItems.length; idx++) {
      const line = purchase.lineItems[idx];
      if (!line.ingredientId) continue;

      const idempotencyKey = `purchase:${purchase._id.toString()}:line:${idx}`;
      const existingMove = await StockMovementModel.findOne({
        organizationId: orgId,
        idempotencyKey,
      }).exec();

      if (existingMove) {
        if (!line.batchId && existingMove.batchId) {
          line.batchId = existingMove.batchId;
        }
        continue;
      }

      const batchNumber = `PO-${purchase.invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 12)}-${idx + 1}`;
      const batch = await InventoryBatchModel.create({
        organizationId: orgId,
        branchId: purchase.branchId,
        ingredientId: line.ingredientId,
        batchNumber,
        receivedQuantity: line.quantity,
        currentQuantity: line.quantity,
        unit: line.unit,
        location: 'Main Storage',
        supplier: purchase.supplierName,
        deliveryReference: purchase.invoiceNumber,
        unitCost: line.rate,
        receivedAt: purchase.invoiceDate,
        dateLabelType: 'Received Date',
        notes: `Created from Purchase ${purchase.invoiceNumber}`,
        status: 'active',
        createdBy: userId,
      });

      const moveRes = await createIdempotentStockMovement({
        organizationId: orgId,
        branchId: purchase.branchId,
        batchId: batch._id as mongoose.Types.ObjectId,
        ingredientId: line.ingredientId,
        type: 'receive',
        quantity: line.quantity,
        unit: line.unit,
        actorId: userId,
        occurredAt: purchase.invoiceDate,
        reason: `Purchase confirmed: ${purchase.invoiceNumber}`,
        reference: purchase.invoiceNumber,
        source: 'system',
        idempotencyKey,
        refType: 'Purchase',
        refId: purchase._id.toString(),
      });

      if (!moveRes.created) {
        // Concurrent retry already created the movement; clean up redundant batch
        await InventoryBatchModel.deleteOne({ _id: batch._id });
        line.batchId = moveRes.movement.batchId;
      } else {
        line.batchId = batch._id as mongoose.Types.ObjectId;
        batchesCreated++;
      }
    }

    purchase.status = 'confirmed';
    purchase.confirmedBy = userId;
    purchase.confirmedAt = new Date();
    await purchase.save();

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'PURCHASE_CONFIRMED',
      entityType: 'Purchase',
      entityId: purchase._id.toString(),
      metadata: { invoiceNumber: purchase.invoiceNumber, batchesCreated, total: purchase.total },
    });

    res.json({
      success: true,
      alreadyConfirmed: false,
      batchesCreated,
      data: { ...purchase.toObject(), id: purchase._id },
    });
  } catch (error) {
    next(error);
  }
});

// 6. Void draft purchase
purchaseRouter.post('/:id/void', requirePermission('purchasing:void'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const userId = getAuthUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid purchase ID');
    }

    const { reason } = z.object({ reason: z.string().trim().optional().default('Voided by operator') }).parse(req.body || {});

    const purchase = await PurchaseModel.findOneAndUpdate(
      { _id: id, organizationId: orgId, status: 'draft' },
      { $set: { status: 'void', voidedBy: userId, voidedAt: new Date(), voidReason: reason } },
      { new: true }
    ).exec();

    if (!purchase) {
      const existing = await PurchaseModel.findOne({ _id: id, organizationId: orgId }).lean().exec();
      if (!existing) throw new NotFoundError('Purchase not found in this organization');
      throw new BadRequestError(`Only draft purchases can be voided (current status: ${existing.status})`);
    }

    await logAuditEvent({
      organizationId: orgId,
      actorId: userId,
      action: 'PURCHASE_VOIDED',
      entityType: 'Purchase',
      entityId: purchase._id.toString(),
      metadata: { invoiceNumber: purchase.invoiceNumber, reason },
    });

    res.json({ success: true, data: { ...purchase.toObject(), id: purchase._id } });
  } catch (error) {
    next(error);
  }
});
