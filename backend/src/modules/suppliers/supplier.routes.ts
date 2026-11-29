import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SupplierModel } from './Supplier.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const supplierRouter = Router();

supplierRouter.use(requireAuth, requireOrgMember);

const createSupplierSchema = z.object({
  name: z.string().min(2, 'Supplier name is required').trim(),
  contactName: z.string().trim().optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().trim().optional(),
  category: z.string().trim().optional(),
  leadTimeDays: z.number().min(0).max(90).optional(),
  notes: z.string().trim().optional(),
});

const updateSupplierSchema = createSupplierSchema.partial().extend({
  isActive: z.boolean().optional(),
});

// 1. List suppliers
supplierRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const includeInactive = req.query.includeInactive === 'true';

    const filter: any = { organizationId: orgId };
    if (!includeInactive) filter.isActive = true;

    const suppliers = await SupplierModel.find(filter).sort({ name: 1 }).lean().exec();

    res.json({
      success: true,
      data: suppliers.map((s) => ({
        id: s._id,
        name: s.name,
        contactName: s.contactName,
        email: s.email,
        phone: s.phone,
        category: s.category,
        leadTimeDays: s.leadTimeDays ?? 1,
        notes: s.notes,
        isActive: s.isActive,
        createdAt: s.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// 2. Create supplier
supplierRouter.post(
  '/',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = createSupplierSchema.parse(req.body);
      const orgId = req.organization!._id;

      const duplicate = await SupplierModel.findOne({
        organizationId: orgId,
        name: { $regex: `^${data.name.trim()}$`, $options: 'i' },
      }).exec();

      if (duplicate) {
        throw new ConflictError(`Supplier '${data.name}' already exists`);
      }

      const supplier = await SupplierModel.create({
        organizationId: orgId,
        name: data.name,
        contactName: data.contactName || '',
        email: data.email || '',
        phone: data.phone || '',
        category: data.category || 'General',
        leadTimeDays: data.leadTimeDays ?? 1,
        notes: data.notes || '',
        isActive: true,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'SUPPLIER_CREATED',
        entityType: 'Supplier',
        entityId: supplier._id.toString(),
        metadata: { name: supplier.name },
      });

      res.status(201).json({
        success: true,
        message: 'Supplier created successfully',
        data: {
          id: supplier._id,
          name: supplier.name,
          contactName: supplier.contactName,
          email: supplier.email,
          phone: supplier.phone,
          category: supplier.category,
          leadTimeDays: supplier.leadTimeDays,
          notes: supplier.notes,
          isActive: supplier.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 3. Update supplier
supplierRouter.patch(
  '/:id',
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid supplier ID');
      }
      const data = updateSupplierSchema.parse(req.body);
      const orgId = req.organization!._id;

      const supplier = await SupplierModel.findOne({ _id: id, organizationId: orgId }).exec();
      if (!supplier) {
        throw new NotFoundError('Supplier not found');
      }

      Object.assign(supplier, data);
      await supplier.save();

      await logAuditEvent({
        organizationId: orgId,
        actorId: req.user!._id,
        action: 'SUPPLIER_UPDATED',
        entityType: 'Supplier',
        entityId: supplier._id.toString(),
        metadata: data,
      });

      res.json({
        success: true,
        message: 'Supplier updated successfully',
        data: {
          id: supplier._id,
          name: supplier.name,
          contactName: supplier.contactName,
          email: supplier.email,
          phone: supplier.phone,
          category: supplier.category,
          leadTimeDays: supplier.leadTimeDays,
          notes: supplier.notes,
          isActive: supplier.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
