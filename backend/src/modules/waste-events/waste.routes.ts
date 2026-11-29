import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { WasteEventModel, WASTE_REASONS } from './WasteEvent.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const wasteRouter = Router();

const recordWasteSchema = z.object({
  ingredientId: z.string().min(1, 'Ingredient is required'),
  batchId: z.string().optional().nullable(),
  quantity: z.number().positive('Waste quantity must be greater than zero'),
  unit: z.string().min(1, 'Unit is required'),
  unitCost: z.number().min(0).optional(),
  estimatedCost: z.number().min(0).optional(),
  reason: z.enum(WASTE_REASONS),
  notes: z.string().optional(),
  recordedAt: z.string().datetime().optional(),
});

// All waste routes require auth and active organization
wasteRouter.use(requireAuth, requireOrgMember);

// 1. List Waste Events
wasteRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const { ingredientId, reason, startDate, endDate, page = '1', limit = '30' } = req.query;

    const filter: any = { organizationId: orgId };

    if (ingredientId && mongoose.Types.ObjectId.isValid(ingredientId as string)) {
      filter.ingredientId = ingredientId;
    }

    if (reason && WASTE_REASONS.includes(reason as any)) {
      filter.reason = reason;
    }

    if (startDate || endDate) {
      filter.recordedAt = {};
      if (startDate) filter.recordedAt.$gte = new Date(startDate as string);
      if (endDate) filter.recordedAt.$lte = new Date(endDate as string);
    }

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 30));
    const skip = (pageNum - 1) * limitNum;

    const total = await WasteEventModel.countDocuments(filter);
    const events = await WasteEventModel.find(filter)
      .populate('ingredientId', 'name category baseUnit')
      .populate('batchId', 'batchNumber location')
      .populate('actorId', 'name email')
      .sort({ recordedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean()
      .exec();

    const data = events.map((e) => {
      const ing = e.ingredientId as any;
      const batch = e.batchId as any;
      const actor = e.actorId as any;

      return {
        id: e._id,
        quantity: e.quantity,
        unit: e.unit,
        unitCost: e.unitCost ?? 0,
        estimatedCost: e.estimatedCost ?? 0,
        reason: e.reason,
        notes: e.notes,
        recordedAt: e.recordedAt,
        ingredientId: ing?._id,
        ingredientName: ing?.name || 'Unknown',
        category: ing?.category,
        batchId: batch?._id,
        batchNumber: batch?.batchNumber,
        location: batch?.location,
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

// 2. Record Waste Event (Staff, Manager, Admin, Owner)
wasteRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager', 'staff']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = recordWasteSchema.parse(req.body);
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

      let batch: any = null;
      if (data.batchId && mongoose.Types.ObjectId.isValid(data.batchId)) {
        // Concurrency-safe deduction from batch
        batch = await InventoryBatchModel.findOneAndUpdate(
          {
            _id: data.batchId,
            organizationId: orgId,
            currentQuantity: { $gte: data.quantity },
          },
          { $inc: { currentQuantity: -data.quantity } },
          { new: true }
        ).exec();

        if (!batch) {
          const current = await InventoryBatchModel.findOne({
            _id: data.batchId,
            organizationId: orgId,
          }).exec();

          if (!current) {
            throw new NotFoundError('Specified inventory batch not found');
          }
          throw new BadRequestError(
            `Insufficient batch stock to log waste. Available: ${current.currentQuantity} ${current.unit}`
          );
        }

        // If batch reaches zero, mark as depleted
        if (batch.currentQuantity <= 0) {
          batch.status = 'depleted';
          await batch.save();
        }

        // Write corresponding 'waste' movement to ledger
        await StockMovementModel.create({
          organizationId: orgId,
          batchId: batch._id,
          ingredientId: ingredient._id,
          type: 'waste',
          quantity: data.quantity,
          unit: data.unit,
          actorId: req.user!._id,
          occurredAt: data.recordedAt ? new Date(data.recordedAt) : new Date(),
          reason: `[WASTE: ${data.reason}] ${data.notes || ''}`.trim(),
          reference: batch.batchNumber,
        });
      }

      const recordedAt = data.recordedAt ? new Date(data.recordedAt) : new Date();
      const resolvedUnitCost = data.unitCost ?? (batch?.unitCost || ingredient.defaultUnitCost || 0);
      const resolvedEstimatedCost =
        data.estimatedCost ?? Math.round(data.quantity * resolvedUnitCost * 100) / 100;

      const wasteEvent = await WasteEventModel.create({
        organizationId: orgId,
        batchId: batch ? batch._id : undefined,
        ingredientId: ingredient._id,
        quantity: data.quantity,
        unit: data.unit,
        unitCost: resolvedUnitCost,
        estimatedCost: resolvedEstimatedCost,
        reason: data.reason,
        notes: data.notes || '',
        recordedAt,
        actorId: req.user!._id,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'WASTE_LOGGED',
        entityType: 'WasteEvent',
        entityId: wasteEvent._id.toString(),
        metadata: {
          ingredientName: ingredient.name,
          quantity: data.quantity,
          unit: data.unit,
          reason: data.reason,
          batchNumber: batch?.batchNumber,
        },
      });

      res.status(201).json({
        success: true,
        message: 'Waste event recorded successfully',
        data: {
          id: wasteEvent._id,
          quantity: wasteEvent.quantity,
          unit: wasteEvent.unit,
          unitCost: wasteEvent.unitCost ?? 0,
          estimatedCost: wasteEvent.estimatedCost ?? 0,
          reason: wasteEvent.reason,
          notes: wasteEvent.notes,
          recordedAt: wasteEvent.recordedAt,
          batchNumber: batch?.batchNumber,
          remainingBatchStock: batch ? batch.currentQuantity : undefined,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
