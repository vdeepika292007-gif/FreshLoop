import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { WasteEventModel } from '../src/modules/waste-events/WasteEvent.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';

describe('Phase 5: Dashboard Analytics & Reports Integration', () => {
  const app = createApp();

  let userToken: string;
  let userOrgId: string;
  let otherOrgToken: string;
  let otherOrgId: string;

  beforeAll(async () => {
    await connectDatabase();

    // Setup User 1 & Org
    const res1 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Marcus',
      email: 'marcus@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Marcus Brasserie',
    });
    userToken = res1.body.token;
    userOrgId = res1.body.organization.id;

    // Setup Other User
    const res2 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Nina',
      email: 'nina@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Nina Bakery',
    });
    otherOrgToken = res2.body.token;
    otherOrgId = res2.body.organization.id;

    // Add 2 Ingredients
    const ing1 = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({ name: 'Butter', category: 'Dairy', baseUnit: 'kg' });

    const ing2 = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({ name: 'Salmon Fillets', category: 'Seafood', baseUnit: 'kg' });

    // Receive Batch for Butter
    const batchRes = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId: ing1.body.data.id,
        receivedQuantity: 30,
        unit: 'kg',
        location: 'Dairy Cooler',
        operatorRecordedDate: new Date(Date.now() + 1 * 86400000).toISOString(), // due in 1 day
        dateLabelType: 'Use By',
      });

    // Log Waste Event
    await request(app)
      .post('/api/v1/waste-events')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId: ing2.body.data.id,
        quantity: 2.5,
        unit: 'kg',
        reason: 'Spoilage',
        notes: 'Excessive moisture in packaging',
      });
  });

  afterAll(async () => {
    const orgIds = [userOrgId, otherOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await IngredientModel.deleteMany({ organizationId: { $in: orgIds } });
      await InventoryBatchModel.deleteMany({ organizationId: { $in: orgIds } });
      await WasteEventModel.deleteMany({ organizationId: { $in: orgIds } });
      await StockMovementModel.deleteMany({ organizationId: { $in: orgIds } });
    }
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
    await disconnectDatabase();
  });

  it('1. GET /api/v1/dashboard/metrics returns real database-derived totals', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/metrics')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.activeBatchesCount).toBe(1);
    expect(res.body.data.totalIngredientsCount).toBe(2);
    expect(res.body.data.reviewQueueCount).toBe(1); // butter batch due in 1 day
    expect(res.body.data.wasteByReason.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.recentMovements.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.recentWasteEvents.length).toBeGreaterThanOrEqual(1);
  });

  it('2. GET /api/v1/reports/summary aggregates period metrics accurately', async () => {
    const res = await request(app)
      .get('/api/v1/reports/summary')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.wasteByReason.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.topWastedIngredients.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.inventoryByCategory.length).toBeGreaterThanOrEqual(1);
  });

  it('3. GET /api/v1/reports/export/inventory.csv returns CSV file with headers and rows', async () => {
    const res = await request(app)
      .get('/api/v1/reports/export/inventory.csv')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Batch Lot #,Ingredient,Category');
    expect(res.text).toContain('Butter');
  });

  it('4. Organization isolation: Second organization sees 0 counts, empty Needs Attention, and incomplete setupChecklist', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/metrics')
      .set('Authorization', `Bearer ${otherOrgToken}`)
      .set('X-Organization-Id', otherOrgId);

    expect(res.status).toBe(200);
    expect(res.body.data.activeBatchesCount).toBe(0);
    expect(res.body.data.totalIngredientsCount).toBe(0);
    expect(res.body.data.reviewQueueCount).toBe(0);
    expect(res.body.data.needsAttention).toEqual([]);
    expect(res.body.data.kpis.weeklyWasteCost.eventsCount).toBe(0);
    expect(res.body.data.setupChecklist.isComplete).toBe(false);
    expect(res.body.data.setupChecklist.completedCount).toBe(0);
  });

  it('5. Branch awareness: ?branchId filters metrics and rejects invalid/foreign branchId', async () => {
    const branchRes = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({ name: 'Indiranagar Branch', code: 'IND-01' });
    expect(branchRes.status).toBe(201);
    const branchId = branchRes.body.data.id;

    const scoped = await request(app)
      .get(`/api/v1/dashboard/metrics?branchId=${branchId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);
    expect(scoped.status).toBe(200);
    expect(scoped.body.data.scopeLabel).toBe('Indiranagar Branch');
    expect(scoped.body.data.selectedBranch.id).toBe(branchId);
    // Existing batches were created without branchId, so branch-scoped count is 0
    expect(scoped.body.data.activeBatchesCount).toBe(0);

    // Foreign branchId from userOrg cannot be queried by otherOrg
    const foreignBranch = await request(app)
      .get(`/api/v1/dashboard/metrics?branchId=${branchId}`)
      .set('Authorization', `Bearer ${otherOrgToken}`)
      .set('X-Organization-Id', otherOrgId);
    expect(foreignBranch.status).toBe(400);
  });
});
