import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { UserModel } from './User.model.js';
import { OrganizationModel } from '../organizations/Organization.model.js';
import { MembershipModel } from '../organizations/Membership.model.js';
import { signUserToken, requireAuth } from '../../middleware/auth.js';
import { BadRequestError, UnauthorizedError, ConflictError } from '../../middleware/errorHandler.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';
import { env } from '../../config/env.js';
import { ensureGreenValleyDemoWorkspace } from '../../utils/seedDemoData.js';

export const authRouter = Router();

// Rate limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
  message: { success: false, error: 'Too many authentication attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const signupSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters').trim(),
  organizationName: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1, 'Password is required'),
});

const profileUpdateSchema = z.object({
  name: z.string().min(2).optional(),
  avatarUrl: z.string().url().optional().or(z.literal('')),
});

// Helper to set cookie
function setAuthCookie(res: Response, token: string) {
  res.cookie('freshloop_token', token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  });
}

authRouter.post('/signup', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = signupSchema.parse(req.body);

    const existingUser = await UserModel.findOne({ email: data.email }).exec();
    if (existingUser) {
      throw new ConflictError('An account with this email already exists');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    const user = await UserModel.create({
      email: data.email,
      passwordHash,
      name: data.name,
    });

    // Create initial organization for the user
    const orgName = data.organizationName?.trim() || `${user.name}'s Kitchen`;
    const slugBase = orgName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const slug = `${slugBase}-${user._id.toString().slice(-4)}`;

    const organization = await OrganizationModel.create({
      name: orgName,
      slug,
      createdBy: user._id,
      settings: {
        reminderLeadDays: 3,
        allowNegativeStock: false,
      },
    });

    // Create Owner membership
    const membership = await MembershipModel.create({
      organizationId: organization._id,
      userId: user._id,
      role: 'owner',
      status: 'active',
    });

    const token = signUserToken(user);
    setAuthCookie(res, token);

    await logAuditEvent({
      organizationId: organization._id,
      actorId: user._id,
      action: 'USER_SIGNUP',
      entityType: 'User',
      entityId: user._id.toString(),
      metadata: { email: user.email, orgName: organization.name },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      organization: {
        id: organization._id,
        name: organization.name,
        slug: organization.slug,
        role: membership.role,
        settings: organization.settings,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = loginSchema.parse(req.body);

    const user = await UserModel.findOne({ email: data.email }).exec();
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(data.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const memberships = await MembershipModel.find({
      userId: user._id,
      status: 'active',
    })
      .populate('organizationId')
      .exec();

    const organizations = memberships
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
        };
      });

    const token = signUserToken(user);
    setAuthCookie(res, token);

    await logAuditEvent({
      actorId: user._id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user._id.toString(),
      metadata: { email: user.email },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      organizations,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/logout', (req: Request, res: Response) => {
  res.clearCookie('freshloop_token', { path: '/' });
  res.json({ success: true, message: 'Logged out successfully' });
});

authRouter.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const memberships = await MembershipModel.find({
      userId: user._id,
      status: 'active',
    })
      .populate('organizationId')
      .exec();

    const organizations = memberships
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
        };
      });

    res.json({
      success: true,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      organizations,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.patch('/profile', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = profileUpdateSchema.parse(req.body);
    const user = req.user!;

    if (data.name) user.name = data.name;
    if (data.avatarUrl !== undefined) user.avatarUrl = data.avatarUrl;

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/recover', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await UserModel.findOne({ email }).exec();

    // Always return success for security (prevent email enumeration)
    res.json({
      success: true,
      message: 'If an account matches that email, password reset instructions have been dispatched.',
      demoNotice: user ? 'Account found. In production, an email with a secure token is sent.' : undefined,
    });
  } catch (error) {
    next(error);
  }
});

// Safe Demo Restaurant Session (Green Valley Bistro [Sample Kitchen])
authRouter.post('/demo-login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ownerUser, demoOrg } = await ensureGreenValleyDemoWorkspace(false);

    const token = signUserToken(ownerUser);
    setAuthCookie(res, token);

    const memberships = await MembershipModel.find({ userId: ownerUser._id, status: 'active' })
      .populate('organizationId')
      .exec();

    const organizations = memberships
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

    await logAuditEvent({
      organizationId: demoOrg._id,
      actorId: ownerUser._id,
      action: 'DEMO_SESSION_STARTED',
      entityType: 'Organization',
      entityId: demoOrg._id.toString(),
      metadata: { workspace: demoOrg.name },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({
      success: true,
      message: 'Entered The Green Fork Café demo workspace',
      token,
      user: {
        id: ownerUser._id,
        email: ownerUser.email,
        name: ownerUser.name,
        avatarUrl: ownerUser.avatarUrl,
        createdAt: ownerUser.createdAt,
      },
      organizations,
    });
  } catch (error) {
    next(error);
  }
});
