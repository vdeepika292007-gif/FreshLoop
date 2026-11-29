import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { RecipeModel } from './Recipe.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const recipeRouter = Router();

recipeRouter.use(requireAuth, requireOrgMember);

const recipeSchema = z.object({
  name: z.string().min(2, 'Recipe name is required').trim(),
  category: z.string().trim().optional().default('Main Course'),
  posMenuItemId: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.string().min(1),
        quantityPerServing: z.number().positive(),
        unit: z.string().min(1),
      })
    )
    .min(1, 'At least one ingredient is required'),
});

// 1. List recipes
recipeRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const recipes = await RecipeModel.find({ organizationId: orgId, isActive: true })
      .populate('ingredients.ingredientId', 'name baseUnit defaultUnitCost')
      .sort({ name: 1 })
      .lean()
      .exec();

    res.json({
      success: true,
      data: recipes.map((r) => {
        let estimatedServingCost = 0;
        const mappedIngs = (r.ingredients || []).map((item: any) => {
          const ing = item.ingredientId as any;
          const unitCost = ing?.defaultUnitCost || 0;
          estimatedServingCost += item.quantityPerServing * unitCost;
          return {
            ingredientId: ing?._id || item.ingredientId,
            ingredientName: ing?.name || 'Unknown',
            quantityPerServing: item.quantityPerServing,
            unit: item.unit,
            unitCost,
          };
        });
        return {
          id: r._id,
          name: r.name,
          category: r.category,
          posMenuItemId: r.posMenuItemId || '',
          notes: r.notes || '',
          ingredients: mappedIngs,
          estimatedServingCost: Math.round(estimatedServingCost * 100) / 100,
          createdAt: r.createdAt,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
});

// 2. Create recipe
recipeRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = recipeSchema.parse(req.body);
      const orgId = req.organization!._id;

      // Verify all ingredient IDs belong to this org
      for (const item of data.ingredients) {
        if (!mongoose.Types.ObjectId.isValid(item.ingredientId)) {
          throw new BadRequestError(`Invalid ingredient ID: ${item.ingredientId}`);
        }
        const ing = await IngredientModel.findOne({ _id: item.ingredientId, organizationId: orgId }).exec();
        if (!ing) {
          throw new NotFoundError(`Ingredient not found: ${item.ingredientId}`);
        }
      }

      const recipe = await RecipeModel.create({
        organizationId: orgId,
        name: data.name,
        category: data.category,
        posMenuItemId: data.posMenuItemId,
        notes: data.notes,
        ingredients: data.ingredients,
        isActive: true,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'RECIPE_CREATED',
        entityType: 'Recipe',
        entityId: recipe._id.toString(),
        metadata: { name: recipe.name, posMenuItemId: recipe.posMenuItemId },
      });

      res.status(201).json({
        success: true,
        message: 'Recipe mapping created successfully',
        data: {
          id: recipe._id,
          name: recipe.name,
          category: recipe.category,
          posMenuItemId: recipe.posMenuItemId,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 3. Deactivate recipe
recipeRouter.delete(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid recipe ID');
      }
      const recipe = await RecipeModel.findOne({ _id: id, organizationId: req.organization!._id }).exec();
      if (!recipe) throw new NotFoundError('Recipe not found');

      recipe.isActive = false;
      await recipe.save();

      res.json({ success: true, message: 'Recipe archived' });
    } catch (error) {
      next(error);
    }
  }
);
