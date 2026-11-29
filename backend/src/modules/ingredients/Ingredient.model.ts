import mongoose, { Document, Schema } from 'mongoose';

export const INGREDIENT_CATEGORIES = [
  'Produce',
  'Dairy',
  'Meat & Poultry',
  'Seafood',
  'Bakery',
  'Dry Goods & Grains',
  'Beverages',
  'Frozen',
  'Other',
] as const;

export type IngredientCategory = typeof INGREDIENT_CATEGORIES[number];

export const BASE_UNITS = [
  'kg',
  'g',
  'liters',
  'ml',
  'count',
  'boxes',
  'packs',
] as const;

export type BaseUnit = typeof BASE_UNITS[number];

export interface IIngredient extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  category: IngredientCategory;
  baseUnit: BaseUnit;
  supplier?: string;
  storageNotes?: string;
  defaultUnitCost?: number;
  minStockLevel?: number;
  archivedAt?: Date | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IngredientSchema = new Schema<IIngredient>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: INGREDIENT_CATEGORIES,
      required: true,
      index: true,
    },
    baseUnit: {
      type: String,
      enum: BASE_UNITS,
      required: true,
    },
    supplier: {
      type: String,
      trim: true,
      default: '',
    },
    storageNotes: {
      type: String,
      trim: true,
      default: '',
    },
    defaultUnitCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    minStockLevel: {
      type: Number,
      min: 0,
      default: 0,
    },
    archivedAt: {
      type: Date,
      default: null,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes
IngredientSchema.index({ organizationId: 1, archivedAt: 1, name: 1 });
IngredientSchema.index({ organizationId: 1, archivedAt: 1, category: 1 });

export const IngredientModel = mongoose.model<IIngredient>('Ingredient', IngredientSchema);
