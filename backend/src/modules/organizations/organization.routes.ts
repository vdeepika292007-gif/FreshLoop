import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { OrganizationModel } from './Organization.model.js';
import { MembershipModel, UserRole } from './Membership.model.js';
import { InvitationModel } from './Invitation.model.js';
import { UserModel } from '../auth/User.model.js';
import { requireAuth, requireOrgMember, requireRole } from '../../middleware/auth.js';
import { BadRequestError, ForbiddenError, NotFoundError, ConflictError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';
import { seedOrganizationData } from '../../utils/seedHelper.js';
import { ensureDemoNgoWorkspace, DEMO_ORG_SLUG } from '../../utils/seedDemoData.js';
import { env } from '../../config/env.js';

export const organizationRouter = Router();

// Validation schemas
const createOrgSchema = z.object({
  name: z.string().min(2, 'Organization name must be at least 2 characters').trim(),
  timezone: z.string().optional().default('UTC'),
  currency: z.string().optional().default('USD'),
});

const updateOrgSchema = z.object({
  name: z.string().min(2).optional(),
  timezone: z.string().optional(),
  currency: z.string().optional(),
  settings: z
    .object({
      reminderLeadDays: z.number().min(1).max(30).optional(),
      allowNegativeStock: z.boolean().optional(),
    })
    .optional(),
  businessProfile: z
    .object({
      cuisineType: z.string().optional(),
      address: z.string().optional(),
      phone: z.string().optional(),
    })
    .optional(),
  notificationPrefs: z
    .object({
      enableLowStockAlerts: z.boolean().optional(),
      enableDateAlerts: z.boolean().optional(),
      enableUnusualConsumptionAlerts: z.boolean().optional(),
      emailDigestEnabled: z.boolean().optional(),
      unusualConsumptionMultiplier: z.number().min(1.2).max(10).optional(),
    })
    .optional(),
});

const inviteMemberSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  role: z.enum(['owner', 'admin', 'manager', 'staff', 'viewer']),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'manager', 'staff', 'viewer']),
});

// All org routes require authentication
organizationRouter.use(requireAuth);

// 1. Create Organization
organizationRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createOrgSchema.parse(req.body);
    const user = req.user!;

    const slugBase = data.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const slug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;

    const organization = await OrganizationModel.create({
      name: data.name,
      slug,
      timezone: data.timezone,
      currency: data.currency,
      createdBy: user._id,
      settings: {
        reminderLeadDays: 3,
        allowNegativeStock: false,
      },
    });

    const membership = await MembershipModel.create({
      organizationId: organization._id,
      userId: user._id,
      role: 'owner',
      status: 'active',
    });

    await logAuditEvent({
      organizationId: organization._id,
      actorId: user._id,
      action: 'ORG_CREATED',
      entityType: 'Organization',
      entityId: organization._id.toString(),
      metadata: { name: organization.name },
    });

    res.status(201).json({
      success: true,
      data: {
        id: organization._id,
        name: organization.name,
        slug: organization.slug,
        timezone: organization.timezone,
        currency: organization.currency,
        settings: organization.settings,
        role: membership.role,
        createdAt: organization.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

// 2. List user's organizations
organizationRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const memberships = await MembershipModel.find({
      userId: req.user!._id,
      status: 'active',
    })
      .populate('organizationId')
      .exec();

    const data = memberships
      .filter((m) => m.organizationId)
      .map((m) => {
        const org = m.organizationId as any;
        return {
          id: org._id,
          name: org.name,
          slug: org.slug,
          timezone: org.timezone,
          currency: org.currency,
          settings: org.settings,
          role: m.role,
          createdAt: org.createdAt,
        };
      });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// 3. Get single organization details (scoped by membership)
organizationRouter.get('/:orgId', requireOrgMember, async (req: Request, res: Response) => {
  const org = req.organization!;
  const membership = req.membership!;

  res.json({
    success: true,
    data: {
      id: org._id,
      name: org.name,
      slug: org.slug,
      timezone: org.timezone,
      currency: org.currency,
      settings: org.settings,
      role: membership.role,
      createdAt: org.createdAt,
    },
  });
});

// 4. Update organization settings (requires Admin or Owner)
organizationRouter.patch(
  '/:orgId',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = updateOrgSchema.parse(req.body);
      const org = req.organization!;

      if (data.name) org.name = data.name;
      if (data.timezone) org.timezone = data.timezone;
      if (data.currency) org.currency = data.currency;
      if (data.settings) {
        org.settings = {
          ...org.settings,
          ...data.settings,
        };
      }
      if (data.businessProfile) {
        org.businessProfile = {
          ...(org.businessProfile || {}),
          ...data.businessProfile,
        };
      }
      if (data.notificationPrefs) {
        org.notificationPrefs = {
          enableLowStockAlerts: org.notificationPrefs?.enableLowStockAlerts ?? true,
          enableDateAlerts: org.notificationPrefs?.enableDateAlerts ?? true,
          enableUnusualConsumptionAlerts: org.notificationPrefs?.enableUnusualConsumptionAlerts ?? true,
          emailDigestEnabled: org.notificationPrefs?.emailDigestEnabled ?? false,
          unusualConsumptionMultiplier: org.notificationPrefs?.unusualConsumptionMultiplier ?? 2.0,
          ...data.notificationPrefs,
        };
      }

      await org.save();

      await logAuditEvent({
        organizationId: org._id,
        actorId: req.user!._id,
        action: 'ORG_UPDATED',
        entityType: 'Organization',
        entityId: org._id.toString(),
        metadata: data,
      });

      res.json({
        success: true,
        message: 'Organization updated successfully',
        data: {
          id: org._id,
          name: org.name,
          slug: org.slug,
          timezone: org.timezone,
          currency: org.currency,
          settings: org.settings,
          businessProfile: org.businessProfile,
          notificationPrefs: org.notificationPrefs,
          role: req.membership!.role,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 5. List members of organization
organizationRouter.get('/:orgId/members', requireOrgMember, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const org = req.organization!;
    const members = await MembershipModel.find({
      organizationId: org._id,
    })
      .populate('userId', 'name email avatarUrl createdAt')
      .exec();

    const data = members.map((m) => {
      const u = m.userId as any;
      return {
        id: m._id,
        userId: u?._id,
        name: u?.name || 'Pending User',
        email: u?.email || 'N/A',
        avatarUrl: u?.avatarUrl,
        role: m.role,
        status: m.status,
        joinedAt: m.createdAt,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// 6. Invite member
organizationRouter.post(
  '/:orgId/invites',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = inviteMemberSchema.parse(req.body);
      const org = req.organization!;

      // Check if a pending invitation already exists
      const existingPendingInvite = await InvitationModel.findOne({
        organizationId: org._id,
        email: data.email,
        status: 'pending',
        expiresAt: { $gt: new Date() },
      }).exec();
      if (existingPendingInvite) {
        throw new ConflictError('A pending invitation already exists for this email');
      }

      // Check if target user already exists
      const targetUser = await UserModel.findOne({ email: data.email }).exec();
      if (targetUser) {
        const existingMember = await MembershipModel.findOne({
          organizationId: org._id,
          userId: targetUser._id,
        }).exec();

        if (existingMember && existingMember.status === 'active') {
          throw new ConflictError('This user is already an active member of this organization');
        }
      }

      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      const invite = await InvitationModel.create({
        organizationId: org._id,
        email: data.email,
        role: data.role,
        token,
        expiresAt,
        status: 'pending',
        invitedBy: req.user!._id,
      });

      // If user exists, create an invited membership record
      if (targetUser) {
        await MembershipModel.findOneAndUpdate(
          { organizationId: org._id, userId: targetUser._id },
          { role: data.role, status: 'invited' },
          { upsert: true }
        );
      }

      await logAuditEvent({
        organizationId: org._id,
        actorId: req.user!._id,
        action: 'MEMBER_INVITED',
        entityType: 'Invitation',
        entityId: invite._id.toString(),
        metadata: { email: data.email, role: data.role },
      });

      res.status(201).json({
        success: true,
        message: `Invitation generated for ${data.email}`,
        data: {
          id: invite._id,
          email: invite.email,
          role: invite.role,
          status: invite.status,
          token: invite.token,
          expiresAt: invite.expiresAt,
          invitationLink: `/join?token=${invite.token}`,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 6b. List pending invitations
organizationRouter.get(
  '/:orgId/invites',
  requireOrgMember,
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const org = req.organization!;
      const invites = await InvitationModel.find({
        organizationId: org._id,
        status: 'pending',
      })
        .populate('invitedBy', 'name email')
        .sort({ createdAt: -1 })
        .lean()
        .exec();

      res.json({
        success: true,
        data: invites.map((inv: any) => ({
          id: inv._id,
          email: inv.email,
          role: inv.role,
          status: inv.status,
          expiresAt: inv.expiresAt,
          createdAt: inv.createdAt,
          invitedByName: inv.invitedBy?.name || 'Admin',
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

// 6c. Cancel / revoke pending invitation
organizationRouter.delete(
  '/:orgId/invites/:inviteId',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const org = req.organization!;
      const { inviteId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(inviteId)) {
        throw new BadRequestError('Invalid invitation ID');
      }

      const invite = await InvitationModel.findOne({
        _id: inviteId,
        organizationId: org._id,
      }).exec();
      if (!invite) {
        throw new NotFoundError('Invitation not found');
      }

      invite.status = 'revoked';
      await invite.save();

      const targetUser = await UserModel.findOne({ email: invite.email }).exec();
      if (targetUser) {
        await MembershipModel.deleteOne({
          organizationId: org._id,
          userId: targetUser._id,
          status: 'invited',
        }).exec();
      }

      await logAuditEvent({
        organizationId: org._id,
        actorId: req.user!._id,
        action: 'INVITATION_REVOKED',
        entityType: 'Invitation',
        entityId: invite._id.toString(),
        metadata: { email: invite.email },
      });

      res.json({ success: true, message: `Cancelled invitation for ${invite.email}` });
    } catch (error) {
      next(error);
    }
  }
);

// 7. Update member role (cannot modify owner)
organizationRouter.patch(
  '/:orgId/members/:memberId',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role } = updateMemberRoleSchema.parse(req.body);
      const { memberId } = req.params;

      const targetMember = await MembershipModel.findOne({
        _id: memberId,
        organizationId: req.organization!._id,
      }).exec();

      if (!targetMember) {
        throw new NotFoundError('Member not found');
      }

      if (targetMember.role === 'owner') {
        throw new ForbiddenError('Owner role cannot be modified');
      }

      targetMember.role = role as UserRole;
      await targetMember.save();

      res.json({
        success: true,
        message: 'Member role updated successfully',
        data: {
          id: targetMember._id,
          role: targetMember.role,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// 8. Remove member
organizationRouter.delete(
  '/:orgId/members/:memberId',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { memberId } = req.params;

      const targetMember = await MembershipModel.findOne({
        _id: memberId,
        organizationId: req.organization!._id,
      }).exec();

      if (!targetMember) {
        throw new NotFoundError('Member not found');
      }

      if (targetMember.role === 'owner') {
        throw new ForbiddenError('Owner cannot be removed from the organization');
      }

      await targetMember.deleteOne();

      res.json({
        success: true,
        message: 'Member removed from organization',
      });
    } catch (error) {
      next(error);
    }
  }
);

// 9. Load / Seed Sample Kitchen Demo Data
organizationRouter.post(
  '/:orgId/seed-demo',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!env.ENABLE_DEMO) {
        throw new ForbiddenError('Demo seeding is disabled in this environment');
      }
      const orgId = req.organization!._id;
      const userId = req.user!._id;
      const stats = await seedOrganizationData(orgId, userId);
      if (req.organization!.slug === DEMO_ORG_SLUG) {
        await ensureDemoNgoWorkspace(true);
      }

      await logAuditEvent({
        organizationId: orgId,
        actorId: userId,
        action: 'seed_demo_data',
        entityType: 'Organization',
        entityId: orgId.toString(),
        metadata: stats,
      });

      res.json({
        success: true,
        message: 'Sample kitchen demo data loaded successfully',
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }
);

// 10. Activate / Deactivate staff member
organizationRouter.patch(
  '/:orgId/members/:memberId/status',
  requireOrgMember,
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { memberId } = req.params;
      const { status } = z.object({ status: z.enum(['active', 'disabled']) }).parse(req.body);

      const targetMember = await MembershipModel.findOne({
        _id: memberId,
        organizationId: req.organization!._id,
      }).exec();

      if (!targetMember) {
        throw new NotFoundError('Member not found');
      }

      if (targetMember.role === 'owner') {
        throw new ForbiddenError('Organization owner cannot be deactivated');
      }

      targetMember.status = status;
      await targetMember.save();

      await logAuditEvent({
        organizationId: req.organization!._id,
        actorId: req.user!._id,
        action: status === 'disabled' ? 'MEMBER_DEACTIVATED' : 'MEMBER_ACTIVATED',
        entityType: 'Membership',
        entityId: targetMember._id.toString(),
        metadata: { status },
      });

      res.json({
        success: true,
        message: `Member ${status === 'disabled' ? 'deactivated' : 'activated'} successfully`,
        data: {
          id: targetMember._id,
          status: targetMember.status,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
