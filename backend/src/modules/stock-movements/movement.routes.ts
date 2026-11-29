import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { StockMovementModel, MOVEMENT_TYPES } from './StockMovement.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const stockMovementRouter = Router();

// Validation Schemas
const recordUsageSchema = z.object({
  batchId: z.string().min(1, 'Batch identifier is required'),
  quantity: z.number().positive('Usage quantity must be greater than zero'),
  reason: z.string().min(1, 'Reason for stock usage is required').trim(),
  reference: z.string().optional(),
  occurredAt: z.string().datetime().optional(),
});

const adjustStockSchema = z.object({
  batchId: z.string().min(1, 'Batch identifier is required'),
  adjustmentType: z.enum(['increase', 'decrease']),
  quantity: z.number().positive('Adjustment quantity must be greater than zero'),
  reason: z.string().min(3, 'Detailed adjustment reason is required for compliance').trim(),
  reference: z.string().optional(),
  occurredAt: z.string().datetime().optional(),
});

// All routes require auth & org context
stockMovementRouter.use(requireAuth, requireOrgMember);

// 1. List stock movements
stockMovementRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const { batchId, ingredientId, type, startDate, endDate, page = '1', limit = '30' } = req.query;

    const filter: any = { organizationId: orgId };

    if (batchId && mongoose.Types.ObjectId.isValid(batchId as string)) {
      filter.batchId = batchId;
    }
    if (ingredientId && mongoose.Types.ObjectId.isValid(ingredientId as string)) {
      filter.ingredientId = ingredientId;
    }
    if (type && MOVEMENT_TYPES.includes(type as any)) {
      filter.type = type;
    }

    if (startDate || endDate) {
      filter.occurredAt = {};
      if (startDate) filter.occurredAt.$gte = new Date(startDate as string);
      if (endDate) filter.occurredAt.$lte = new Date(endDate as string);
    }

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 30));
    const skip = (pageNum - 1) * limitNum;

    const total = await StockMovementModel.countDocuments(filter);
    const movements = await StockMovementModel.find(filter)
      .populate('ingredientId', 'name category baseUnit')
      .populate('batchId', 'batchNumber location')
      .populate('actorId', 'name email')
      .sort({ occurredAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean()
      .exec();

    const data = movements.map((m) => {
      const ing = m.ingredientId as any;
      const batch = m.batchId as any;
      const actor = m.actorId as any;

      return {
        id: m._id,
        type: m.type,
        quantity: m.quantity,
        unit: m.unit,
        reason: m.reason,
        reference: m.reference,
        occurredAt: m.occurredAt,
        ingredientId: ing?._id,
        ingredientName: ing?.name || 'Unknown',
        category: ing?.category,
        batchId: batch?._id,
        batchNumber: batch?.batchNumber,
        location: batch?.location,
        actorId: actor?._id,
        actorName: actor?.name || 'Staff User',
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

// 2. Record Stock Usage (Staff, Manager, Admin, Owner)
stockMovementRouter.post(
  '/use',
  requireRole(['owner', 'admin', 'manager', 'staff']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = recordUsageSchema.parse(req.body);
      const orgId = req.organization!._id;

      if (!mongoose.Types.ObjectId.isValid(data.batchId)) {
        throw new BadRequestError('Invalid batch identifier');
      }

      // Concurrency-safe atomic deduction
      // Uses $gte to guarantee stock cannot go negative without explicit approval
      const allowNegative = req.organization?.settings?.allowNegativeStock ?? false;
      const queryFilter: any = {
        _id: data.batchId,
        organizationId: orgId,
        status: 'active',
      };

      if (!allowNegative) {
        queryFilter.currentQuantity = { $gte: data.quantity };
      }

      const updatedBatch = await InventoryBatchModel.findOneAndUpdate(
        queryFilter,
        { $inc: { currentQuantity: -data.quantity } },
        { new: true }
      ).exec();

      if (!updatedBatch) {
        // Find batch to provide accurate error message
        const currentBatch = await InventoryBatchModel.findOne({
          _id: data.batchId,
          organizationId: orgId,
        }).exec();

        if (!currentBatch) {
          throw new NotFoundError('Inventory batch not found in this organization');
        }
        if (currentBatch.status !== 'active') {
          throw new BadRequestError(`Batch is already marked as ${currentBatch.status}`);
        }
        throw new BadRequestError(
          `Insufficient stock in batch. Available: ${currentBatch.currentQuantity} ${currentBatch.unit}, Requested: ${data.quantity} ${currentBatch.unit}`
        );
      }

      // If batch balance reaches zero, mark as depleted
      if (updatedBatch.currentQuantity <= 0) {
        updatedBatch.status = 'depleted';
        await updatedBatch.save();
      }

      const occurredAt = data.occurredAt ? new Date(data.occurredAt) : new Date();

      // Record in immutable stock movement ledger
      const movement = await StockMovementModel.create({
        organizationId: orgId,
        batchId: updatedBatch._id,
        ingredientId: updatedBatch.ingredientId,
        type: 'use',
        quantity: data.quantity,
        unit: updatedBatch.unit,
        actorId: req.user!._id,
        occurredAt,
        reason: data.reason,
        reference: data.reference || '',
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'STOCK_USED',
        entityType: 'StockMovement',
        entityId: movement._id.toString(),
        metadata: {
          batchNumber: updatedBatch.batchNumber,
          quantityUsed: data.quantity,
          remainingQuantity: updatedBatch.currentQuantity,
        },
      });

      res.status(201).json({
        success: true,
        message: 'Stock usage recorded successfully',
        data: {
          movementId: movement._id,
          batchId: updatedBatch._id,
          batchNumber: updatedBatch.batchNumber,
          quantityUsed: data.quantity,
          remainingQuantity: updatedBatch.currentQuantity,
          unit: updatedBatch.unit,
          batchStatus: updatedBatch.status,
          occurredAt: movement.occurredAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 3. Record Stock Adjustment (Cycle Count Correction - Manager, Admin, Owner)
stockMovementRouter.post(
  '/adjust',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = adjustStockSchema.parse(req.body);
      const orgId = req.organization!._id;

      if (!mongoose.Types.ObjectId.isValid(data.batchId)) {
        throw new BadRequestError('Invalid batch identifier');
      }

      const batch = await InventoryBatchModel.findOne({
        _id: data.batchId,
        organizationId: orgId,
      }).exec();

      if (!batch) {
        throw new NotFoundError('Batch not found');
      }

      const delta = data.adjustmentType === 'increase' ? data.quantity : -data.quantity;
      const newQuantity = batch.currentQuantity + delta;

      if (newQuantity < 0 && !req.organization?.settings?.allowNegativeStock) {
        throw new BadRequestError(
          `Adjustment would result in negative balance (${newQuantity} ${batch.unit}) which is not permitted`
        );
      }

      batch.currentQuantity = Math.max(0, newQuantity);
      batch.status = batch.currentQuantity > 0 ? 'active' : 'depleted';
      await batch.save();

      const occurredAt = data.occurredAt ? new Date(data.occurredAt) : new Date();

      const movement = await StockMovementModel.create({
        organizationId: orgId,
        batchId: batch._id,
        ingredientId: batch.ingredientId,
        type: 'adjust',
        quantity: data.quantity,
        unit: batch.unit,
        actorId: req.user!._id,
        occurredAt,
        reason: `[${data.adjustmentType.toUpperCase()}] ${data.reason}`,
        reference: data.reference || 'Cycle Count Adjustment',
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'STOCK_ADJUSTED',
        entityType: 'StockMovement',
        entityId: movement._id.toString(),
        metadata: {
          batchNumber: batch.batchNumber,
          adjustmentType: data.adjustmentType,
          quantity: data.quantity,
          newBalance: batch.currentQuantity,
        },
      });

      res.status(201).json({
        success: true,
        message: 'Stock adjustment recorded with audit trail',
        data: {
          movementId: movement._id,
          batchId: batch._id,
          batchNumber: batch.batchNumber,
          adjustmentType: data.adjustmentType,
          adjustedQuantity: data.quantity,
          newCurrentQuantity: batch.currentQuantity,
          unit: batch.unit,
          status: batch.status,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
