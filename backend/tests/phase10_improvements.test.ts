import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';

const app = createApp();

describe('Phase 10: Smart Batch Search, Duplicate NGO Guard, RouteInfo & Monthly Business Report', () => {
  let ownerToken = '';
  let ownerOrgId = '';
  let staffToken = '';
  let staffOrgId = '';
  let hotelToken = '';
  let hotelOrgId = '';
  let ngoToken = '';
  let ngoOrgId = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace(false);

    const [owner, staff, hotel, ngo] = await Promise.all([
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_staff' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'hotel_manager' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_verified' }),
    ]);

    ownerToken = owner.body.token;
    ownerOrgId = owner.body.organizations[0].id;
    staffToken = staff.body.token;
    staffOrgId = staff.body.organizations[0].id;
    hotelToken = hotel.body.token;
    hotelOrgId = hotel.body.organizations[0].id;
    ngoToken = ngo.body.token;
    ngoOrgId = ngo.body.organizations[0].id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('1. Smart Inventory Search matches ingredient name, partial name, and batch number within org scope', async () => {
    // Create a unique ingredient & batch in Green Valley Bistro
    const ingRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        name: `Sona Masoori Rice P10-${Date.now()}`,
        category: 'Dry Goods & Grains',
        baseUnit: 'kg',
        minStockLevel: 10,
      });
    expect(ingRes.status).toBe(201);
    const ingId = ingRes.body.data.id;

    const batchNum = `RICE-${Math.floor(100 + Math.random() * 900)}-P10`;
    const batchRes = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        ingredientId: ingId,
        batchNumber: batchNum,
        receivedQuantity: 25,
        unit: 'kg',
        location: 'Dry Store',
      });
    expect(batchRes.status).toBe(201);

    // Search by ingredient name "Rice"
    const byName = await request(app)
      .get('/api/v1/batches?status=active&search=Rice')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(byName.status).toBe(200);
    expect(byName.body.data.some((b: any) => b.batchNumber === batchNum)).toBe(true);

    // Search by partial ingredient name "Sona Mas"
    const byPartialName = await request(app)
      .get('/api/v1/batches?status=active&search=Sona%20Mas')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(byPartialName.status).toBe(200);
    expect(byPartialName.body.data.some((b: any) => b.batchNumber === batchNum)).toBe(true);

    // Search by exact batch number
    const byBatch = await request(app)
      .get(`/api/v1/batches?status=active&search=${batchNum}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(byBatch.status).toBe(200);
    expect(byBatch.body.data.length).toBe(1);
    expect(byBatch.body.data[0].batchNumber).toBe(batchNum);

    // Org isolation: Hotel cannot see Restaurant batch
    const hotelSearch = await request(app)
      .get(`/api/v1/batches?status=active&search=${batchNum}`)
      .set('Authorization', `Bearer ${hotelToken}`)
      .set('X-Organization-Id', hotelOrgId);
    expect(hotelSearch.status).toBe(200);
    expect(hotelSearch.body.data.length).toBe(0);

    // Clean up test ingredient, batch & movement so demo counts remain exact
    const batchId = batchRes.body.data.id;
    await Promise.all([
      StockMovementModel.deleteMany({ batchId }).exec(),
      InventoryBatchModel.deleteOne({ _id: batchId }).exec(),
      IngredientModel.deleteOne({ _id: ingId }).exec(),
    ]);
  });

  it('2. NGO Available listings include activeRequest and block duplicate/concurrent requests', async () => {
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        foodName: `Phase 10 Paneer Meal Boxes ${Date.now()}`,
        foodCategory: 'Cooked Meals',
        description: 'Freshly packed surplus meal boxes',
        quantityAvailable: 20,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 6 * 3600000).toISOString(),
        pickupLocation: { address: '100 Feet Rd', city: 'Bengaluru', area: 'Indiranagar', coordinates: { lat: 12.9784, lng: 77.6408 } },
        storageInfo: 'Hot-held above 60C',
        handlingInfo: 'Consume within 3 hours',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    expect(pub.status).toBe(201);
    const listingId = pub.body.data.id;

    // Submit first request
    const req1 = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({
        listingId,
        requestedQuantity: 10,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(req1.status).toBe(201);
    const requestId = req1.body.data.id;

    // NGO Food Nearby should expose activeRequest for this listing
    const avail = await request(app)
      .get('/api/v1/community/ngo/available')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId);
    expect(avail.status).toBe(200);
    const matched = avail.body.data.find((l: any) => String(l.id) === String(listingId));
    expect(matched).toBeTruthy();
    expect(matched.activeRequest).toBeTruthy();
    expect(String(matched.activeRequest.id)).toBe(String(requestId));
    expect(matched.activeRequest.status).toBe('requested');

    // Duplicate request must be rejected with 409 Conflict
    const dup = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({
        listingId,
        requestedQuantity: 5,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(dup.status).toBe(409);

    // Approve and share location, then verify routeInfo fallback (no fabricated ETA)
    const approve = await request(app)
      .patch(`/api/v1/community/requests/${requestId}/respond`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ decision: 'approve', approvedQuantity: 10 });
    expect(approve.status).toBe(200);

    const loc = await request(app)
      .post(`/api/v1/community/ngo/requests/${requestId}/location`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ lat: 12.9716, lng: 77.5946, accuracyMeters: 15, permissionState: 'granted' });
    expect(loc.status).toBe(200);

    const tracking = await request(app)
      .get(`/api/v1/community/collections/${requestId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(tracking.status).toBe(200);
    expect(tracking.body.data.routeInfo).toBeTruthy();
    if (env.ROUTING_PROVIDER === 'mapbox' && env.MAPBOX_ACCESS_TOKEN) {
      expect(tracking.body.data.routeInfo.provider).toBe('mapbox');
      expect(typeof tracking.body.data.routeInfo.available).toBe('boolean');
    } else {
      expect(tracking.body.data.routeInfo.available).toBe(false);
      expect(tracking.body.data.routeInfo.estimatedMinutes).toBeNull();
      expect(tracking.body.data.routeInfo.trafficAware).toBe(false);
    }
  });

  it('3. Monthly Business Performance enforces permissions, records expenses without double counting, and builds valid PDF', async () => {
    const month = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 7);

    // Staff cannot view financial monthly report or download PDF
    const staffDenied = await request(app)
      .get(`/api/v1/reports/monthly?month=${month}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Organization-Id', staffOrgId);
    expect(staffDenied.status).toBe(403);

    const staffPdfDenied = await request(app)
      .get(`/api/v1/reports/monthly/pdf?month=${month}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Organization-Id', staffOrgId);
    expect(staffPdfDenied.status).toBe(403);

    // Owner records an operating expense
    const expRes = await request(app)
      .post('/api/v1/reports/monthly/expenses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        month,
        category: 'rent',
        description: 'Phase 10 Test Kitchen Rent',
        amount: 35000,
      });
    expect(expRes.status).toBe(201);
    const expenseId = expRes.body.data.id;

    // Fetch monthly report
    const rep = await request(app)
      .get(`/api/v1/reports/monthly?month=${month}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(rep.status).toBe(200);
    const d = rep.body.data;
    expect(d.currency).toBe('INR');
    expect(d.timezone).toBe('Asia/Kolkata');
    expect(d.current.operatingExpenses.totalOperatingExpenses).toBeGreaterThanOrEqual(35000);
    // Total recorded expenses = purchasing + operating expenses (waste cost is NOT added on top)
    expect(d.current.expensesSummary.totalRecordedExpenses).toBeCloseTo(
      d.current.purchasing.totalPurchasingSpend + d.current.operatingExpenses.totalOperatingExpenses,
      2
    );

    // Download PDF Report
    const pdfRes = await request(app)
      .get(`/api/v1/reports/monthly/pdf?month=${month}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .buffer(true);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    const pdfText = pdfRes.body.toString('utf8');
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain('%%EOF');
    expect(pdfText).toContain('Monthly Business Performance');

    // Clean up test expense
    const del = await request(app)
      .delete(`/api/v1/reports/monthly/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(del.status).toBe(200);
  });
});
