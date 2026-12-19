import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import axios from 'axios';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';
import { MapboxRoutingProvider } from '../src/modules/community/routingProvider.js';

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

    // 1. Before real GPS is shared, demo collection returns read-only demoTracking without mutating DB tracking
    const demoPreView = await request(app)
      .get(`/api/v1/community/collections/${requestId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);
    expect(demoPreView.status).toBe(200);
    expect(demoPreView.body.data.tracking.isLocationSharingActive).toBe(false);
    expect(demoPreView.body.data.demoTracking).toBeTruthy();
    expect(demoPreView.body.data.demoTracking.enabled).toBe(true);
    expect(demoPreView.body.data.demoTracking.mode).toBe('simulated');
    expect(demoPreView.body.data.demoTracking.label).toBe('DEMO GPS — SIMULATED LOCATION');
    expect(demoPreView.body.data.demoTracking.waypoints.length).toBeGreaterThanOrEqual(5);

    // 2. Non-demo organisation never receives simulated demoTracking
    const realRestSignup = await request(app).post('/api/v1/auth/signup').send({
      name: 'Real Owner',
      email: `real.rest.${Date.now()}@example.com`,
      password: 'FreshLoopTestOnly#2026',
      organizationName: `Real Kitchen ${Date.now()}`,
      organizationType: 'restaurant',
    });
    expect(realRestSignup.status).toBe(201);
    const realToken = realRestSignup.body.token;
    const realOrgId = realRestSignup.body.organization?.id || realRestSignup.body.organizations?.[0]?.id;

    const realPub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${realToken}`)
      .set('X-Organization-Id', realOrgId)
      .send({
        foodName: 'Real Kitchen Surplus',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 10,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 5 * 3600000).toISOString(),
        pickupLocation: { address: '1 MG Rd', city: 'Bengaluru', area: 'MG Road' },
        storageInfo: 'Hot-held > 63C',
        contactPerson: 'Manager',
        operatorReviewed: true,
        publishNow: true,
      });
    expect(realPub.status).toBe(201);

    const realReq = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId)
      .send({
        listingId: realPub.body.data.id,
        requestedQuantity: 5,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(realReq.status).toBe(201);

    await request(app)
      .patch(`/api/v1/community/requests/${realReq.body.data.id}/respond`)
      .set('Authorization', `Bearer ${realToken}`)
      .set('X-Organization-Id', realOrgId)
      .send({ decision: 'approve', approvedQuantity: 5 });

    const realView = await request(app)
      .get(`/api/v1/community/collections/${realReq.body.data.id}`)
      .set('Authorization', `Bearer ${realToken}`)
      .set('X-Organization-Id', realOrgId);
    expect(realView.status).toBe(200);
    expect(realView.body.data.demoTracking).toBeNull();

    // 3. NGO records denied browser permission without fabricating coordinates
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

  it('MapboxRoutingProvider parses Directions API route/ETA and falls back gracefully on error', async () => {
    const spy = vi.spyOn(axios, 'get').mockResolvedValueOnce({
      data: {
        routes: [
          {
            distance: 2450,
            duration: 420,
            geometry: {
              coordinates: [
                [77.6387, 12.9612],
                [77.6398, 12.9698],
                [77.6408, 12.9784],
              ],
            },
          },
        ],
      },
    } as any);

    const provider = new MapboxRoutingProvider('pk.test_token_123');
    const ok = await provider.estimateRoute({ lat: 12.9612, lng: 77.6387 }, { lat: 12.9784, lng: 77.6408 });
    expect(ok.provider).toBe('mapbox');
    expect(ok.available).toBe(true);
    expect(ok.distanceKm).toBe(2.45);
    expect(ok.estimatedMinutes).toBe(7);
    expect(ok.trafficAware).toBe(false);
    expect(ok.polyline?.length).toBe(3);

    spy.mockRejectedValueOnce(new Error('Network error'));
    const fallback = await provider.estimateRoute({ lat: 12.9612, lng: 77.6387 }, { lat: 12.9784, lng: 77.6408 });
    expect(fallback.available).toBe(false);
    expect(fallback.estimatedMinutes).toBeNull();
    expect(fallback.distanceKm).toBeGreaterThan(0);

    spy.mockRestore();
  });
});
