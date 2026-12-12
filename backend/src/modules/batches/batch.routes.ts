import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { InventoryBatchModel, DATE_LABEL_TYPES } from './Batch.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError, ConflictError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const batchRouter = Router();

// Validation Schemas
const receiveStockSchema = z.object({
  ingredientId: z.string().min(1, 'Ingredient is required'),
  branchId: z.string().optional(),
  batchNumber: z.string().optional(),
  receivedQuantity: z.number().positive('Quantity must be greater than zero'),
  unit: z.string().min(1, 'Unit is required'),
  location: z.string().min(1, 'Storage location is required').default('Main Storage'),
  supplier: z.string().trim().optional(),
  deliveryReference: z.string().trim().optional(),
  unitCost: z.number().min(0).optional(),
  receivedAt: z.string().datetime().optional(),
  operatorRecordedDate: z.string().datetime().optional().nullable(),
  dateLabelType: z.enum(DATE_LABEL_TYPES).default('Use By'),
  notes: z.string().optional(),
});

const updateBatchSchema = z.object({
  location: z.string().optional(),
  operatorRecordedDate: z.string().datetime().optional().nullable(),
  dateLabelType: z.enum(DATE_LABEL_TYPES).optional(),
  notes: z.string().optional(),
});

// All batch routes require auth & active org context
batchRouter.use(requireAuth, requireOrgMember);

// 1. Receive Stock / Create Batch (Staff, Manager, Admin, Owner)
batchRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager', 'staff']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = receiveStockSchema.parse(req.body);
      const orgId = req.organization!._id;

      if (!mongoose.Types.ObjectId.isValid(data.ingredientId)) {
        throw new BadRequestError('Invalid ingredient identifier');
      }

      const ingredient = await IngredientModel.findOne({
        _id: data.ingredientId,
        organizationId: orgId,
      }).exec();

      if (!ingredient) {
        throw new NotFoundError('Ingredient not found');
      }

      if (ingredient.archivedAt) {
        throw new BadRequestError('Cannot receive stock for an archived ingredient');
      }

      // Check unit consistency
      if (data.unit !== ingredient.baseUnit) {
        throw new BadRequestError(
          `Unit mismatch: Ingredient base unit is '${ingredient.baseUnit}', but '${data.unit}' was received`
        );
      }

      // Generate batch number if not supplied: LOT-YYYYMMDD-XXXX
      const batchNumber =
        data.batchNumber?.trim() ||
        `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
          1000 + Math.random() * 9000
        )}`;

      // Check duplicate active batch number in organization
      const existing = await InventoryBatchModel.findOne({
        organizationId: orgId,
        batchNumber,
        status: 'active',
      }).exec();

      if (existing) {
        throw new ConflictError(`Active batch number '${batchNumber}' already exists`);
      }

      const receivedAtDate = data.receivedAt ? new Date(data.receivedAt) : new Date();
      const operatorRecordedDate = data.operatorRecordedDate ? new Date(data.operatorRecordedDate) : undefined;

      const resolvedSupplier = data.supplier?.trim() || ingredient.supplier || '';
      const resolvedUnitCost = data.unitCost ?? ingredient.defaultUnitCost ?? 0;

      const batch = await InventoryBatchModel.create({
        organizationId: orgId,
        branchId: data.branchId && mongoose.Types.ObjectId.isValid(data.branchId) ? data.branchId : undefined,
        ingredientId: ingredient._id,
        batchNumber,
        receivedQuantity: data.receivedQuantity,
        currentQuantity: data.receivedQuantity,
        unit: data.unit,
        location: data.location,
        supplier: resolvedSupplier,
        deliveryReference: data.deliveryReference?.trim() || '',
        unitCost: resolvedUnitCost,
        receivedAt: receivedAtDate,
        operatorRecordedDate,
        dateLabelType: data.dateLabelType,
        notes: data.notes || '',
        status: 'active',
        createdBy: req.user!._id,
      });

      // Automatically create the initial 'receive' movement in the ledger
      await StockMovementModel.create({
        organizationId: orgId,
        branchId: batch.branchId,
        batchId: batch._id,
        ingredientId: ingredient._id,
        type: 'receive',
        quantity: data.receivedQuantity,
        unit: data.unit,
        actorId: req.user!._id,
        occurredAt: receivedAtDate,
        reason: 'Initial Stock Receiving',
        reference: batch.batchNumber,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'BATCH_RECEIVED',
        entityType: 'InventoryBatch',
        entityId: batch._id.toString(),
        metadata: {
          batchNumber: batch.batchNumber,
          ingredientName: ingredient.name,
          quantity: batch.receivedQuantity,
          unit: batch.unit,
        },
      });

      res.status(201).json({
        success: true,
        message: 'Stock received into inventory successfully',
        data: {
          id: batch._id,
          batchNumber: batch.batchNumber,
          ingredientId: batch.ingredientId,
          ingredientName: ingredient.name,
          category: ingredient.category,
          receivedQuantity: batch.receivedQuantity,
          currentQuantity: batch.currentQuantity,
          unit: batch.unit,
          location: batch.location,
          supplier: batch.supplier,
          deliveryReference: batch.deliveryReference,
          unitCost: batch.unitCost ?? 0,
          receivedAt: batch.receivedAt,
          operatorRecordedDate: batch.operatorRecordedDate,
          dateLabelType: batch.dateLabelType,
          status: batch.status,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 2. List Inventory Batches
batchRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const { ingredientId, status, location, search, page = '1', limit = '25' } = req.query;

    const filter: any = { organizationId: orgId };

    if (ingredientId && mongoose.Types.ObjectId.isValid(ingredientId as string)) {
      filter.ingredientId = ingredientId;
    }

    if (status && ['active', 'depleted', 'archived'].includes(status as string)) {
      filter.status = status;
    } else if (!status) {
      filter.status = 'active'; // Default to active batches
    }

    if (location) {
      filter.location = location;
    }

    if (search && typeof search === 'string' && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const matchingIngredients = await IngredientModel.find({
        organizationId: orgId,
        name: regex,
      })
        .select('_id')
        .lean()
        .exec();
      const matchingIds = matchingIngredients.map((i) => i._id);
      const orClauses: any[] = [{ batchNumber: regex }, { deliveryReference: regex }];
      if (matchingIds.length > 0) {
        orClauses.push({ ingredientId: { $in: matchingIds } });
      }
      filter.$or = orClauses;
    }

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const total = await InventoryBatchModel.countDocuments(filter);
    const batches = await InventoryBatchModel.find(filter)
      .populate('ingredientId', 'name category baseUnit')
      .sort({ operatorRecordedDate: 1, receivedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean()
      .exec();

    const data = batches.map((b) => {
      const ing = b.ingredientId as any;
      return {
        id: b._id,
        batchNumber: b.batchNumber,
        ingredientId: ing?._id,
        ingredient: ing
          ? {
              id: ing._id,
              name: ing.name,
              category: ing.category,
              baseUnit: ing.baseUnit,
            }
          : undefined,
        receivedQuantity: b.receivedQuantity,
        currentQuantity: b.currentQuantity,
        unit: b.unit,
        location: b.location,
        supplier: b.supplier || '',
        deliveryReference: b.deliveryReference || '',
        unitCost: b.unitCost ?? 0,
        receivedAt: b.receivedAt,
        operatorRecordedDate: b.operatorRecordedDate,
        dateLabelType: b.dateLabelType,
        notes: b.notes,
        status: b.status,
        createdAt: b.createdAt,
      };
    });

    res.json({
      success: true,
      data,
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

// 3. Get Batch Details with Movements
batchRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid batch ID format');
    }

    const batch = await InventoryBatchModel.findOne({
      _id: id,
      organizationId: req.organization!._id,
    })
      .populate('ingredientId', 'name category baseUnit supplier storageNotes')
      .lean()
      .exec();

    if (!batch) {
      throw new NotFoundError('Inventory batch not found');
    }

    // Get movement history for this batch
    const movements = await StockMovementModel.find({
      batchId: batch._id,
      organizationId: req.organization!._id,
    })
      .populate('actorId', 'name email')
      .sort({ occurredAt: -1 })
      .lean()
      .exec();

    res.json({
      success: true,
      data: {
        ...batch,
        id: batch._id,
        movements: movements.map((m) => {
          const actor = m.actorId as any;
          return {
            id: m._id,
            type: m.type,
            quantity: m.quantity,
            unit: m.unit,
            reason: m.reason,
            reference: m.reference,
            occurredAt: m.occurredAt,
            actorName: actor?.name || 'Unknown',
          };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
});

// 4. Update Batch (location, operator date, notes)
batchRouter.patch(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = updateBatchSchema.parse(req.body);

      const batch = await InventoryBatchModel.findOne({
        _id: id,
        organizationId: req.organization!._id,
      }).exec();

      if (!batch) {
        throw new NotFoundError('Inventory batch not found');
      }

      if (data.location) batch.location = data.location;
      if (data.notes !== undefined) batch.notes = data.notes;
      if (data.dateLabelType) batch.dateLabelType = data.dateLabelType;
      if (data.operatorRecordedDate !== undefined) {
        batch.operatorRecordedDate = data.operatorRecordedDate
          ? new Date(data.operatorRecordedDate)
          : undefined;
      }

      await batch.save();

      await logAuditEvent({
        organizationId: req.organization!._id,
        actorId: req.user!._id,
        action: 'BATCH_UPDATED',
        entityType: 'InventoryBatch',
        entityId: batch._id.toString(),
        metadata: data,
      });

      res.json({
        success: true,
        message: 'Batch updated successfully',
        data: batch,
      });
    } catch (error) {
      next(error);
    }
  }
);

// 5. Transfer stock between branches
batchRouter.post(
  '/:id/transfer',
  requireRole(['owner', 'admin', 'manager', 'staff']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const orgId = req.organization!._id;
      const { toBranchId, quantity, reason } = z
        .object({
          toBranchId: z.string().min(1, 'Destination branch is required'),
          quantity: z.number().positive('Transfer quantity must be greater than zero'),
          reason: z.string().trim().optional().default('Branch stock transfer'),
        })
        .parse(req.body);

      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(toBranchId)) {
        throw new BadRequestError('Invalid batch or destination branch ID');
      }

      // Atomic deduction from source batch
      const sourceBatch = await InventoryBatchModel.findOneAndUpdate(
        {
          _id: id,
          organizationId: orgId,
          status: 'active',
          currentQuantity: { $gte: quantity },
        },
        { $inc: { currentQuantity: -quantity } },
        { new: true }
      ).exec();

      if (!sourceBatch) {
        const existing = await InventoryBatchModel.findOne({ _id: id, organizationId: orgId }).exec();
        if (!existing) throw new NotFoundError('Source batch not found');
        throw new BadRequestError(
          `Insufficient stock for transfer. Available: ${existing.currentQuantity} ${existing.unit}`
        );
      }

      if (sourceBatch.currentQuantity <= 0) {
        sourceBatch.status = 'depleted';
        await sourceBatch.save();
      }

      // Create destination batch in target branch preserving batch traceability & operator-recorded date
      const destBatchNumber = `${sourceBatch.batchNumber}-TR-${Math.floor(100 + Math.random() * 900)}`;
      const destBatch = await InventoryBatchModel.create({
        organizationId: orgId,
        branchId: toBranchId,
        ingredientId: sourceBatch.ingredientId,
        batchNumber: destBatchNumber,
        receivedQuantity: quantity,
        currentQuantity: quantity,
        unit: sourceBatch.unit,
        location: sourceBatch.location,
        supplier: sourceBatch.supplier,
        deliveryReference: sourceBatch.deliveryReference,
        unitCost: sourceBatch.unitCost,
        receivedAt: new Date(),
        operatorRecordedDate: sourceBatch.operatorRecordedDate,
        dateLabelType: sourceBatch.dateLabelType,
        notes: `Transferred from batch ${sourceBatch.batchNumber}: ${reason}`,
        status: 'active',
        createdBy: req.user!._id,
      });

      await StockMovementModel.create({
        organizationId: orgId,
        branchId: sourceBatch.branchId,
        toBranchId: new mongoose.Types.ObjectId(toBranchId),
        batchId: sourceBatch._id,
        ingredientId: sourceBatch.ingredientId,
        type: 'transfer',
        quantity,
        unit: sourceBatch.unit,
        actorId: req.user!._id,
        occurredAt: new Date(),
        reason: `[TRANSFER OUT -> ${destBatchNumber}] ${reason}`,
        reference: sourceBatch.batchNumber,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'STOCK_TRANSFERRED',
        entityType: 'InventoryBatch',
        entityId: sourceBatch._id.toString(),
        metadata: { toBranchId, destBatchId: destBatch._id.toString(), quantity, unit: sourceBatch.unit },
      });

      res.status(201).json({
        success: true,
        message: 'Stock transferred to destination branch successfully',
        data: {
          sourceBatchId: sourceBatch._id,
          sourceRemaining: sourceBatch.currentQuantity,
          destinationBatchId: destBatch._id,
          destinationBatchNumber: destBatch.batchNumber,
          quantity,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
