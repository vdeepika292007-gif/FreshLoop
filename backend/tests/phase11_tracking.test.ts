import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';

const app = createApp();

describe('Phase 11: NGO Live GPS Sharing, Permission States & Participant Isolation', () => {
  let ownerToken = '';
  let ownerOrgId = '';
  let hotelToken = '';
  let hotelOrgId = '';
  let ngoToken = '';
  let ngoOrgId = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace(false);

    const [owner, hotel, ngo] = await Promise.all([
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'hotel_manager' }),
      request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_verified' }),
    ]);

    ownerToken = owner.body.token;
    ownerOrgId = owner.body.organizations[0].id;
    hotelToken = hotel.body.token;
    hotelOrgId = hotel.body.organizations[0].id;
    ngoToken = ngo.body.token;
    ngoOrgId = ngo.body.organizations[0].id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('Records denied/unavailable GPS state, supports live GPS updates, blocks unrelated orgs, and stops on handover', async () => {
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        foodName: `Phase 11 GPS Test Biryani ${Date.now()}`,
        foodCategory: 'Cooked Meals',
        quantityAvailable: 12,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 5 * 3600000).toISOString(),
        pickupLocation: {
          address: '42 100ft Rd',
          city: 'Bengaluru',
          area: 'Indiranagar',
          coordinates: { lat: 12.9784, lng: 77.6408 },
        },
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
      });
    expect(reqRes.status).toBe(201);
    const requestId = reqRes.body.data.id;

    const approve = await request(app)
      .patch(`/api/v1/community/requests/${requestId}/respond`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ decision: 'approve', approvedQuantity: 10 });
    expect(approve.status).toBe(200);

    // 1. NGO records denied browser permission without fabricating coordinates
    const deniedRes = await request(app)
      .post(`/api/v1/community/ngo/requests/${requestId}/location/state`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ permissionState: 'denied' });
    expect(deniedRes.status).toBe(200);
    expect(deniedRes.body.data.tracking.isLocationSharingActive).toBe(false);
    expect(deniedRes.body.data.tracking.locationPermissionState).toBe('denied');

    // 2. NGO grants permission and shares real coordinates
    const shareRes = await request(app)
      .post(`/api/v1/community/ngo/requests/${requestId}/location`)
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({ lat: 12.9716, lng: 77.5946, accuracyMeters: 12, permissionState: 'granted' });
    expect(shareRes.status).toBe(200);
    expect(shareRes.body.data.tracking.isLocationSharingActive).toBe(true);

    // 3. Participating restaurant sees NGO live position and straight-line distance
    const restView = await request(app)
      .get(`/api/v1/community/collections/${requestId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(restView.status).toBe(200);
    expect(restView.body.data.tracking.isLocationSharingActive).toBe(true);
    expect(restView.body.data.tracking.latestLocation.lat).toBe(12.9716);
    expect(restView.body.data.tracking.distanceToRestaurantKm).toBeGreaterThan(0);

    // 4. Unrelated organisation (Hotel) cannot view collection tracking or GPS
    const hotelView = await request(app)
      .get(`/api/v1/community/collections/${requestId}`)
      .set('Authorization', `Bearer ${hotelToken}`)
      .set('X-Organization-Id', hotelOrgId);
    expect(hotelView.status).toBe(404);

    // 5. Handover + receipt confirmation stops location sharing automatically
    const restConfirm = await request(app)
      .post(`/api/v1/community/requests/${requestId}/confirm-handover`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({ collectedQuantity: 10 });
    expect(restConfirm.status).toBe(200);
    expect(restConfirm.body.data.tracking.isLocationSharingActive).toBe(false);
  });
});
