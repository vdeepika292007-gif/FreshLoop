import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import {
  ensureGreenValleyDemoWorkspace,
  DEMO_ORG_SLUG,
  DEMO_HOTEL_SLUG,
  DEMO_CAFE_SLUG,
  DEMO_NGO_SLUG,
} from '../src/utils/seedDemoData.js';

const app = createApp();

describe('Phase 6: Linked Multi-Org Demo Experience & Isolation', () => {
  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace(true);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('1. All 6 demo personas log in cleanly with expected organisation types and roles', async () => {
    const restOwner = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' });
    expect(restOwner.status).toBe(200);
    expect(restOwner.body.organizations[0].slug).toBe(DEMO_ORG_SLUG);
    expect(restOwner.body.organizations[0].role).toBe('owner');

    const restStaff = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_staff' });
    expect(restStaff.status).toBe(200);
    expect(restStaff.body.organizations[0].role).toBe('staff');

    const hotelMgr = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'hotel_manager' });
    expect(hotelMgr.status).toBe(200);
    expect(hotelMgr.body.organizations[0].slug).toBe(DEMO_HOTEL_SLUG);
    expect(hotelMgr.body.organizations[0].organizationType).toBe('hotel');
    expect(hotelMgr.body.organizations[0].role).toBe('manager');

    const cafeOwner = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'cafe_owner' });
    expect(cafeOwner.status).toBe(200);
    expect(cafeOwner.body.organizations[0].slug).toBe(DEMO_CAFE_SLUG);

    const ngoVerified = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_verified' });
    expect(ngoVerified.status).toBe(200);
    expect(ngoVerified.body.organizations[0].slug).toBe(DEMO_NGO_SLUG);
    expect(ngoVerified.body.organizations[0].verificationStatus).toBe('verified');

    const ngoPending = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_pending' });
    expect(ngoPending.status).toBe(200);
    expect(ngoPending.body.organizations[0].verificationStatus).toBe('pending_verification');
  });

  it('2. Linked Community Connect scenarios span Restaurant, Hotel, Cafe & Verified NGO with consistent statuses', async () => {
    const restLogin = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' });
    const restToken = restLogin.body.token;
    const restOrgId = restLogin.body.organizations[0].id;

    const restOverview = await request(app)
      .get('/api/v1/community/restaurant/overview')
      .set('Authorization', `Bearer ${restToken}`)
      .set('X-Organization-Id', restOrgId);
    expect(restOverview.status).toBe(200);
    const cards = restOverview.body.data.liveTrackerCards;
    expect(cards.some((c: any) => c.foodName === 'Vegetable Pulao & Dal Tadka [Sample]' && c.requestsCount === 0)).toBe(true);
    expect(cards.some((c: any) => c.foodName === 'Paneer Meal Boxes [Sample]' && c.trackerStageIndex === 5)).toBe(true);
    expect(cards.some((c: any) => c.foodName === 'Tandoori Roti & Sabzi Packs [Sample]' && c.trackerStageIndex === 7)).toBe(true);

    // Hotel sees incoming request awaiting approval
    const hotelLogin = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'hotel_manager' });
    const hotelToken = hotelLogin.body.token;
    const hotelOrgId = hotelLogin.body.organizations[0].id;
    const hotelOverview = await request(app)
      .get('/api/v1/community/restaurant/overview')
      .set('Authorization', `Bearer ${hotelToken}`)
      .set('X-Organization-Id', hotelOrgId);
    expect(hotelOverview.status).toBe(200);
    expect(hotelOverview.body.data.awaitingApprovalCount).toBe(1);

    // Verified NGO sees its scheduled pickup & completed distribution
    const ngoLogin = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_verified' });
    const ngoToken = ngoLogin.body.token;
    const ngoOrgId = ngoLogin.body.organizations[0].id;
    const ngoOverview = await request(app)
      .get('/api/v1/community/ngo/overview')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId);
    expect(ngoOverview.status).toBe(200);
    expect(ngoOverview.body.data.pendingRequestsCount).toBeGreaterThanOrEqual(1);
    expect(ngoOverview.body.data.completedCollectionsCount).toBeGreaterThanOrEqual(1);

    const ngoDists = await request(app)
      .get('/api/v1/community/ngo/distributions')
      .set('Authorization', `Bearer ${ngoToken}`)
      .set('X-Organization-Id', ngoOrgId);
    expect(ngoDists.status).toBe(200);
    expect(ngoDists.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('3. Pending NGO cannot submit requests; NGO cannot access restaurant inventory; repeated seeding creates no duplicates', async () => {
    const ngoPendingLogin = await request(app).post('/api/v1/auth/demo-login').send({ persona: 'ngo_pending' });
    const pendingToken = ngoPendingLogin.body.token;
    const pendingOrgId = ngoPendingLogin.body.organizations[0].id;

    // Pending NGO blocked from restaurant inventory (403)
    const invBlocked = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${pendingToken}`)
      .set('X-Organization-Id', pendingOrgId);
    expect(invBlocked.status).toBe(403);

    // Pending NGO blocked from requesting food (403)
    const availRes = await request(app)
      .get('/api/v1/community/ngo/available')
      .set('Authorization', `Bearer ${pendingToken}`)
      .set('X-Organization-Id', pendingOrgId);
    expect(availRes.status).toBe(200);
    const firstListingId = availRes.body.data[0].id;

    const reqBlocked = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${pendingToken}`)
      .set('X-Organization-Id', pendingOrgId)
      .send({
        listingId: firstListingId,
        requestedQuantity: 5,
        preferredPickupTime: new Date(Date.now() + 3600000).toISOString(),
      });
    expect(reqBlocked.status).toBe(403);

    // Repeated seeding does not duplicate demo orgs
    const beforeOrgs = await OrganizationModel.countDocuments({ slug: { $in: [DEMO_ORG_SLUG, DEMO_HOTEL_SLUG, DEMO_CAFE_SLUG, DEMO_NGO_SLUG] } });
    await ensureGreenValleyDemoWorkspace(false);
    const afterOrgs = await OrganizationModel.countDocuments({ slug: { $in: [DEMO_ORG_SLUG, DEMO_HOTEL_SLUG, DEMO_CAFE_SLUG, DEMO_NGO_SLUG] } });
    expect(afterOrgs).toBe(beforeOrgs);
    expect(afterOrgs).toBe(4);
  });
});
