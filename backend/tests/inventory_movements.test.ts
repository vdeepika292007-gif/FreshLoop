import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';

describe('Phase 3: Inventory Batches & Stock Movements Integration', () => {
  const app = createApp();

  let userToken: string;
  let userOrgId: string;
  let otherOrgToken: string;
  let otherOrgId: string;
  let ingredientId: string;
  let createdBatchId: string;

  beforeAll(async () => {
    await connectDatabase();

    // 1. Setup primary user
    const res1 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Manager Marco',
      email: 'marco@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Trattoria Marco',
    });
    userToken = res1.body.token;
    userOrgId = res1.body.organization.id;

    // 2. Setup second organization user
    const res2 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Chloe',
      email: 'chloe@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Café Chloe',
    });
    otherOrgToken = res2.body.token;
    otherOrgId = res2.body.organization.id;

    // 3. Create ingredient
    const ingRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        name: 'Arborio Rice',
        category: 'Dry Goods & Grains',
        baseUnit: 'kg',
      });
    ingredientId = ingRes.body.data.id;
  });

  afterAll(async () => {
    const orgIds = [userOrgId, otherOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await IngredientModel.deleteMany({ organizationId: { $in: orgIds } });
      await InventoryBatchModel.deleteMany({ organizationId: { $in: orgIds } });
      await StockMovementModel.deleteMany({ organizationId: { $in: orgIds } });
    }
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
    await disconnectDatabase();
  });

  it('1. Receive stock creates batch and automatically records initial "receive" movement in ledger', async () => {
    const res = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId,
        receivedQuantity: 50,
        unit: 'kg',
        location: 'Dry Storage Shelf 3',
        operatorRecordedDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        dateLabelType: 'Best Before',
        notes: 'Delivery from Italian Specialty Foods',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.currentQuantity).toBe(50);
    expect(res.body.data.batchNumber).toBeDefined();

    createdBatchId = res.body.data.id;

    // Verify stock movement ledger has the 'receive' entry
    const movementsRes = await request(app)
      .get(`/api/v1/stock-movements?batchId=${createdBatchId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId);

    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.data.length).toBe(1);
    expect(movementsRes.body.data[0].type).toBe('receive');
    expect(movementsRes.body.data[0].quantity).toBe(50);
  });

  it('2. Prevents stock receiving with unit mismatch', async () => {
    const res = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        ingredientId,
        receivedQuantity: 10,
        unit: 'liters', // mismatch: ingredient is 'kg'
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Unit mismatch');
  });

  it('3. Record usage movement decrements batch currentQuantity atomically', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/use')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        batchId: createdBatchId,
        quantity: 15,
        reason: 'Dinner Service Risotto Prep',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.remainingQuantity).toBe(35); // 50 - 15 = 35
    expect(res.body.data.batchStatus).toBe('active');
  });

  it('4. Prevents using more stock than is available in the batch', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/use')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        batchId: createdBatchId,
        quantity: 100, // Only 35 available
        reason: 'Overdraw attempt',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Insufficient stock');
  });

  it('5. Using remaining balance marks batch as depleted', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/use')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        batchId: createdBatchId,
        quantity: 35, // Exact remaining balance
        reason: 'Weekend Catering Event',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.remainingQuantity).toBe(0);
    expect(res.body.data.batchStatus).toBe('depleted');
  });

  it('6. Adjust movement updates balance with audit explanation', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/adjust')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Organization-Id', userOrgId)
      .send({
        batchId: createdBatchId,
        adjustmentType: 'increase',
        quantity: 5,
        reason: 'Physical inventory recount found unrecorded sealed bag',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.newCurrentQuantity).toBe(5);
    expect(res.body.data.status).toBe('active');
  });

  it('7. Organization isolation: Another organization CANNOT view or alter this batch', async () => {
    const res = await request(app)
      .post('/api/v1/stock-movements/use')
      .set('Authorization', `Bearer ${otherOrgToken}`)
      .set('X-Organization-Id', otherOrgId)
      .send({
        batchId: createdBatchId,
        quantity: 2,
        reason: 'Cross-tenant illegal use',
      });

    expect(res.status).toBe(404);
    expect(res.body.message).toContain('not found in this organization');
  });
});
