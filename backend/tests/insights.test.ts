import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { InsightRunModel } from '../src/modules/insights/InsightRun.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { WasteEventModel } from '../src/modules/waste-events/WasteEvent.model.js';

describe('Phase 6: Advisory Insights Integration', () => {
  const app = createApp();

  let userToken: string;
  let userOrgId: string;
  let otherOrgToken: string;
  let otherOrgId: string;

  beforeAll(async () => {
    await connectDatabase();

    // 1. Setup User 1
    const res1 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Oliver',
      email: 'oliver@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Oliver Kitchen',
    });
    userToken = res1.body.token;
    userOrgId = res1.body.organization.id;

    // 2. Setup User 2
    const res2 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Paula',
      email: 'paula@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Paula Diner',
    });
    otherOrgToken = res2.body.token;
    otherOrgId = res2.body.organization.id;

    // Add ingredient and sample waste
    const ing = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({ name: 'Baby Spinach', category: 'Produce', baseUnit: 'kg' });

    await request(app)
      .post('/api/v1/waste-events')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId: ing.body.data.id,
        quantity: 1.5,
        unit: 'kg',
        reason: 'Spoilage',
      });
  });

  afterAll(async () => {
    const orgIds = [userOrgId, otherOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await IngredientModel.deleteMany({ organizationId: { $in: orgIds } });
      await WasteEventModel.deleteMany({ organizationId: { $in: orgIds } });
      await InsightRunModel.deleteMany({ organizationId: { $in: orgIds } });
    }
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
    await disconnectDatabase();
  });

  it('1. POST /api/v1/insights/generate generates evidence-backed advisory insights and persists run', async () => {
    const res = await request(app)
      .post('/api/v1/insights/generate')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({ days: 30 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.runId).toBeDefined();
    expect(res.body.insights.length).toBeGreaterThanOrEqual(1);

    const firstInsight = res.body.insights[0];
    expect(firstInsight.title).toBeDefined();
    expect(firstInsight.summary).toBeDefined();
    expect(firstInsight.evidence).toBeDefined();
    expect(firstInsight.limitations).toBeDefined();
    expect(firstInsight.humanReviewRequired).toBe(true);

    // Verify persisted in DB
    const persisted = await InsightRunModel.findById(res.body.runId);
    expect(persisted).toBeDefined();
    expect(persisted?.organizationId.toString()).toBe(userOrgId);
  });

  it('2. GET /api/v1/insights retrieves previous runs for organization', async () => {
    const res = await request(app)
      .get('/api/v1/insights')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('3. Organization isolation: Other organization has 0 insight runs', async () => {
    const res = await request(app)
      .get('/api/v1/insights')
      .set('Authorization', `Bearer ${otherOrgToken}`)
      .set('X-Organization-Id', otherOrgId);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0);
  });
});
