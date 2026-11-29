import mongoose, { Document, Schema } from 'mongoose';

export interface IRecipeIngredient {
  ingredientId: mongoose.Types.ObjectId;
  quantityPerServing: number;
  unit: string;
}

export interface IRecipe extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  category: string;
  posMenuItemId?: string;
  notes?: string;
  ingredients: IRecipeIngredient[];
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RecipeIngredientSchema = new Schema<IRecipeIngredient>(
  {
    ingredientId: {
      type: Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
    },
    quantityPerServing: {
      type: Number,
      required: true,
      min: 0.0001,
    },
    unit: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

const RecipeSchema = new Schema<IRecipe>(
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
      trim: true,
      default: 'Main Course',
    },
    posMenuItemId: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    ingredients: {
      type: [RecipeIngredientSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

RecipeSchema.index({ organizationId: 1, name: 1 });

export const RecipeModel = mongoose.model<IRecipe>('Recipe', RecipeSchema);
