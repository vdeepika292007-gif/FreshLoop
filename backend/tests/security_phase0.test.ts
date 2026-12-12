import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { parseAndValidateEnv, DEV_DEFAULT_SECRETS, env } from '../src/config/env.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';
import { createIdempotentStockMovement } from '../src/utils/orgScope.js';

const app = createApp();

describe('Phase 0: Security, Isolation, Permissions & Idempotency', () => {
  const createdOrgIds: mongoose.Types.ObjectId[] = [];
  const createdUserIds: mongoose.Types.ObjectId[] = [];

  let orgAToken = '';
  let orgAId = '';
  let orgBToken = '';
  let orgBId = '';

  beforeAll(async () => {
    await connectDatabase();

    const ts = Date.now();
    const resA = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase0 Owner A',
      email: `phase0-a-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase0 Kitchen A ${ts}`,
    });
    orgAToken = resA.body.token;
    orgAId = resA.body.organization.id;
    createdUserIds.push(new mongoose.Types.ObjectId(resA.body.user.id));
    createdOrgIds.push(new mongoose.Types.ObjectId(orgAId));

    const resB = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase0 Owner B',
      email: `phase0-b-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase0 Kitchen B ${ts}`,
    });
    orgBToken = resB.body.token;
    orgBId = resB.body.organization.id;
    createdUserIds.push(new mongoose.Types.ObjectId(resB.body.user.id));
    createdOrgIds.push(new mongoose.Types.ObjectId(orgBId));
  });

  afterAll(async () => {
    if (createdOrgIds.length > 0) {
      await Promise.all([
        StockMovementModel.deleteMany({ organizationId: { $in: createdOrgIds } }),
        IngredientModel.deleteMany({ organizationId: { $in: createdOrgIds } }),
        MembershipModel.deleteMany({ organizationId: { $in: createdOrgIds } }),
        OrganizationModel.deleteMany({ _id: { $in: createdOrgIds } }),
      ]);
    }
    if (createdUserIds.length > 0) {
      await UserModel.deleteMany({ _id: { $in: createdUserIds } });
    }
    await disconnectDatabase();
  });

  it('1. Production env validation rejects missing or default secrets', () => {
    expect(() =>
      parseAndValidateEnv({
        NODE_ENV: 'production',
      } as NodeJS.ProcessEnv)
    ).toThrow(/Production secret validation failed/);

    expect(() =>
      parseAndValidateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: DEV_DEFAULT_SECRETS.JWT_SECRET,
        COOKIE_SECRET: 'a_very_unique_cookie_secret_at_least_32_characters_long',
        AI_SERVICE_SECRET: 'a_very_unique_ai_secret_at_least_32_characters_long',
      } as NodeJS.ProcessEnv)
    ).toThrow(/JWT_SECRET/);

    const validProd = parseAndValidateEnv({
      NODE_ENV: 'production',
      JWT_SECRET: 'prod_jwt_secret_unique_random_string_over_32_chars_123',
      COOKIE_SECRET: 'prod_cookie_secret_unique_random_string_over_32_chars_456',
      AI_SERVICE_SECRET: 'prod_ai_secret_unique_random_string_over_32_chars_789',
    } as NodeJS.ProcessEnv);

    expect(validProd.ENABLE_DEMO).toBe(false);
  });

  it('2. Demo login is gated by ENABLE_DEMO and uses consistent Green Valley Bistro naming', async () => {
    const prev = env.ENABLE_DEMO;
    try {
      env.ENABLE_DEMO = false;
      const blocked = await request(app).post('/api/v1/auth/demo-login').send({});
      expect(blocked.status).toBe(403);

      env.ENABLE_DEMO = true;
      const allowed = await request(app).post('/api/v1/auth/demo-login').send({});
      expect(allowed.status).toBe(200);
      expect(allowed.body.message).toContain('Green Valley Bistro');
      expect(allowed.body.message).not.toContain('Green Fork');
      expect(Array.isArray(allowed.body.organizations[0].permissions)).toBe(true);
    } finally {
      env.ENABLE_DEMO = prev;
    }
  });

  it('3. Global rate limiting headers are present on /api/v1 routes', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit']).toBeDefined();
    expect(res.body.organizations[0].currency).toBe('INR');
    expect(res.body.organizations[0].timezone).toBe('Asia/Kolkata');
    expect(res.body.organizations[0].permissions).toContain('inventory:manage');
  });

  it('4. Cross-organization access is strictly blocked', async () => {
    const createRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Organization-Id', orgAId)
      .send({ name: 'OrgA Secret Spice', category: 'Other', baseUnit: 'kg' });
    expect(createRes.status).toBe(201);

    const crossRead = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${orgBToken}`)
      .set('X-Organization-Id', orgAId);
    expect(crossRead.status).toBe(403);
  });

  it('5. StockMovement idempotency prevents duplicate movements on retry', async () => {
    const ing = await IngredientModel.create({
      organizationId: orgAId,
      name: `Idempotent Rice ${Date.now()}`,
      category: 'Dry Goods & Grains',
      baseUnit: 'kg',
      createdBy: createdUserIds[0],
    });

    const key = `purchase:test:${Date.now()}:line1`;
    const first = await createIdempotentStockMovement({
      organizationId: new mongoose.Types.ObjectId(orgAId),
      ingredientId: ing._id as mongoose.Types.ObjectId,
      type: 'receive',
      quantity: 25,
      unit: 'kg',
      actorId: createdUserIds[0],
      reason: 'Initial purchase receipt',
      idempotencyKey: key,
      refType: 'Purchase',
      refId: 'test-purchase-1',
    });
    expect(first.created).toBe(true);

    const retry = await createIdempotentStockMovement({
      organizationId: new mongoose.Types.ObjectId(orgAId),
      ingredientId: ing._id as mongoose.Types.ObjectId,
      type: 'receive',
      quantity: 25,
      unit: 'kg',
      actorId: createdUserIds[0],
      reason: 'Initial purchase receipt',
      idempotencyKey: key,
      refType: 'Purchase',
      refId: 'test-purchase-1',
    });
    expect(retry.created).toBe(false);
    expect(retry.movement._id.toString()).toBe(first.movement._id.toString());

    const count = await StockMovementModel.countDocuments({
      organizationId: orgAId,
      idempotencyKey: key,
    });
    expect(count).toBe(1);
  });
});
