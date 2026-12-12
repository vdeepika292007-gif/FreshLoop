import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { DocumentModel, DOCUMENT_TYPES } from './Document.model.js';
import {
  ALLOWED_MIME_TYPES,
  AllowedMimeType,
  MAX_UPLOAD_BYTES,
  defaultStorageProvider,
  verifyMagicBytes,
} from './storageProvider.js';
import { requireAuth, requireOrgMember, requirePermission } from '../../middleware/auth.js';
import { uploadLimiter } from '../../middleware/rateLimiters.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const documentRouter = Router();

documentRouter.use(requireAuth, requireOrgMember);

const uploadBase64Schema = z.object({
  type: z.enum(DOCUMENT_TYPES).default('other'),
  originalName: z.string().min(1).max(200).trim(),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  contentBase64: z.string().min(4),
  relatedType: z.string().trim().optional(),
  relatedId: z.string().trim().optional(),
});

// Upload a document (base64 JSON payload for zero-dependency reliability)
documentRouter.post(
  '/',
  uploadLimiter,
  requirePermission(['purchasing:create', 'waste:log', 'safety:manage', 'receiving:check']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const data = uploadBase64Schema.parse(req.body);

      const cleanBase64 = data.contentBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');

      if (buffer.length === 0) {
        throw new BadRequestError('Uploaded file is empty');
      }
      if (buffer.length > MAX_UPLOAD_BYTES) {
        throw new BadRequestError(`File exceeds maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB`);
      }
      if (!verifyMagicBytes(buffer, data.mimeType)) {
        throw new BadRequestError('File signature does not match the declared file type');
      }

      const saved = await defaultStorageProvider.save(buffer, data.mimeType as AllowedMimeType);

      const doc = await DocumentModel.create({
        organizationId: orgId,
        type: data.type,
        originalName: data.originalName,
        mimeType: data.mimeType,
        sizeBytes: saved.sizeBytes,
        storageKey: saved.storageKey,
        sha256: saved.sha256,
        relatedType: data.relatedType,
        relatedId: data.relatedId,
        uploadedBy: userId,
      });

      await logAuditEvent({
        organizationId: orgId,
        actorId: userId,
        action: 'DOCUMENT_UPLOADED',
        entityType: 'Document',
        entityId: doc._id.toString(),
        metadata: { type: doc.type, originalName: doc.originalName, sizeBytes: doc.sizeBytes },
      });

      res.status(201).json({
        success: true,
        data: {
          id: doc._id,
          type: doc.type,
          originalName: doc.originalName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          sha256: doc.sha256,
          createdAt: doc.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// List organization documents
documentRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const type = req.query.type as string | undefined;
    const filter: Record<string, any> = { organizationId: orgId };
    if (type && DOCUMENT_TYPES.includes(type as any)) {
      filter.type = type;
    }

    const docs = await DocumentModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
      .exec();

    res.json({
      success: true,
      data: docs.map((d) => ({
        id: d._id,
        type: d.type,
        originalName: d.originalName,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        sha256: d.sha256,
        relatedType: d.relatedType,
        relatedId: d.relatedId,
        createdAt: d.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// Authenticated organization-scoped document download
documentRouter.get('/:id/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid document ID');
    }

    const doc = await DocumentModel.findOne({ _id: id, organizationId: orgId }).exec();
    if (!doc) {
      throw new NotFoundError('Document not found in this organization');
    }

    const buffer = await defaultStorageProvider.read(doc.storageKey);
    const safeFilename = doc.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');

    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

// Delete document
documentRouter.delete(
  '/:id',
  requirePermission(['purchasing:create', 'safety:manage']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new BadRequestError('Invalid document ID');
      }

      const doc = await DocumentModel.findOneAndDelete({ _id: id, organizationId: orgId }).exec();
      if (!doc) {
        throw new NotFoundError('Document not found in this organization');
      }

      await defaultStorageProvider.delete(doc.storageKey);

      await logAuditEvent({
        organizationId: orgId,
        actorId: userId,
        action: 'DOCUMENT_DELETED',
        entityType: 'Document',
        entityId: id,
        metadata: { originalName: doc.originalName },
      });

      res.json({ success: true, message: 'Document deleted' });
    } catch (error) {
      next(error);
    }
  }
);
