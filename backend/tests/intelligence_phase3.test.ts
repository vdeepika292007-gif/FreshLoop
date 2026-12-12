import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';
import { PurchaseModel } from '../src/modules/purchases/Purchase.model.js';
import { ReceivingCheckModel } from '../src/modules/receiving/ReceivingCheck.model.js';
import { SpotCountModel } from '../src/modules/spot-counts/SpotCount.model.js';
import { SalesRecordModel } from '../src/modules/sales/SalesRecord.model.js';
import { RecommendationModel } from '../src/modules/intelligence/Recommendation.model.js';
import { SupplierModel } from '../src/modules/suppliers/Supplier.model.js';
import { AuditEventModel } from '../src/modules/audit/AuditEvent.model.js';
import { containsAccusatoryLanguage } from '../src/modules/intelligence/leakRadarService.js';

const app = createApp();

describe('Phase 3: Leak Radar, Today\'s 3 Moves, Price Spikes, Scorecard & Prep Planner', () => {
  const orgIds: mongoose.Types.ObjectId[] = [];
  const userIds: mongoose.Types.ObjectId[] = [];
  let token = '';
  let orgId = '';
  let tomatoId = '';
  let oilId = '';

  beforeAll(async () => {
    await connectDatabase();
    const ts = Date.now();

    const signup = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase3 Owner',
      email: `p3-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase3 Bistro ${ts}`,
    });
    token = signup.body.token;
    orgId = signup.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(signup.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(orgId));

    const tRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'Tomatoes', category: 'Produce', baseUnit: 'kg', defaultUnitCost: 40 });
    tomatoId = tRes.body.data.id;

    const oRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'Cooking oil', category: 'Dry Goods & Grains', baseUnit: 'liters', defaultUnitCost: 140 });
    oilId = oRes.body.data.id;

    await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'FreshFarm Produce', category: 'Produce' });
  });

  afterAll(async () => {
    await Promise.all([
      RecommendationModel.deleteMany({ organizationId: { $in: orgIds } }),
      SalesRecordModel.deleteMany({ organizationId: { $in: orgIds } }),
      SpotCountModel.deleteMany({ organizationId: { $in: orgIds } }),
      ReceivingCheckModel.deleteMany({ organizationId: { $in: orgIds } }),
      PurchaseModel.deleteMany({ organizationId: { $in: orgIds } }),
      StockMovementModel.deleteMany({ organizationId: { $in: orgIds } }),
      InventoryBatchModel.deleteMany({ organizationId: { $in: orgIds } }),
      IngredientModel.deleteMany({ organizationId: { $in: orgIds } }),
      SupplierModel.deleteMany({ organizationId: { $in: orgIds } }),
      AuditEventModel.deleteMany({ organizationId: { $in: orgIds } }),
      MembershipModel.deleteMany({ organizationId: { $in: orgIds } }),
      OrganizationModel.deleteMany({ _id: { $in: orgIds } }),
      UserModel.deleteMany({ _id: { $in: userIds } }),
    ]);
    await disconnectDatabase();
  });

  it('1. Reports insufficient data honestly when history is sparse', async () => {
    const spikes = await request(app)
      .get('/api/v1/intelligence/price-spikes')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(spikes.status).toBe(200);
    expect(spikes.body.data).toEqual([]);

    const radar = await request(app)
      .get('/api/v1/intelligence/leak-radar')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(radar.status).toBe(200);
    expect(radar.body.data.missingData.length).toBeGreaterThan(0);

    const sc = await request(app)
      .get('/api/v1/suppliers/scorecards')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(sc.status).toBe(200);
    expect(sc.body.data[0].status).toBe('Not enough history');
  });

  it('2. Detects tomato 35% price spike, spot-count variance, and enforces neutral language guard', async () => {
    const rates = [40, 42, 41, 56]; // ~36% increase on latest
    for (let i = 0; i < rates.length; i++) {
      const d = new Date(Date.now() - (3 - i) * 5 * 86400000).toISOString().slice(0, 10);
      const p = await request(app)
        .post('/api/v1/purchases')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Organization-Id', orgId)
        .send({
          supplierName: 'FreshFarm Produce',
          invoiceNumber: `INV-TOM-${i + 1}`,
          invoiceDate: d,
          lineItems: [{ rawName: 'Tomatoes', ingredientId: tomatoId, quantity: 20, unit: 'kg', rate: rates[i] }],
        });
      await request(app)
        .post(`/api/v1/purchases/${p.body.data.id}/confirm`)
        .set('Authorization', `Bearer ${token}`)
        .set('X-Organization-Id', orgId)
        .send({});
    }

    // Create 2 spot counts with negative variance on Cooking oil
    for (let s = 0; s < 2; s++) {
      const sc = await SpotCountModel.create({
        organizationId: orgId,
        title: `Oil Audit ${s + 1}`,
        status: 'confirmed',
        confirmedAt: new Date(),
        createdBy: userIds[0],
        items: [
          {
            ingredientId: oilId,
            ingredientName: 'Cooking oil',
            unit: 'liters',
            expectedQty: 20,
            countedQty: 18,
            varianceQty: -2,
            reason: 'Unrecorded usage',
          },
        ],
      });
      expect(sc._id).toBeDefined();
    }

    const spikes = await request(app)
      .get('/api/v1/intelligence/price-spikes')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(spikes.status).toBe(200);
    expect(spikes.body.data.length).toBe(1);
    expect(spikes.body.data[0].percentIncrease).toBeGreaterThan(30);

    const radar = await request(app)
      .get('/api/v1/intelligence/leak-radar')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(radar.status).toBe(200);
    const findings = radar.body.data.findings;
    expect(findings.length).toBeGreaterThanOrEqual(2);

    // Language guard assertion across all findings
    for (const f of findings) {
      const combined = `${f.title} ${f.whatChanged} ${f.whyFlagged} ${f.whatRemainsUnexplained} ${f.nextStep} ${(f.possibleFactors || []).join(' ')}`;
      expect(containsAccusatoryLanguage(combined)).toBe(false);
    }
  });

  it('3. Today\'s 3 Moves returns at most 3 moves and persists status transitions', async () => {
    const movesRes = await request(app)
      .get('/api/v1/intelligence/moves')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(movesRes.status).toBe(200);
    expect(movesRes.body.data.length).toBeGreaterThan(0);
    expect(movesRes.body.data.length).toBeLessThanOrEqual(3);

    const firstId = movesRes.body.data[0].id;
    const patchRes = await request(app)
      .patch(`/api/v1/intelligence/moves/${firstId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ status: 'done' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('done');
  });

  it('4. Sales import and Prep Planner compute weekday estimates with disclaimer', async () => {
    const imp = await request(app)
      .post('/api/v1/sales/import')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        lines: [
          { saleDate: '2026-12-01', dishName: 'Paneer Tikka', quantitySold: 30, revenue: 9000 },
          { saleDate: '2026-12-08', dishName: 'Paneer Tikka', quantitySold: 34, revenue: 10200 },
        ],
      });
    expect(imp.status).toBe(201);

    const prep = await request(app)
      .get('/api/v1/intelligence/prep-planner?targetDate=2026-12-15&festivalMultiplier=1.2')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(prep.status).toBe(200);
    expect(prep.body.data.dishes[0].dishName).toBe('Paneer Tikka');
    expect(prep.body.data.dishes[0].expectedEstimate).toBe(38);
    expect(prep.body.data.disclaimer).toContain('do not guarantee demand');
  });

  it('5. Smart Ops Intelligence returns low-stock predictions, purchase suggestions, waste confidence & surplus review candidates', async () => {
    const res = await request(app)
      .get('/api/v1/intelligence/smart-ops')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);

    expect(res.status).toBe(200);
    expect(res.body.data.scope.scopeLabel).toContain('All Branches');
    expect(res.body.data.inventoryIntelligence.unusualMovements).toBeDefined();
    expect(res.body.data.wasteIntelligence.status).toBe('not_enough_data');
    expect(res.body.data.wasteIntelligence.confidence).toBe('not_enough_data');
    expect(res.body.data.wasteIntelligence.projectedNext7dCost).toBeNull();

    // Verify neutral wording across unusual movements
    for (const u of res.body.data.inventoryIntelligence.unusualMovements) {
      expect(containsAccusatoryLanguage(u.explanation)).toBe(false);
    }

    // Verify no automatic purchases or surplus listings were created
    const purchasesAfter = await PurchaseModel.countDocuments({ organizationId: orgId });
    expect(purchasesAfter).toBe(4);
  });
});
