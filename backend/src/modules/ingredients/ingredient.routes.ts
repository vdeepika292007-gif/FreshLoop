import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { IngredientModel, INGREDIENT_CATEGORIES, BASE_UNITS } from './Ingredient.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError, ConflictError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const ingredientRouter = Router();

// Validation Schemas
const createIngredientSchema = z.object({
  name: z.string().min(1, 'Name is required').trim(),
  category: z.enum(INGREDIENT_CATEGORIES),
  baseUnit: z.enum(BASE_UNITS),
  supplier: z.string().trim().optional(),
  storageNotes: z.string().trim().optional(),
  defaultUnitCost: z.number().min(0).optional().default(0),
  minStockLevel: z.number().min(0).optional().default(0),
});

const updateIngredientSchema = z.object({
  name: z.string().min(1).trim().optional(),
  category: z.enum(INGREDIENT_CATEGORIES).optional(),
  supplier: z.string().trim().optional(),
  storageNotes: z.string().trim().optional(),
  defaultUnitCost: z.number().min(0).optional(),
  minStockLevel: z.number().min(0).optional(),
});

const querySchema = z.object({
  search: z.string().optional(),
  category: z.enum(INGREDIENT_CATEGORIES).optional(),
  includeArchived: z.coerce.boolean().default(false),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'category', 'createdAt']).default('name'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

// All ingredient endpoints require auth & organization membership context
ingredientRouter.use(requireAuth, requireOrgMember);

// 1. List ingredients
ingredientRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = querySchema.parse(req.query);
    const orgId = req.organization!._id;

    const filter: any = { organizationId: orgId };

    if (!q.includeArchived) {
      filter.archivedAt = null;
    }

    if (q.category) {
      filter.category = q.category;
    }

    if (q.search && q.search.trim()) {
      filter.name = { $regex: q.search.trim(), $options: 'i' };
    }

    const total = await IngredientModel.countDocuments(filter);
    const skip = (q.page - 1) * q.limit;
    const sortField = q.sortBy;
    const sortDirection = q.sortOrder === 'asc' ? 1 : -1;

    const ingredients = await IngredientModel.find(filter)
      .sort({ [sortField]: sortDirection })
      .skip(skip)
      .limit(q.limit)
      .lean()
      .exec();

    // Map ingredients to output format
    const items = ingredients.map((item) => ({
      id: item._id,
      organizationId: item.organizationId,
      name: item.name,
      category: item.category,
      baseUnit: item.baseUnit,
      supplier: item.supplier,
      storageNotes: item.storageNotes,
      defaultUnitCost: item.defaultUnitCost ?? 0,
      minStockLevel: item.minStockLevel ?? 0,
      archivedAt: item.archivedAt,
      createdAt: item.createdAt,
    }));

    res.json({
      success: true,
      data: items,
      pagination: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.ceil(total / q.limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

// 2. Create ingredient (manager, admin, owner)
ingredientRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = createIngredientSchema.parse(req.body);
      const orgId = req.organization!._id;

      // Check duplicate active name
      const duplicate = await IngredientModel.findOne({
        organizationId: orgId,
        archivedAt: null,
        name: { $regex: `^${data.name.trim()}$`, $options: 'i' },
      }).exec();

      if (duplicate) {
        throw new ConflictError(`An active ingredient named '${data.name}' already exists in this organization`);
      }

      const ingredient = await IngredientModel.create({
        organizationId: orgId,
        name: data.name,
        category: data.category,
        baseUnit: data.baseUnit,
        supplier: data.supplier || '',
        storageNotes: data.storageNotes || '',
        defaultUnitCost: data.defaultUnitCost ?? 0,
        minStockLevel: data.minStockLevel ?? 0,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'INGREDIENT_CREATED',
        entityType: 'Ingredient',
        entityId: ingredient._id.toString(),
        metadata: { name: ingredient.name, category: ingredient.category, unit: ingredient.baseUnit },
      });

      res.status(201).json({
        success: true,
        message: 'Ingredient created successfully',
        data: {
          id: ingredient._id,
          organizationId: ingredient.organizationId,
          name: ingredient.name,
          category: ingredient.category,
          baseUnit: ingredient.baseUnit,
          supplier: ingredient.supplier,
          storageNotes: ingredient.storageNotes,
          defaultUnitCost: ingredient.defaultUnitCost ?? 0,
          minStockLevel: ingredient.minStockLevel ?? 0,
          archivedAt: ingredient.archivedAt,
          createdAt: ingredient.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 3. Get single ingredient
ingredientRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid ingredient ID format');
    }

    const ingredient = await IngredientModel.findOne({
      _id: id,
      organizationId: req.organization!._id,
    }).exec();

    if (!ingredient) {
      throw new NotFoundError('Ingredient not found');
    }

    res.json({
      success: true,
      data: {
        id: ingredient._id,
        organizationId: ingredient.organizationId,
        name: ingredient.name,
        category: ingredient.category,
        baseUnit: ingredient.baseUnit,
        supplier: ingredient.supplier,
        storageNotes: ingredient.storageNotes,
        archivedAt: ingredient.archivedAt,
        createdAt: ingredient.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

// 4. Update ingredient (manager, admin, owner)
ingredientRouter.patch(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = updateIngredientSchema.parse(req.body);

      const ingredient = await IngredientModel.findOne({
        _id: id,
        organizationId: req.organization!._id,
      }).exec();

      if (!ingredient) {
        throw new NotFoundError('Ingredient not found');
      }

      if (data.name && data.name.toLowerCase() !== ingredient.name.toLowerCase()) {
        const duplicate = await IngredientModel.findOne({
          organizationId: req.organization!._id,
          archivedAt: null,
          name: { $regex: `^${data.name.trim()}$`, $options: 'i' },
          _id: { $ne: ingredient._id },
        }).exec();

        if (duplicate) {
          throw new ConflictError(`Another active ingredient is already named '${data.name}'`);
        }
        ingredient.name = data.name;
      }

      if (data.category) ingredient.category = data.category;
      if (data.supplier !== undefined) ingredient.supplier = data.supplier;
      if (data.storageNotes !== undefined) ingredient.storageNotes = data.storageNotes;
      if (data.defaultUnitCost !== undefined) ingredient.defaultUnitCost = data.defaultUnitCost;
      if (data.minStockLevel !== undefined) ingredient.minStockLevel = data.minStockLevel;

      await ingredient.save();

      await logAuditEvent({
        organizationId: req.organization!._id,
        actorId: req.user!._id,
        action: 'INGREDIENT_UPDATED',
        entityType: 'Ingredient',
        entityId: ingredient._id.toString(),
        metadata: data,
      });

      res.json({
        success: true,
        message: 'Ingredient updated successfully',
        data: {
          id: ingredient._id,
          name: ingredient.name,
          category: ingredient.category,
          baseUnit: ingredient.baseUnit,
          supplier: ingredient.supplier,
          storageNotes: ingredient.storageNotes,
          defaultUnitCost: ingredient.defaultUnitCost ?? 0,
          minStockLevel: ingredient.minStockLevel ?? 0,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 4b. Bulk CSV Import Ingredients (manager, admin, owner)
ingredientRouter.post(
  '/import-csv',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { items } = z
        .object({
          items: z.array(createIngredientSchema).min(1).max(200),
        })
        .parse(req.body);
      const orgId = req.organization!._id;

      let createdCount = 0;
      let skippedCount = 0;
      const errors: string[] = [];

      for (const item of items) {
        const duplicate = await IngredientModel.findOne({
          organizationId: orgId,
          archivedAt: null,
          name: { $regex: `^${item.name.trim()}$`, $options: 'i' },
        }).exec();

        if (duplicate) {
          skippedCount++;
          errors.push(`Skipped duplicate: ${item.name}`);
          continue;
        }

        await IngredientModel.create({
          organizationId: orgId,
          name: item.name,
          category: item.category,
          baseUnit: item.baseUnit,
          supplier: item.supplier || '',
          storageNotes: item.storageNotes || '',
          defaultUnitCost: item.defaultUnitCost ?? 0,
          minStockLevel: item.minStockLevel ?? 0,
          createdBy: req.user!._id,
        });
        createdCount++;
      }

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'INGREDIENTS_BULK_IMPORTED',
        entityType: 'Ingredient',
        metadata: { createdCount, skippedCount },
      });

      res.status(201).json({
        success: true,
        message: `Imported ${createdCount} ingredient(s), skipped ${skippedCount} duplicate(s).`,
        data: { createdCount, skippedCount, errors },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 5. Archive ingredient (soft delete preserving history)
ingredientRouter.post(
  '/:id/archive',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const ingredient = await IngredientModel.findOne({
        _id: id,
        organizationId: req.organization!._id,
      }).exec();

      if (!ingredient) {
        throw new NotFoundError('Ingredient not found');
      }

      ingredient.archivedAt = new Date();
      await ingredient.save();

      await logAuditEvent({
        organizationId: req.organization!._id,
        actorId: req.user!._id,
        action: 'INGREDIENT_ARCHIVED',
        entityType: 'Ingredient',
        entityId: ingredient._id.toString(),
        metadata: { name: ingredient.name },
      });

      res.json({
        success: true,
        message: `Ingredient '${ingredient.name}' has been archived`,
      });
    } catch (error) {
      next(error);
    }
  }
);

// 6. Unarchive ingredient
ingredientRouter.post(
  '/:id/unarchive',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const ingredient = await IngredientModel.findOne({
        _id: id,
        organizationId: req.organization!._id,
      }).exec();

      if (!ingredient) {
        throw new NotFoundError('Ingredient not found');
      }

      ingredient.archivedAt = null;
      await ingredient.save();

      res.json({
        success: true,
        message: `Ingredient '${ingredient.name}' restored`,
      });
    } catch (error) {
      next(error);
    }
  }
);
