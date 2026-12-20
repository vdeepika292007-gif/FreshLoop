import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getAuthCookieOptions } from '../src/modules/auth/auth.routes.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';

describe('Phase 1: Authentication & Organizations Integration', () => {
  const app = createApp();

  beforeAll(async () => {
    await connectDatabase();
    // Clean test collections
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
  });

  afterAll(async () => {
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
    await disconnectDatabase();
  });

  let user1Token: string;
  let user1OrgId: string;
  let user2Token: string;
  let user2OrgId: string;

  it('1. User 1 signs up successfully and receives default organization with owner role', async () => {
    const res = await request(app)
      .post('/api/v1/auth/signup')
      .send({
        name: 'Chef Alice',
        email: 'alice@test-freshloop.com',
        password: 'Password123!',
        organizationName: 'Bistro Alice',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('alice@test-freshloop.com');
    expect(res.body.organization.name).toBe('Bistro Alice');
    expect(res.body.organization.role).toBe('owner');

    user1Token = res.body.token;
    user1OrgId = res.body.organization.id;
  });

  it('2. User 1 logs in and receives profile and organizations', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'alice@test-freshloop.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.organizations.length).toBeGreaterThanOrEqual(1);
    expect(res.body.organizations[0].id).toBe(user1OrgId);
  });

  it('3. User 2 signs up and gets their own distinct organization', async () => {
    const res = await request(app)
      .post('/api/v1/auth/signup')
      .send({
        name: 'Bob Baker',
        email: 'bob@test-freshloop.com',
        password: 'Password123!',
        organizationName: 'Bakehouse Bob',
      });

    expect(res.status).toBe(201);
    expect(res.body.organization.name).toBe('Bakehouse Bob');

    user2Token = res.body.token;
    user2OrgId = res.body.organization.id;
  });

  it('4. Organization isolation: User 1 CANNOT access User 2 organization records', async () => {
    const res = await request(app)
      .get(`/api/v1/organizations/${user2OrgId}`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('X-Organization-Id', user2OrgId);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('5. User 1 invites User 2 as manager to User 1 organization', async () => {
    const res = await request(app)
      .post(`/api/v1/organizations/${user1OrgId}/invites`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('X-Organization-Id', user1OrgId)
      .send({
        email: 'bob@test-freshloop.com',
        role: 'manager',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.role).toBe('manager');

    // Activate membership for test
    const user2 = await UserModel.findOne({ email: 'bob@test-freshloop.com' });
    await MembershipModel.findOneAndUpdate(
      { organizationId: user1OrgId, userId: user2?._id },
      { status: 'active' }
    );
  });

  it('6. User 2 can now access User 1 organization with manager role', async () => {
    const res = await request(app)
      .get(`/api/v1/organizations/${user1OrgId}`)
      .set('Authorization', `Bearer ${user2Token}`)
      .set('X-Organization-Id', user1OrgId);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(user1OrgId);
    expect(res.body.data.role).toBe('manager');
  });

  it('7. Role permission check: Manager CANNOT update organization settings (Owner/Admin required)', async () => {
    const res = await request(app)
      .patch(`/api/v1/organizations/${user1OrgId}`)
      .set('Authorization', `Bearer ${user2Token}`)
      .set('X-Organization-Id', user1OrgId)
      .send({
        name: 'Hacked Organization Name',
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('8. Role permission check: Owner CAN update organization settings', async () => {
    const res = await request(app)
      .patch(`/api/v1/organizations/${user1OrgId}`)
      .set('Authorization', `Bearer ${user1Token}`)
      .set('X-Organization-Id', user1OrgId)
      .send({
        name: 'Bistro Alice & Co.',
        settings: { reminderLeadDays: 5 },
      });

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Bistro Alice & Co.');
    expect(res.body.data.settings.reminderLeadDays).toBe(5);
  });

  it('9. Auth cookie options use SameSite=None and Secure=true in production, SameSite=Lax in development', () => {
    expect(getAuthCookieOptions('production')).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });
    expect(getAuthCookieOptions('development')).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
  });
});
