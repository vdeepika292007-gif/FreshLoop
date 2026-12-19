import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';

const app = createApp();

describe('Phase 12 Post-Manual-QA Workflow Regression Tests', () => {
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

  it('generates Monthly Business Performance PDF and CSV exports with X-Organization-Id', async () => {
    const month = new Date().toISOString().slice(0, 7);
    const pdfRes = await request(app)
      .get(`/api/v1/reports/monthly/pdf?month=${month}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    for (const ep of ['inventory.csv', 'waste.csv', 'movements.csv', 'purchases.csv', 'valuation.csv']) {
      const csvRes = await request(app)
        .get(`/api/v1/reports/export/${ep}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', ownerOrgId);
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers['content-type']).toContain('text/csv');
    }
  });

  it('supports Supplier create with address, edit, and safe delete', async () => {
    const name = `QA Supplier ${Date.now()}`;
    const createRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        name,
        category: 'Produce',
        contactName: 'Rohan',
        phone: '+91 9876543210',
        email: 'rohan@supplier.example',
        address: '42 Market Road, Bengaluru',
        leadTimeDays: 2,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.address).toBe('42 Market Road, Bengaluru');
    const supId = createRes.body.data.id;

    const editRes = await request(app)
      .patch(`/api/v1/suppliers/${supId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ address: '99 New Market Road', leadTimeDays: 3 });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.address).toBe('99 New Market Road');

    const delRes = await request(app)
      .delete(`/api/v1/suppliers/${supId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(delRes.status).toBe(200);
  });

  it('persists Prep Planner menu items and saved prep plans', async () => {
    const dishName = `QA Biryani ${Date.now()}`;
    const menuRes = await request(app)
      .post('/api/v1/intelligence/menu-items')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ name: dishName, category: 'Main', unit: 'portions', defaultExpectedQty: 25 });
    expect(menuRes.status).toBe(201);

    const saveRes = await request(app)
      .post('/api/v1/intelligence/prep-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        targetDate: '2026-12-25',
        festivalMultiplier: 1.2,
        status: 'approved',
        dishes: [
          {
            dishName,
            unit: 'portions',
            lowEstimate: 20,
            expectedEstimate: 25,
            highEstimate: 30,
            adjustedQty: 28,
            source: 'operator_edited',
            confidence: 'medium',
          },
        ],
      });
    expect(saveRes.status).toBe(201);

    const listRes = await request(app)
      .get('/api/v1/intelligence/prep-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((p: any) => p.id === saveRes.body.data.id)).toBe(true);
  });

  it('saves NGO profile without 500 error and persists changes', async () => {
    const saveRes = await request(app)
      .patch('/api/v1/community/ngo/profile')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({
        location: {
          address: '15 Hope Street',
          city: 'Bengaluru',
          operatingRadiusKm: 18,
        },
        ngoProfile: {
          contactPerson: 'Priya Nair',
          phone: '+91 9800011223',
          collectionCapacityKg: 65,
        },
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.ngoProfile.contactPerson).toBe('Priya Nair');
    expect(saveRes.body.data.location.operatingRadiusKm).toBe(18);
  });

  it('lists, prevents duplicates, and cancels pending team invitations', async () => {
    const email = `qa.invite.${Date.now()}@freshloop.example`;
    const inv1 = await request(app)
      .post(`/api/v1/organizations/${ownerOrgId}/invites`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ email, role: 'viewer' });
    expect(inv1.status).toBe(201);
    const inviteId = inv1.body.data.id;

    // Duplicate pending invite should return 409
    const invDup = await request(app)
      .post(`/api/v1/organizations/${ownerOrgId}/invites`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ email, role: 'viewer' });
    expect(invDup.status).toBe(409);

    const listRes = await request(app)
      .get(`/api/v1/organizations/${ownerOrgId}/invites`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((i: any) => i.id === inviteId)).toBe(true);

    const delRes = await request(app)
      .delete(`/api/v1/organizations/${ownerOrgId}/invites/${inviteId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(delRes.status).toBe(200);
  });
});
