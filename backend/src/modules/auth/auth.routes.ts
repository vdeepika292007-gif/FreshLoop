import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserModel } from './User.model.js';
import { OrganizationModel } from '../organizations/Organization.model.js';
import { MembershipModel } from '../organizations/Membership.model.js';
import { signUserToken, requireAuth } from '../../middleware/auth.js';
import { BadRequestError, UnauthorizedError, ConflictError, ForbiddenError } from '../../middleware/errorHandler.js';
import { authLimiter } from '../../middleware/rateLimiters.js';
import { getPermissionsForRole } from '../../config/permissions.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';
import { env } from '../../config/env.js';
import { ensureGreenValleyDemoWorkspace, ensureDemoNgoWorkspace, resolveDemoPersona, DemoPersona } from '../../utils/seedDemoData.js';

export const authRouter = Router();

function formatOrgForAuth(org: any, role: any) {
  return {
    id: org._id,
    name: org.name,
    slug: org.slug,
    organizationType: org.organizationType || 'restaurant',
    verificationStatus: org.verificationStatus || 'verified',
    timezone: org.timezone,
    currency: org.currency,
    settings: org.settings,
    location: org.location,
    ngoProfile: org.ngoProfile,
    role,
    permissions: getPermissionsForRole(role, org.organizationType || 'restaurant'),
    createdAt: org.createdAt,
  };
}

function shouldIncludeTokenInBody(req: Request): boolean {
  return env.NODE_ENV === 'test' || req.headers['x-auth-mode'] === 'token';
}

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

export function getAuthCookieOptions(nodeEnv: string = env.NODE_ENV) {
  const isProduction = nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: (isProduction ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  };
}

// Helper to set cookie
function setAuthCookie(res: Response, token: string) {
  res.cookie('freshloop_token', token, {
    ...getAuthCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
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
      ...(shouldIncludeTokenInBody(req) ? { token } : {}),
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      organization: formatOrgForAuth(organization, membership.role),
    });
  } catch (error) {
    next(error);
  }
});

const ngoSignupSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Contact person name is required').trim(),
  organizationName: z.string().min(2, 'Organisation name is required').trim(),
  organizationType: z.enum(['ngo', 'community_org']).default('ngo'),
  orgSubType: z.string().trim().optional().default('Charitable Trust / NGO'),
  registrationNumber: z.string().trim().optional().default(''),
  phone: z.string().min(6, 'Phone number is required').trim(),
  address: z.string().min(3, 'Address is required').trim(),
  city: z.string().min(2, 'City is required').trim(),
  serviceAreas: z.array(z.string().trim()).optional().default([]),
  operatingRadiusKm: z.number().min(1).max(500).optional().default(15),
  acceptedFoodCategories: z.array(z.string().trim()).optional().default(['Cooked Meals', 'Dry Rations', 'Produce']),
  collectionCapacityKg: z.number().min(1).optional().default(50),
  operatingHours: z.string().trim().optional().default('08:00 - 21:00'),
  pickupAvailability: z.string().trim().optional().default('Daily'),
  coordinates: z
    .object({
      lat: z.number(),
      lng: z.number(),
    })
    .optional(),
});

// NGO / Community Organisation Registration (starts as pending_verification)
authRouter.post('/ngo-signup', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = ngoSignupSchema.parse(req.body);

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

    const slugBase = data.organizationName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const slug = `${slugBase}-${user._id.toString().slice(-4)}`;

    const organization = await OrganizationModel.create({
      name: data.organizationName,
      slug,
      organizationType: data.organizationType,
      verificationStatus: 'pending_verification',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      createdBy: user._id,
      location: {
        address: data.address,
        city: data.city,
        serviceAreas: data.serviceAreas.length > 0 ? data.serviceAreas : [data.city],
        operatingRadiusKm: data.operatingRadiusKm,
        coordinates: data.coordinates,
      },
      ngoProfile: {
        orgSubType: data.orgSubType,
        registrationNumber: data.registrationNumber,
        contactPerson: data.name,
        officialEmail: data.email,
        phone: data.phone,
        acceptedFoodCategories: data.acceptedFoodCategories,
        collectionCapacityKg: data.collectionCapacityKg,
        operatingHours: data.operatingHours,
        pickupAvailability: data.pickupAvailability,
      },
    });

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
      action: 'NGO_SIGNUP',
      entityType: 'Organization',
      entityId: organization._id.toString(),
      metadata: {
        orgName: organization.name,
        verificationStatus: organization.verificationStatus,
      },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.status(201).json({
      success: true,
      message: 'NGO account created. Verification is pending administrator review.',
      ...(shouldIncludeTokenInBody(req) ? { token } : {}),
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      organization: formatOrgForAuth(organization, membership.role),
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
      .map((m) => formatOrgForAuth(m.organizationId as any, m.role));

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
      ...(shouldIncludeTokenInBody(req) ? { token } : {}),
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
  res.clearCookie('freshloop_token', getAuthCookieOptions());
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
      .map((m) => formatOrgForAuth(m.organizationId as any, m.role));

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

// Demo NGO Session (Hope Community Kitchen [Sample NGO])
authRouter.post('/demo-ngo-login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!env.ENABLE_DEMO) {
      throw new ForbiddenError('Demo login is disabled in this environment');
    }

    const { ngoUser, ngoOrg } = await ensureDemoNgoWorkspace();
    const token = signUserToken(ngoUser);
    setAuthCookie(res, token);

    const memberships = await MembershipModel.find({ userId: ngoUser._id, status: 'active' })
      .populate('organizationId')
      .exec();

    const organizations = memberships
      .filter((m) => m.organizationId)
      .map((m) => formatOrgForAuth(m.organizationId as any, m.role));

    await logAuditEvent({
      organizationId: ngoOrg._id,
      actorId: ngoUser._id,
      action: 'DEMO_NGO_SESSION_STARTED',
      entityType: 'Organization',
      entityId: ngoOrg._id.toString(),
      metadata: { workspace: ngoOrg.name },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({
      success: true,
      message: 'Entered Hope Community Kitchen [Sample NGO] demo portal',
      ...(shouldIncludeTokenInBody(req) ? { token } : {}),
      user: {
        id: ngoUser._id,
        email: ngoUser.email,
        name: ngoUser.name,
        avatarUrl: ngoUser.avatarUrl,
        createdAt: ngoUser.createdAt,
      },
      organizations,
    });
  } catch (error) {
    next(error);
  }
});

// Safe Demo Session (supports persona selector across Restaurant, Hotel, Cafe & NGOs)
authRouter.post('/demo-login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!env.ENABLE_DEMO) {
      throw new ForbiddenError('Demo login is disabled in this environment');
    }

    const { persona } = z
      .object({
        persona: z
          .enum(['restaurant_owner', 'restaurant_staff', 'hotel_manager', 'cafe_owner', 'ngo_verified', 'ngo_pending'])
          .optional()
          .default('restaurant_owner'),
      })
      .parse(req.body || {});

    const { user: demoUser, org: demoOrg } = await resolveDemoPersona(persona as DemoPersona);

    const token = signUserToken(demoUser);
    setAuthCookie(res, token);

    const memberships = await MembershipModel.find({ userId: demoUser._id, status: 'active' })
      .populate('organizationId')
      .exec();

    const organizations = memberships
      .filter((m) => m.organizationId)
      .map((m) => formatOrgForAuth(m.organizationId as any, m.role));

    await logAuditEvent({
      organizationId: demoOrg._id,
      actorId: demoUser._id,
      action: 'DEMO_SESSION_STARTED',
      entityType: 'Organization',
      entityId: demoOrg._id.toString(),
      metadata: { workspace: demoOrg.name, persona },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({
      success: true,
      message: `Entered ${demoOrg.name} demo workspace`,
      ...(shouldIncludeTokenInBody(req) ? { token } : {}),
      user: {
        id: demoUser._id,
        email: demoUser.email,
        name: demoUser.name,
        avatarUrl: demoUser.avatarUrl,
        createdAt: demoUser.createdAt,
      },
      organizations,
    });
  } catch (error) {
    next(error);
  }
});
