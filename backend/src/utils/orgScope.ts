import { Request } from 'express';
import mongoose, { FilterQuery } from 'mongoose';
import { ForbiddenError, UnauthorizedError } from '../middleware/errorHandler.js';
import { StockMovementModel, IStockMovement, MovementType } from '../modules/stock-movements/StockMovement.model.js';

/**
 * Safely extract the authenticated organization's ObjectId from request context.
 * Never trusts organizationId from request body or query params.
 */
export function getAuthOrgId(req: Request): mongoose.Types.ObjectId {
  if (!req.organization?._id) {
    throw new ForbiddenError('Authenticated organization context is required');
  }
  return req.organization._id as mongoose.Types.ObjectId;
}

/**
 * Safely extract the authenticated user's ObjectId from request context.
 */
export function getAuthUserId(req: Request): mongoose.Types.ObjectId {
  if (!req.user?._id) {
    throw new UnauthorizedError('Authenticated user context is required');
  }
  return req.user._id as mongoose.Types.ObjectId;
}

/**
 * Build an organization-scoped Mongoose filter.
 */
export function scopeByOrg<T>(req: Request, filter: FilterQuery<T> = {}): FilterQuery<T> {
  const organizationId = getAuthOrgId(req);
  return {
    ...filter,
    organizationId,
  };
}

export interface CreateIdempotentMovementInput {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  toBranchId?: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  ingredientId: mongoose.Types.ObjectId;
  type: MovementType;
  quantity: number;
  unit: string;
  actorId: mongoose.Types.ObjectId;
  occurredAt?: Date;
  reason: string;
  reference?: string;
  source?: 'manual' | 'system' | 'external_pos';
  idempotencyKey?: string;
  refType?: string;
  refId?: string;
}

/**
 * Creates a StockMovement idempotently when `idempotencyKey` is provided.
 * Returns `{ movement, created }` where `created: false` means a duplicate retry
 * matched an existing movement for the same organization + idempotencyKey.
 */
export async function createIdempotentStockMovement(
  input: CreateIdempotentMovementInput
): Promise<{ movement: IStockMovement; created: boolean }> {
  if (input.idempotencyKey) {
    const existing = await StockMovementModel.findOne({
      organizationId: input.organizationId,
      idempotencyKey: input.idempotencyKey,
    }).exec();

    if (existing) {
      return { movement: existing, created: false };
    }

    try {
      const movement = await StockMovementModel.create(input);
      return { movement, created: true };
    } catch (err: any) {
      if (err?.code === 11000) {
        const concurrent = await StockMovementModel.findOne({
          organizationId: input.organizationId,
          idempotencyKey: input.idempotencyKey,
        }).exec();
        if (concurrent) {
          return { movement: concurrent, created: false };
        }
      }
      throw err;
    }
  }

  const movement = await StockMovementModel.create(input);
  return { movement, created: true };
}
