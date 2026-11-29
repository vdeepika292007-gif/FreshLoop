import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../src/modules/waste-events/WasteEvent.model.js';
import { InsightRunModel } from '../src/modules/insights/InsightRun.model.js';

describe('Phase 7: End-to-End Operational Lifecycle & Security Verification', () => {
  const app = createApp();

  let token: string;
  let orgId: string;
  let intruderToken: string;
  let intruderOrgId: string;

  let ingredientId: string;
  let batchId: string;

  beforeAll(async () => {
    await connectDatabase();
  });

  afterAll(async () => {
    const orgIds = [orgId, intruderOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await IngredientModel.deleteMany({ organizationId: { $in: orgIds } });
      await InventoryBatchModel.deleteMany({ organizationId: { $in: orgIds } });
      await StockMovementModel.deleteMany({ organizationId: { $in: orgIds } });
      await WasteEventModel.deleteMany({ organizationId: { $in: orgIds } });
      await InsightRunModel.deleteMany({ organizationId: { $in: orgIds } });
    }
    await UserModel.deleteMany({ email: /@e2e-freshloop\.com$/ });
    await disconnectDatabase();
  });

  it('Step 1: Onboard kitchen operator and establish workspace', async () => {
    const res = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Laurent',
      email: 'laurent@e2e-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Laurent Fine Dining',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.organization.role).toBe('owner');

    token = res.body.token;
    orgId = res.body.organization.id;
  });

  it('Step 2: Add essential ingredients to catalogue', async () => {
    const res = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        name: 'Arborio Risotto Rice',
        category: 'Dry Goods & Grains',
        baseUnit: 'kg',
        supplier: 'Milano Provisions Ltd.',
        storageNotes: 'Store in airtight containers below 20C',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Arborio Risotto Rice');
    ingredientId = res.body.data.id;
  });

  it('Step 3: Receive incoming delivery lot into inventory', async () => {
    const res = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        ingredientId,
        receivedQuantity: 50,
        unit: 'kg',
        location: 'Dry Storage Section 2',
        operatorRecordedDate: new Date(Date.now() + 2 * 86400000).toISOString(), // due in 2 days
        dateLabelType: 'Best Before',
        notes: 'Arrived in sealed 10x 5kg sacks',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.currentQuantity).toBe(50);
    expect(res.body.data.batchNumber).toBeDefined();
    batchId = res.body.data.id;
  });

  it('Step 4: Record daily prep usage and verify atomic stock deduction', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/use')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        batchId,
        quantity: 12.5,
        reason: 'Lunch Risotto Service',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.remainingQuantity).toBe(37.5);
  });

  it('Step 5: Record physical recount adjustment with compliance explanation', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/adjust')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        batchId,
        adjustmentType: 'decrease',
        quantity: 0.5,
        reason: 'Measured tare weight variance after decanting into bins',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.newCurrentQuantity).toBe(37.0);
  });

  it('Step 6: Log food waste incident linked to batch and verify ledger update', async () => {
    const res = await request(app)
      .post('/api/v1/waste-events')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        ingredientId,
        batchId,
        quantity: 1.0,
        unit: 'kg',
        reason: 'Damage / Spill',
        notes: 'Container corner tear during shelf restock',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.remainingBatchStock).toBe(36.0); // 37.0 - 1.0 = 36.0
  });

  it('Step 7: Recorded-date queue alerts operator of approaching review window', async () => {
    const res = await request(app)
      .get('/api/v1/alerts')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);

    expect(res.status).toBe(200);
    expect(res.body.meta.foodSafetyNotice).toBeDefined();
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].batchId).toBe(batchId);
    expect(res.body.data[0].urgency).toBe('upcoming');
  });

  it('Step 8: Dashboard metrics accurately reflect real persisted operational data', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/metrics')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);

    expect(res.status).toBe(200);
    expect(res.body.data.activeBatchesCount).toBe(1);
    expect(res.body.data.totalIngredientsCount).toBe(1);
    expect(res.body.data.reviewQueueCount).toBe(1);
    expect(res.body.data.recentMovements.length).toBeGreaterThanOrEqual(3); // receive, use, adjust, waste
  });

  it('Step 9: Reports endpoint exports valid CSV data', async () => {
    const res = await request(app)
      .get('/api/v1/reports/export/inventory.csv')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);

    expect(res.status).toBe(200);
    expect(res.text).toContain('Arborio Risotto Rice');
  });

  it('Step 10: Generate evidence-backed advisory insights', async () => {
    const res = await request(app)
      .post('/api/v1/insights/generate')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ days: 30 });

    expect(res.status).toBe(200);
    expect(res.body.insights.length).toBeGreaterThanOrEqual(1);
    expect(res.body.insights[0].humanReviewRequired).toBe(true);
  });

  it('Step 11: Security check: Another organization CANNOT access or tamper with data', async () => {
    // Setup unrelated user
    const resIntruder = await request(app).post('/api/v1/auth/signup').send({
      name: 'Intruder Dave',
      email: 'dave@e2e-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Dave Cafe',
    });
    intruderToken = resIntruder.body.token;
    intruderOrgId = resIntruder.body.organization.id;

    // Intruder attempts to read Chef Laurent's batches
    const readAttempt = await request(app)
      .get(`/api/v1/batches?ingredientId=${ingredientId}`)
      .set('Authorization', `Bearer ${intruderToken}`)
      .set('X-Organization-Id', intruderOrgId);

    expect(readAttempt.status).toBe(200);
    expect(readAttempt.body.data.length).toBe(0); // Cannot see Laurent's batches

    // Intruder attempts to supply Laurent's orgId in header
    const spoofAttempt = await request(app)
      .get(`/api/v1/batches`)
      .set('Authorization', `Bearer ${intruderToken}`)
      .set('X-Organization-Id', orgId); // Laurent's org

    expect(spoofAttempt.status).toBe(403); // Forbidden!
  });
});
