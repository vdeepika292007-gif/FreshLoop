import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { UnauthorizedError, ForbiddenError, BadRequestError } from './errorHandler.js';
import { UserModel, IUser } from '../modules/auth/User.model.js';
import { MembershipModel, IMembership, UserRole } from '../modules/organizations/Membership.model.js';
import { OrganizationModel, IOrganization } from '../modules/organizations/Organization.model.js';
import { Permission, hasPermission } from '../config/permissions.js';

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      membership?: IMembership;
      organization?: IOrganization;
    }
  }
}

interface JwtPayload {
  userId: string;
  email: string;
  iat?: number;
  exp?: number;
}

export function signUserToken(user: IUser): string {
  return jwt.sign(
    { userId: user._id.toString(), email: user.email },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined;

    // 1. Authorization header: Bearer <token>
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
    // 2. Cookie fallback
    else if (req.cookies && req.cookies.freshloop_token) {
      token = req.cookies.freshloop_token;
    }

    if (!token) {
      throw new UnauthorizedError('Authentication token missing or invalid');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch (err) {
      throw new UnauthorizedError('Session expired or invalid token');
    }

    const user = await UserModel.findById(decoded.userId).exec();
    if (!user) {
      throw new UnauthorizedError('User account associated with session not found');
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireOrgMember(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const orgId = (req.headers['x-organization-id'] || req.params.orgId || req.params.organizationId || req.query.orgId) as string;

    if (!orgId) {
      throw new BadRequestError('Organization context header (X-Organization-Id) is required');
    }

    if (!mongoose.Types.ObjectId.isValid(orgId)) {
      throw new BadRequestError('Invalid organization identifier format');
    }

    const organization = await OrganizationModel.findById(orgId).exec();
    if (!organization) {
      throw new ForbiddenError('Organization not found or access denied');
    }

    const membership = await MembershipModel.findOne({
      organizationId: organization._id,
      userId: req.user._id,
      status: 'active',
    }).exec();

    if (!membership) {
      throw new ForbiddenError('You are not an active member of this organization');
    }

    req.organization = organization;
    req.membership = membership;
    next();
  } catch (error) {
    next(error);
  }
}

const ROLE_RANKS: Record<UserRole, number> = {
  viewer: 1,
  receiving: 2,
  compliance: 2,
  staff: 2,
  manager: 3,
  admin: 4,
  owner: 5,
};

export function requirePermission(required: Permission | Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.membership) {
        throw new ForbiddenError('Organization membership required');
      }
      const userRole = req.membership.role;
      const orgType = req.organization?.organizationType;
      const requiredList = Array.isArray(required) ? required : [required];
      const allowed = requiredList.some((perm) => hasPermission(userRole, perm, orgType));
      if (!allowed) {
        throw new ForbiddenError(`Action requires permission: ${requiredList.join(' or ')}`);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireOrgType(allowedTypes: Array<'restaurant' | 'hotel' | 'ngo' | 'community_org'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.organization) {
        throw new ForbiddenError('Organization context required');
      }
      const orgType = req.organization.organizationType || 'restaurant';
      if (!allowedTypes.includes(orgType)) {
        throw new ForbiddenError(`This action is restricted to ${allowedTypes.join(' or ')} organizations`);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireVerifiedNgo(req: Request, _res: Response, next: NextFunction): void {
  try {
    if (!req.organization) {
      throw new ForbiddenError('Organization context required');
    }
    const orgType = req.organization.organizationType;
    if (orgType !== 'ngo' && orgType !== 'community_org') {
      throw new ForbiddenError('Action requires an NGO or community organization account');
    }
    if (req.organization.verificationStatus !== 'verified') {
      throw new ForbiddenError(
        `Your organization status is '${req.organization.verificationStatus}'. Only verified NGOs can perform this action.`
      );
    }
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(minimumRoleOrRoles: UserRole | UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.membership) {
        throw new ForbiddenError('Organization membership required');
      }

      const userRole = req.membership.role;

      if (Array.isArray(minimumRoleOrRoles)) {
        if (!minimumRoleOrRoles.includes(userRole)) {
          throw new ForbiddenError(`Action requires one of the following roles: ${minimumRoleOrRoles.join(', ')}`);
        }
      } else {
        const requiredRank = ROLE_RANKS[minimumRoleOrRoles];
        const userRank = ROLE_RANKS[userRole] || 0;
        if (userRank < requiredRank) {
          throw new ForbiddenError(`Action requires minimum role '${minimumRoleOrRoles}', but your role is '${userRole}'`);
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
