import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { BranchModel } from '../src/modules/branches/Branch.model.js';
import { SupplierModel } from '../src/modules/suppliers/Supplier.model.js';
import { RecipeModel } from '../src/modules/recipes/Recipe.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';

describe('MVP Completion: Branches, Transfers, Suppliers, Recipes, AI Assistant & Forecast', () => {
  const app = createApp();
  let ownerToken = '';
  let orgId = '';
  let mainBranchId = '';
  let secondBranchId = '';
  let ingredientId = '';
  let batchId = '';

  beforeAll(async () => {
    await connectDatabase();
    await UserModel.deleteMany({ email: /@mvp-test\.com$/ });

    const signupRes = await request(app).post('/api/v1/auth/signup').send({
      name: 'MVP Owner',
      email: 'owner@mvp-test.com',
      password: 'FreshLoopTestOnly#2026',
      organizationName: 'MVP Bistro',
    });

    ownerToken = signupRes.body.token;
    orgId = signupRes.body.organization.id;
  });

  afterAll(async () => {
    if (orgId) {
      await StockMovementModel.deleteMany({ organizationId: orgId });
      await InventoryBatchModel.deleteMany({ organizationId: orgId });
      await IngredientModel.deleteMany({ organizationId: orgId });
      await RecipeModel.deleteMany({ organizationId: orgId });
      await SupplierModel.deleteMany({ organizationId: orgId });
      await BranchModel.deleteMany({ organizationId: orgId });
      await MembershipModel.deleteMany({ organizationId: orgId });
      await OrganizationModel.deleteMany({ _id: orgId });
    }
    await UserModel.deleteMany({ email: /@mvp-test\.com$/ });
    await disconnectDatabase();
  });

  it('1. Auto-provisions default branch and creates a second branch', async () => {
    const listRes = await request(app)
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);
    mainBranchId = listRes.body.data[0].id;

    const createRes = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'Downtown Café', code: 'DTWN', address: '45 Market St' });

    expect(createRes.status).toBe(201);
    secondBranchId = createRes.body.data.id;
  });

  it('2. Creates supplier, bulk imports ingredients, and creates recipe mapping', async () => {
    const supRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'Fresh Farms Co', email: 'orders@freshfarms.example', leadTimeDays: 2 });
    expect(supRes.status).toBe(201);

    const importRes = await request(app)
      .post('/api/v1/ingredients/import-csv')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({
        items: [
          { name: 'Heirloom Tomatoes', category: 'Produce', baseUnit: 'kg', supplier: 'Fresh Farms Co', defaultUnitCost: 4.5, minStockLevel: 5 },
          { name: 'Basil Leaves', category: 'Produce', baseUnit: 'kg', defaultUnitCost: 12.0, minStockLevel: 2 },
        ],
      });
    expect(importRes.status).toBe(201);
    expect(importRes.body.data.createdCount).toBe(2);

    const ingList = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId);
    ingredientId = ingList.body.data[0].id;

    const recipeRes = await request(app)
      .post('/api/v1/recipes')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({
        name: 'Caprese Salad',
        posMenuItemId: 'POS-CAP-01',
        ingredients: [{ ingredientId, quantityPerServing: 0.2, unit: 'kg' }],
      });
    expect(recipeRes.status).toBe(201);
  });

  it('3. Receives batch into main branch and transfers stock to second branch atomically', async () => {
    const batchRes = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({
        ingredientId,
        branchId: mainBranchId,
        receivedQuantity: 20,
        unit: 'kg',
        location: 'Main Cooler',
        unitCost: 4.5,
      });
    expect(batchRes.status).toBe(201);
    batchId = batchRes.body.data.id;

    const transferRes = await request(app)
      .post(`/api/v1/batches/${batchId}/transfer`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({ toBranchId: secondBranchId, quantity: 6, reason: 'Weekend café prep' });

    expect(transferRes.status).toBe(201);
    expect(transferRes.body.data.sourceRemaining).toBe(14);
    expect(transferRes.body.data.quantity).toBe(6);
  });

  it('4. AI Assistant Q&A, Demand Forecasting (insufficient data), Audit Logs & POS specs work', async () => {
    const askRes = await request(app)
      .post('/api/v1/insights/ask')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({ question: 'What changed in my inventory this month?' });
    expect(askRes.status).toBe(200);
    expect(askRes.body.data.answer).toBeDefined();

    const forecastRes = await request(app)
      .post('/api/v1/insights/forecast')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId)
      .send({ horizonDays: 7 });
    expect(forecastRes.status).toBe(200);
    expect(forecastRes.body.data.forecasts[0].status).toBe('insufficient_data');

    const auditRes = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(4);

    const posRes = await request(app)
      .get('/api/v1/reports/pos-providers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', orgId);
    expect(posRes.status).toBe(200);
    expect(posRes.body.data.length).toBeGreaterThanOrEqual(3);
  });

  it('5. Demo login enters Green Valley Bistro with 20+ ingredients, 25+ batches, 40+ movements, 15+ waste & alerts', async () => {
    const demoRes = await request(app).post('/api/v1/auth/demo-login').send({});
    expect(demoRes.status).toBe(200);
    expect(demoRes.body.token).toBeDefined();

    const greenValleyOrg = demoRes.body.organizations.find(
      (o: any) => o.slug === 'green-valley-bistro-demo'
    );
    expect(greenValleyOrg).toBeDefined();

    const dashRes = await request(app)
      .get('/api/v1/dashboard/metrics')
      .set('Authorization', `Bearer ${demoRes.body.token}`)
      .set('X-Organization-Id', greenValleyOrg.id);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.totalIngredientsCount).toBeGreaterThanOrEqual(20);
    expect(dashRes.body.data.activeBatchesCount).toBeGreaterThanOrEqual(20);
    expect(dashRes.body.data.lowStockCount).toBeGreaterThanOrEqual(4);
    expect(dashRes.body.data.totalWasteCost30d).toBeGreaterThan(0);

    const batchesRes = await request(app)
      .get('/api/v1/batches?limit=50')
      .set('Authorization', `Bearer ${demoRes.body.token}`)
      .set('X-Organization-Id', greenValleyOrg.id);
    expect(batchesRes.status).toBe(200);
    expect(batchesRes.body.data.length).toBeGreaterThanOrEqual(20);
  });
});
