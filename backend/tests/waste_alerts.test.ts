import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { WasteEventModel } from '../src/modules/waste-events/WasteEvent.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';

describe('Phase 4: Waste Logging & Recorded-Date Alerts Integration', () => {
  const app = createApp();

  let userToken: string;
  let userOrgId: string;
  let ingredientId: string;
  let batchId: string;

  beforeAll(async () => {
    await connectDatabase();

    // 1. Setup user & organization
    const res = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Daniel',
      email: 'daniel@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Daniel Bistro',
    });
    userToken = res.body.token;
    userOrgId = res.body.organization.id;

    // 2. Setup ingredient
    const ingRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        name: 'Fresh Strawberries',
        category: 'Produce',
        baseUnit: 'kg',
      });
    ingredientId = ingRes.body.data.id;

    // 3. Setup batch with date 2 days in the future (within 3-day window)
    const twoDaysAhead = new Date(Date.now() + 2 * 86400000).toISOString();
    const batchRes = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId,
        receivedQuantity: 20,
        unit: 'kg',
        location: 'Walk-in Cooler 1',
        operatorRecordedDate: twoDaysAhead,
        dateLabelType: 'Use By',
      });
    batchId = batchRes.body.data.id;
  });

  afterAll(async () => {
    if (userOrgId) {
      await IngredientModel.deleteMany({ organizationId: userOrgId });
      await InventoryBatchModel.deleteMany({ organizationId: userOrgId });
      await WasteEventModel.deleteMany({ organizationId: userOrgId });
      await StockMovementModel.deleteMany({ organizationId: userOrgId });
    }
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
    await disconnectDatabase();
  });

  it('1. Log waste event against batch decrements batch balance and logs movement', async () => {
    const res = await request(app)
      .post('/api/v1/waste-events')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId,
        batchId,
        quantity: 4,
        unit: 'kg',
        reason: 'Spoilage',
        notes: 'Mold detected on bottom layer',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.remainingBatchStock).toBe(16); // 20 - 4 = 16

    // Verify stock movement ledger received 'waste' entry
    const movementsRes = await request(app)
      .get(`/api/v1/stock-movements?batchId=${batchId}&type=waste`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.data.length).toBe(1);
    expect(movementsRes.body.data[0].type).toBe('waste');
    expect(movementsRes.body.data[0].quantity).toBe(4);
  });

  it('2. Log waste event without batch (e.g. prep trim) succeeds', async () => {
    const res = await request(app)
      .post('/api/v1/waste-events')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId,
        quantity: 0.5,
        unit: 'kg',
        reason: 'Preparation Waste',
        notes: 'Stemming and trimming',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.reason).toBe('Preparation Waste');
  });

  it('3. Recorded-date review queue returns items within reminder window with mandatory notice', async () => {
    const res = await request(app)
      .get('/api/v1/alerts')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.meta.foodSafetyNotice).toContain('Mandatory Notice');
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    const alertItem = res.body.data.find((a: any) => a.batchId === batchId);
    expect(alertItem).toBeDefined();
    expect(alertItem.urgency).toBe('upcoming');
    expect(alertItem.daysRemaining).toBeLessThanOrEqual(3);
    expect(alertItem.dateLabelType).toBe('Use By');
  });

  it('4. Low-stock threshold alerts and waste cost calculations are consistent', async () => {
    const ingRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        name: 'Truffle Butter',
        category: 'Dairy',
        baseUnit: 'kg',
        defaultUnitCost: 12,
        minStockLevel: 10,
        supplier: 'Normandy Creamery',
      });
    expect(ingRes.status).toBe(201);
    const truffleId = ingRes.body.data.id;

    const batchRes = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId: truffleId,
        receivedQuantity: 4,
        unit: 'kg',
        location: 'Walk-in Cooler',
        unitCost: 12,
      });
    expect(batchRes.status).toBe(201);
    const truffleBatchId = batchRes.body.data.id;

    const wasteRes = await request(app)
      .post('/api/v1/waste-events')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId: truffleId,
        batchId: truffleBatchId,
        quantity: 1,
        unit: 'kg',
        reason: 'Spoilage',
      });
    expect(wasteRes.status).toBe(201);
    expect(wasteRes.body.data.estimatedCost).toBe(12);

    const alertsRes = await request(app)
      .get('/api/v1/alerts')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);
    expect(alertsRes.status).toBe(200);
    const lowItem = alertsRes.body.lowStockAlerts.find((a: any) => a.ingredientId === truffleId);
    expect(lowItem).toBeDefined();
    expect(lowItem.currentOnHand).toBe(3);
    expect(lowItem.minStockLevel).toBe(10);
    expect(lowItem.deficit).toBe(7);
    expect(lowItem.status).toBe('low_stock');
  });
});
