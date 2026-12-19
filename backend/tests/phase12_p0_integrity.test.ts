import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';

const app = createApp();

describe('Phase 2 P0: Stock Receive Delta & Collection Stage Idempotency', () => {
  let ownerToken = '';
  let ownerOrgId = '';
  let ngoToken = '';
  let ngoOrgId = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace(false);

    const [owner, ngo] = await Promise.all([
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_verified' }),
    ]);

    ownerToken = owner.body.token;
    ownerOrgId = owner.body.organizations[0].id;
    ngoToken = ngo.body.token;
    ngoOrgId = ngo.body.organizations[0].id;
  }, 30000);

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('records only the received delta (9.01 kg) in RECEIVE movement when 3 kg already exists', async () => {
    const ingRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        name: `P0 Crab Test ${Date.now()}`,
        category: 'Seafood',
        baseUnit: 'kg',
        defaultUnitCost: 500,
      });
    expect(ingRes.status).toBe(201);
    const ingredientId = ingRes.body.data.id;

    // Receive initial 3 kg
    const b1 = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        ingredientId,
        receivedQuantity: 3,
        unit: 'kg',
        unitCost: 500,
      });
    expect(b1.status).toBe(201);

    // Receive second batch of 9.01 kg
    const b2 = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        ingredientId,
        receivedQuantity: 9.01,
        unit: 'kg',
        unitCost: 500,
      });
    expect(b2.status).toBe(201);
    expect(b2.body.data.receivedQuantity).toBe(9.01);
    expect(b2.body.data.currentQuantity).toBe(9.01);

    // Verify batch detail ledger shows 9.01 (not 12.01)
    const detail = await request(app)
      .get(`/api/v1/batches/${b2.body.data.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(detail.status).toBe(200);
    const receiveMoves = detail.body.data.movements.filter((m: any) => m.type === 'receive');
    expect(receiveMoves).toHaveLength(1);
    expect(receiveMoves[0].quantity).toBe(9.01);
  });

  it('prevents duplicate auditTrail events on repeated stage updates and rejects backward transitions', async () => {
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        foodName: `P0 Stage Guard ${Date.now()}`,
        foodCategory: 'Cooked Meals',
        quantityAvailable: 10,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 4 * 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Hot-held > 63C',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    expect(pub.status).toBe(201);
    const listingId = pub.body.data.id;

    const reqRes = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({
        listingId,
        requestedQuantity: 10,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
        notes: 'Pickup test',
      });
    expect(reqRes.status).toBe(201);
    const requestId = reqRes.body.data.id;

    const appRes = await request(app)
      .patch(`/api/v1/community/requests/${requestId}/respond`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ decision: 'approve', approvedQuantity: 10 });
    expect(appRes.status).toBe(200);

    // Move to en_route
    const s1 = await request(app)
      .patch(`/api/v1/community/ngo/requests/${requestId}/stage`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ stage: 'en_route' });
    expect(s1.status).toBe(200);
    const trailLenAfterFirst = s1.body.data.auditTrail.length;

    // Repeat en_route -> should be idempotent (no duplicate auditTrail)
    const s2 = await request(app)
      .patch(`/api/v1/community/ngo/requests/${requestId}/stage`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ stage: 'en_route' });
    expect(s2.status).toBe(200);
    expect(s2.body.duplicateIgnored).toBe(true);
    expect(s2.body.data.auditTrail.length).toBe(trailLenAfterFirst);

    // Backward transition to ngo_preparing -> 400
    const sBack = await request(app)
      .patch(`/api/v1/community/ngo/requests/${requestId}/stage`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ stage: 'ngo_preparing' });
    expect(sBack.status).toBe(400);
  });
});
