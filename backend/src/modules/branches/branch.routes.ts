import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { BranchModel } from './Branch.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const branchRouter = Router();

branchRouter.use(requireAuth, requireOrgMember);

const createBranchSchema = z.object({
  name: z.string().min(2, 'Branch name is required').trim(),
  code: z.string().min(2).max(16).trim().optional(),
  address: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  isDefault: z.boolean().optional(),
});

const updateBranchSchema = z.object({
  name: z.string().min(2).trim().optional(),
  address: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  isActive: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

// 1. List branches (auto-provisions Main Kitchen branch if none exist yet)
branchRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    let branches: any[] = await BranchModel.find({ organizationId: orgId })
      .sort({ isDefault: -1, name: 1 })
      .lean()
      .exec();

    if (branches.length === 0) {
      const created = await BranchModel.create({
        organizationId: orgId,
        name: 'Main Kitchen',
        code: 'MAIN',
        isDefault: true,
        isActive: true,
        createdBy: req.user!._id,
      });
      branches = [created.toObject()];
    }

    res.json({
      success: true,
      data: branches.map((b) => ({
        id: b._id,
        organizationId: b.organizationId,
        name: b.name,
        code: b.code,
        address: b.address,
        phone: b.phone,
        isDefault: b.isDefault,
        isActive: b.isActive,
        createdAt: b.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// 2. Create branch
branchRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = createBranchSchema.parse(req.body);
      const orgId = req.organization!._id;

      const code = (
        data.code ||
        data.name
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 6)
          .toUpperCase() ||
        `BR${Math.floor(10 + Math.random() * 90)}`
      ).toUpperCase();

      const existing = await BranchModel.findOne({ organizationId: orgId, code }).exec();
      if (existing) {
        throw new ConflictError(`Branch code '${code}' already exists in this organization`);
      }

      if (data.isDefault) {
        await BranchModel.updateMany({ organizationId: orgId }, { isDefault: false }).exec();
      }

      const branch = await BranchModel.create({
        organizationId: orgId,
        name: data.name,
        code,
        address: data.address || '',
        phone: data.phone || '',
        isDefault: data.isDefault ?? false,
        isActive: true,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'BRANCH_CREATED',
        entityType: 'Branch',
        entityId: branch._id.toString(),
        metadata: { name: branch.name, code: branch.code },
      });

      res.status(201).json({
        success: true,
        message: 'Branch created successfully',
        data: {
          id: branch._id,
          name: branch.name,
          code: branch.code,
          address: branch.address,
          phone: branch.phone,
          isDefault: branch.isDefault,
          isActive: branch.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 3. Update branch
branchRouter.patch(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid branch ID');
      }
      const data = updateBranchSchema.parse(req.body);
      const orgId = req.organization!._id;

      const branch = await BranchModel.findOne({ _id: id, organizationId: orgId }).exec();
      if (!branch) {
        throw new NotFoundError('Branch not found');
      }

      if (data.isActive === false) {
        if (branch.isDefault) {
          throw new BadRequestError('Cannot deactivate the default branch. Set another branch as default first.');
        }
        const activeCount = await BranchModel.countDocuments({ organizationId: orgId, isActive: true });
        if (activeCount <= 1 && branch.isActive) {
          throw new BadRequestError('Cannot deactivate the last active branch in the organization.');
        }
      }

      if (data.isDefault) {
        await BranchModel.updateMany({ organizationId: orgId }, { isDefault: false }).exec();
      }

      if (data.name !== undefined) branch.name = data.name;
      if (data.address !== undefined) branch.address = data.address;
      if (data.phone !== undefined) branch.phone = data.phone;
      if (data.isActive !== undefined) branch.isActive = data.isActive;
      if (data.isDefault !== undefined) branch.isDefault = data.isDefault;

      await branch.save();

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'BRANCH_UPDATED',
        entityType: 'Branch',
        entityId: branch._id.toString(),
        metadata: data,
      });

      res.json({
        success: true,
        message: 'Branch updated successfully',
        data: {
          id: branch._id,
          name: branch.name,
          code: branch.code,
          address: branch.address,
          phone: branch.phone,
          isDefault: branch.isDefault,
          isActive: branch.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
