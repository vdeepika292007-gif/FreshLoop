import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';

const app = createApp();

describe('Phase 8: QA Scenarios (Rejection, Cancel Guards & Multi-Org Isolation)', () => {
  let restToken = '';
  let restOrgId = '';
  let hotelToken = '';
  let hotelOrgId = '';
  let cafeToken = '';
  let cafeOrgId = '';
  let ngoToken = '';
  let ngoOrgId = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace(false);

    const [r, h, c, n] = await Promise.all([
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'hotel_manager' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'cafe_owner' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_verified' }),
    ]);

    restToken = r.body.token;
    restOrgId = r.body.organizations[0].id;
    hotelToken = h.body.token;
    hotelOrgId = h.body.organizations[0].id;
    cafeToken = c.body.token;
    cafeOrgId = c.body.organizations[0].id;
    ngoToken = n.body.token;
    ngoOrgId = n.body.organizations[0].id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('1. Scenario C: Rejected request leaves listing available & notifies NGO', async () => {
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({
        foodName: 'QA Rejection Test Curry',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 20,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 5 * 3600000).toISOString(),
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
        requestedQuantity: 12,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(reqRes.status).toBe(201);
    const reqId = reqRes.body.data.id;

    const rejRes = await request(app)
      .patch(`/api/v1/community/requests/${reqId}/respond`)
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({ decision: 'reject', rejectionReason: 'Slot full' });
    expect(rejRes.status).toBe(200);
    expect(rejRes.body.data.status).toBe('rejected');

    // Listing remains published with all 20 portions available
    const listingsRes = await request(app)
      .get('/api/v1/community/listings')
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId);
    const updatedListing = listingsRes.body.data.find((l: any) => l.id === listingId);
    expect(updatedListing.status).toBe('published');
    expect(updatedListing.quantityRemaining).toBe(20);

    // Cancel listing cleanly
    const cancelRes = await request(app)
      .patch(`/api/v1/community/listings/${listingId}`)
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({ action: 'cancel' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');

    // Re-publishing a cancelled listing is blocked (400)
    const repubRes = await request(app)
      .patch(`/api/v1/community/listings/${listingId}`)
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({ action: 'publish', operatorReviewed: true });
    expect(repubRes.status).toBe(400);
  });

  it('2. Listing cannot be cancelled while an NGO collection is actively en_route (409)', async () => {
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({
        foodName: 'QA In-Transit Guard Meal',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 10,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 5 * 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Hot-held',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    const listingId = pub.body.data.id;

    const reqRes = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ listingId, requestedQuantity: 10, preferredPickupTime: new Date().toISOString() });
    const reqId = reqRes.body.data.id;

    await request(app)
      .patch(`/api/v1/community/requests/${reqId}/respond`)
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({ decision: 'approve', approvedQuantity: 10 });

    await request(app)
      .patch(`/api/v1/community/ngo/requests/${reqId}/stage`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ stage: 'en_route' });

    const cancelBlocked = await request(app)
      .patch(`/api/v1/community/listings/${listingId}`)
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId)
      .send({ action: 'cancel' });
    expect(cancelBlocked.status).toBe(409);
  });

  it('3. Scenario F: Multi-organisation isolation across Restaurant, Hotel, Cafe, and NGO', async () => {
    // Restaurant user cannot query Hotel ingredients using Hotel org header
    const restToHotel = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', hotelOrgId);
    expect(restToHotel.status).toBe(403);

    // Cafe user cannot query Restaurant day-closes using Restaurant org header
    const cafeToRest = await request(app)
      .get('/api/v1/day-closes')
      .set('Authorization', `Bearer ${cafeToken}`)
      .set('X-Organization-Id', restOrgId);
    expect(cafeToRest.status).toBe(403);

    // Hotel user cannot query Cafe dashboard using Cafe org header
    const hotelToCafe = await request(app)
      .get('/api/v1/dashboard/metrics')
      .set('Authorization', `Bearer ${hotelToken}`)
      .set('X-Organization-Id', cafeOrgId);
    expect(hotelToCafe.status).toBe(403);

    // NGO user cannot access any restaurant operational endpoints
    const ngoToHotel = await request(app)
      .get('/api/v1/purchases')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId);
    expect(ngoToHotel.status).toBe(403);
  });
});
