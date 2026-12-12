import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { CommunityListingModel } from '../src/modules/community/CommunityListing.model.js';
import { CommunityRequestModel } from '../src/modules/community/CommunityRequest.model.js';
import { CommunityDistributionModel } from '../src/modules/community/CommunityDistribution.model.js';
import { CommunityNotificationModel } from '../src/modules/community/CommunityNotification.model.js';
import { AuditEventModel } from '../src/modules/audit/AuditEvent.model.js';
import { ensureDemoNgoWorkspace, ensureGreenValleyDemoWorkspace, DEMO_ORG_SLUG } from '../src/utils/seedDemoData.js';

const app = createApp();

describe('Community Connect: Two-Sided Restaurant <-> NGO Ecosystem', () => {
  const orgIds: mongoose.Types.ObjectId[] = [];
  const userIds: mongoose.Types.ObjectId[] = [];

  let rest1Token = '';
  let rest1Id = '';
  let rest2Token = '';
  let rest2Id = '';
  let ngo1Token = '';
  let ngo1Id = '';
  let ngo2Token = '';
  let ngo2Id = '';
  let listingId = '';
  let request1Id = '';

  beforeAll(async () => {
    await connectDatabase();
    const ts = Date.now();

    const r1 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Rest1 Owner',
      email: `cc-r1-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Green Bistro ${ts}`,
    });
    rest1Token = r1.body.token;
    rest1Id = r1.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(r1.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(rest1Id));

    const r2 = await request(app).post('/api/v1/auth/signup').send({
      name: 'Rest2 Owner',
      email: `cc-r2-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Other Hotel ${ts}`,
    });
    rest2Token = r2.body.token;
    rest2Id = r2.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(r2.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(rest2Id));

    const n1 = await request(app).post('/api/v1/auth/ngo-signup').send({
      name: 'NGO1 Lead',
      email: `cc-n1-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Hope Kitchen ${ts}`,
      phone: '+91-9800000001',
      address: '100ft Rd, Indiranagar',
      city: 'Bengaluru',
      serviceAreas: ['Indiranagar'],
      acceptedFoodCategories: ['Cooked Meals'],
    });
    ngo1Token = n1.body.token;
    ngo1Id = n1.body.organization.id;
    expect(n1.body.organization.verificationStatus).toBe('pending_verification');
    userIds.push(new mongoose.Types.ObjectId(n1.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(ngo1Id));

    const n2 = await request(app).post('/api/v1/auth/ngo-signup').send({
      name: 'NGO2 Lead',
      email: `cc-n2-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Helping Hands ${ts}`,
      phone: '+91-9800000002',
      address: 'Koramangala',
      city: 'Bengaluru',
      serviceAreas: ['Koramangala'],
      acceptedFoodCategories: ['Cooked Meals'],
    });
    ngo2Token = n2.body.token;
    ngo2Id = n2.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(n2.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(ngo2Id));
  });

  afterAll(async () => {
    await Promise.all([
      CommunityDistributionModel.deleteMany({ ngoOrgId: { $in: orgIds } }),
      CommunityRequestModel.deleteMany({ $or: [{ restaurantOrgId: { $in: orgIds } }, { ngoOrgId: { $in: orgIds } }] }),
      CommunityListingModel.deleteMany({ organizationId: { $in: orgIds } }),
      CommunityNotificationModel.deleteMany({ organizationId: { $in: orgIds } }),
      AuditEventModel.deleteMany({ organizationId: { $in: orgIds } }),
      MembershipModel.deleteMany({ organizationId: { $in: orgIds } }),
      OrganizationModel.deleteMany({ _id: { $in: orgIds } }),
      UserModel.deleteMany({ _id: { $in: userIds } }),
    ]);
    await disconnectDatabase();
  });

  it('1. Enforces verification restrictions and blocks NGOs from restaurant inventory/suppliers', async () => {
    // NGO cannot access restaurant inventory or suppliers
    const invRes = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id);
    expect(invRes.status).toBe(403);

    const supRes = await request(app)
      .get('/api/v1/suppliers')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id);
    expect(supRes.status).toBe(403);

    // Admin verifies NGO1 and NGO2
    const v1 = await request(app)
      .patch(`/api/v1/community/admin/ngos/${ngo1Id}/verify`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ verificationStatus: 'verified', verificationNotes: 'Verified for test' });
    expect(v1.status).toBe(200);
    expect(v1.body.data.verificationStatus).toBe('verified');
  });

  it('2. Restaurant publishes reviewed listing, matching verified NGO receives notification and discovers it', async () => {
    // Cannot publish without operatorReviewed: true
    const unreviewed = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({
        foodName: 'Veg Pulao',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 30,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 6 * 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Hot-held > 63C',
        contactPerson: 'Chef Aarav',
        operatorReviewed: false,
        publishNow: true,
      });
    expect(unreviewed.status).toBe(400);

    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({
        foodName: 'Veg Pulao',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 30,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 6 * 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Hot-held > 63C',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    expect(pub.status).toBe(201);
    listingId = pub.body.data.id;

    // Live Food Collection Tracker shows published listing immediately even with 0 requests
    const ovBefore = await request(app)
      .get('/api/v1/community/restaurant/overview')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id);
    expect(ovBefore.status).toBe(200);
    const trackerCard = ovBefore.body.data.liveTrackerCards.find((c: any) => c.id === listingId);
    expect(trackerCard).toBeDefined();
    expect(trackerCard.trackerStatusLabel).toBe('Waiting for NGO response');
    expect(trackerCard.trackerStageIndex).toBe(2);

    // Another restaurant cannot modify rest1's listing
    const otherMod = await request(app)
      .patch(`/api/v1/community/listings/${listingId}`)
      .set('Authorization', `Bearer ${rest2Token}`)
      .set('X-Organization-Id', rest2Id)
      .send({ action: 'cancel' });
    expect(otherMod.status).toBe(404);

    // NGO1 discovers listing and sees notification
    const avail = await request(app)
      .get('/api/v1/community/ngo/available')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id);
    expect(avail.status).toBe(200);
    expect(avail.body.data.some((l: any) => l.id === listingId)).toBe(true);

    const notif = await request(app)
      .get('/api/v1/community/notifications')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id);
    expect(notif.status).toBe(200);
    expect(notif.body.unreadCount).toBeGreaterThanOrEqual(1);
    const firstNotifId = notif.body.data[0].id;
    const markRead = await request(app)
      .patch(`/api/v1/community/notifications/${firstNotifId}/read`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id);
    expect(markRead.status).toBe(200);
    expect(markRead.body.data.isRead).toBe(true);
  });

  it('3. Unverified NGO2 cannot request; Verified NGO1 requests 20 of 30; Restaurant approves; Over-allocation prevented', async () => {
    // Unverified NGO2 blocked
    const blockedReq = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo2Token}`)
      .set('X-Organization-Id', ngo2Id)
      .send({
        listingId,
        requestedQuantity: 10,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(blockedReq.status).toBe(403);

    // NGO1 requests 20 portions
    const reqRes = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({
        listingId,
        requestedQuantity: 20,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(reqRes.status).toBe(201);
    request1Id = reqRes.body.data.id;

    // NGO1 cannot approve its own request
    const selfApprove = await request(app)
      .patch(`/api/v1/community/requests/${request1Id}/respond`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ decision: 'approve' });
    expect(selfApprove.status).toBe(403);

    // NGO2 cannot cancel NGO1's request
    const crossCancel = await request(app)
      .patch(`/api/v1/community/ngo/requests/${request1Id}/cancel`)
      .set('Authorization', `Bearer ${ngo2Token}`)
      .set('X-Organization-Id', ngo2Id);
    expect(crossCancel.status).toBe(404);

    // Restaurant approves NGO1's 20 portions -> 10 remaining
    const approveRes = await request(app)
      .patch(`/api/v1/community/requests/${request1Id}/respond`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ decision: 'approve', approvedQuantity: 20 });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');

    // Verify NGO2 and try to request 15 (> 10 remaining) -> prevented!
    await request(app)
      .patch(`/api/v1/community/admin/ngos/${ngo2Id}/verify`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ verificationStatus: 'verified' });

    const overAlloc = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo2Token}`)
      .set('X-Organization-Id', ngo2Id)
      .send({
        listingId,
        requestedQuantity: 15,
        preferredPickupTime: new Date(Date.now() + 2 * 3600000).toISOString(),
      });
    expect(overAlloc.status).toBe(400);
  });

  it('4. Live location sharing, stage updates, dual handover confirmation, auto-stop & distribution work', async () => {
    const sched = await request(app)
      .patch(`/api/v1/community/requests/${request1Id}/schedule`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ scheduledPickupTime: new Date(Date.now() + 3 * 3600000).toISOString(), pickupInstructions: 'Rear gate' });
    expect(sched.status).toBe(200);
    expect(sched.body.data.status).toBe('pickup_scheduled');

    // NGO updates stage to en_route & shares live location
    const stageRes = await request(app)
      .patch(`/api/v1/community/ngo/requests/${request1Id}/stage`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ stage: 'en_route' });
    expect(stageRes.status).toBe(200);
    expect(stageRes.body.data.status).toBe('en_route');

    const locRes = await request(app)
      .post(`/api/v1/community/ngo/requests/${request1Id}/location`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ lat: 12.9784, lng: 77.6408, accuracyMeters: 15, permissionState: 'granted' });
    expect(locRes.status).toBe(200);
    expect(locRes.body.data.tracking.isLocationSharingActive).toBe(true);

    // Restaurant views live location on shared collection endpoint
    const restTrack = await request(app)
      .get(`/api/v1/community/collections/${request1Id}`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id);
    expect(restTrack.status).toBe(200);
    expect(restTrack.body.data.tracking.latestLocation.lat).toBe(12.9784);

    // Unrelated org cannot access collection tracking or update location
    const crossTrack = await request(app)
      .get(`/api/v1/community/collections/${request1Id}`)
      .set('Authorization', `Bearer ${rest2Token}`)
      .set('X-Organization-Id', rest2Id);
    expect(crossTrack.status).toBe(404);

    const crossLoc = await request(app)
      .post(`/api/v1/community/ngo/requests/${request1Id}/location`)
      .set('Authorization', `Bearer ${ngo2Token}`)
      .set('X-Organization-Id', ngo2Id)
      .send({ lat: 12.9, lng: 77.6 });
    expect(crossLoc.status).toBe(404);

    // NGO marks arrived
    const arrivedRes = await request(app)
      .patch(`/api/v1/community/ngo/requests/${request1Id}/stage`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ stage: 'arrived' });
    expect(arrivedRes.status).toBe(200);

    // Partial collection: 18 of 20 collected -> auto-stops location sharing
    const restConf = await request(app)
      .post(`/api/v1/community/requests/${request1Id}/confirm-handover`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ collectedQuantity: 18 });
    expect(restConf.status).toBe(200);
    expect(restConf.body.data.status).toBe('partially_collected');
    expect(restConf.body.data.tracking.isLocationSharingActive).toBe(false);

    // Location updates rejected after collection completion
    const closedLoc = await request(app)
      .post(`/api/v1/community/ngo/requests/${request1Id}/location`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ lat: 12.97, lng: 77.64 });
    expect(closedLoc.status).toBe(400);

    const ngoConf = await request(app)
      .post(`/api/v1/community/ngo/requests/${request1Id}/confirm-receipt`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ collectedQuantity: 18 });
    expect(ngoConf.status).toBe(200);
    expect(ngoConf.body.data.ngoReceiptConfirmed).toBe(true);

    // Dashboard metrics include both Smart Stock & Community Connect pillars
    const dashRes = await request(app)
      .get('/api/v1/dashboard/metrics')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.communitySummary.totalFoodRecovered).toBe(18);

    // Distribution record
    const dist = await request(app)
      .post('/api/v1/community/ngo/distributions')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({
        requestId: request1Id,
        quantityDistributed: 18,
        distributionMethod: 'Community Kitchen',
        beneficiaryCount: 18,
      });
    expect(dist.status).toBe(201);
  });

  it('5. Demo NGO login works and expired listings cannot be requested', async () => {
    const demoNgo = await request(app).post('/api/v1/auth/demo-ngo-login').send({});
    expect(demoNgo.status).toBe(200);
    expect(demoNgo.body.organizations[0].organizationType).toBe('ngo');

    const expiredListing = await CommunityListingModel.create({
      organizationId: rest1Id,
      organizationName: 'Green Bistro',
      foodName: 'Expired Bread',
      foodCategory: 'Bakery',
      quantityAvailable: 10,
      quantityRemaining: 10,
      unit: 'packs',
      preparedAt: new Date(Date.now() - 10 * 3600000),
      availableUntil: new Date(Date.now() - 1 * 3600000),
      pickupLocation: { address: '42 Rd', city: 'Bengaluru' },
      storageInfo: 'Room temp',
      contactPerson: 'Chef',
      operatorReviewed: true,
      status: 'published',
      createdBy: userIds[0],
    });

    const reqExp = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({
        listingId: expiredListing._id.toString(),
        requestedQuantity: 5,
        preferredPickupTime: new Date().toISOString(),
      });
    expect(reqExp.status).toBe(400);
  });

  it('6. Request submission does not reserve quantity; simultaneous approvals cannot over-reserve; duplicate requests & expired approvals blocked', async () => {
    // Publish a 10-portion listing
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({
        foodName: 'Concurrent Curry',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 10,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 6 * 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Hot-held > 63C',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    expect(pub.status).toBe(201);
    const raceListingId = pub.body.data.id;

    // Both NGO1 and NGO2 request 10 portions (total 20 requested vs 10 available)
    const r1 = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ listingId: raceListingId, requestedQuantity: 10, preferredPickupTime: new Date(Date.now() + 3600000).toISOString() });
    expect(r1.status).toBe(201);

    // Duplicate request from NGO1 on same listing must be blocked (409)
    const dupReq = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ listingId: raceListingId, requestedQuantity: 5, preferredPickupTime: new Date(Date.now() + 3600000).toISOString() });
    expect(dupReq.status).toBe(409);

    const r2 = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo2Token}`)
      .set('X-Organization-Id', ngo2Id)
      .send({ listingId: raceListingId, requestedQuantity: 10, preferredPickupTime: new Date(Date.now() + 3600000).toISOString() });
    expect(r2.status).toBe(201);

    // Quantity must still be 10 before any approval
    const beforeApprove = await CommunityListingModel.findById(raceListingId).lean().exec();
    expect(beforeApprove?.quantityRemaining).toBe(10);

    // Simultaneous approvals: exactly one succeeds (200) and one fails (409)
    const [resA, resB] = await Promise.all([
      request(app)
        .patch(`/api/v1/community/requests/${r1.body.data.id}/respond`)
        .set('Authorization', `Bearer ${rest1Token}`)
        .set('X-Organization-Id', rest1Id)
        .send({ decision: 'approve', approvedQuantity: 10 }),
      request(app)
        .patch(`/api/v1/community/requests/${r2.body.data.id}/respond`)
        .set('Authorization', `Bearer ${rest1Token}`)
        .set('X-Organization-Id', rest1Id)
        .send({ decision: 'approve', approvedQuantity: 10 }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const afterApprove = await CommunityListingModel.findById(raceListingId).lean().exec();
    expect(afterApprove?.quantityRemaining).toBe(0);
    expect(afterApprove?.quantityRemaining).toBeGreaterThanOrEqual(0);

    // Expired listing cannot receive approval
    const expPub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({
        foodName: 'Expiring Soon Dal',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 10,
        unit: 'portions',
        preparedAt: new Date(Date.now() - 3600000).toISOString(),
        availableUntil: new Date(Date.now() + 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Hot-held',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    const expReq = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ listingId: expPub.body.data.id, requestedQuantity: 5, preferredPickupTime: new Date().toISOString() });
    expect(expReq.status).toBe(201);

    await CommunityListingModel.updateOne(
      { _id: expPub.body.data.id },
      { $set: { availableUntil: new Date(Date.now() - 60000) } }
    ).exec();

    const expApprove = await request(app)
      .patch(`/api/v1/community/requests/${expReq.body.data.id}/respond`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ decision: 'approve', approvedQuantity: 5 });
    expect(expApprove.status).toBe(409);
  });

  it('7. Demo listing lifecycle refreshes expired active sample listing without duplicating or touching real orgs', async () => {
    await ensureGreenValleyDemoWorkspace(false);
    const demoOrg = await OrganizationModel.findOne({ slug: DEMO_ORG_SLUG }).lean().exec();
    expect(demoOrg).toBeTruthy();

    const countBefore = await CommunityListingModel.countDocuments({ organizationId: demoOrg!._id });

    // Create a real org expired listing to verify demo refresh never touches real orgs
    const realExpired = await CommunityListingModel.create({
      organizationId: rest1Id,
      organizationName: 'Green Bistro',
      foodName: 'Real Org Expired Item',
      foodCategory: 'Cooked Meals',
      quantityAvailable: 5,
      quantityRemaining: 5,
      unit: 'portions',
      preparedAt: new Date(Date.now() - 24 * 3600000),
      availableUntil: new Date(Date.now() - 2 * 3600000),
      pickupLocation: { address: '42 Rd', city: 'Bengaluru' },
      storageInfo: 'Chilled',
      contactPerson: 'Chef',
      operatorReviewed: true,
      status: 'expired',
      createdBy: userIds[0],
    });

    // Simulate >18 hours passing so the active demo listing expired
    await CommunityListingModel.updateOne(
      { organizationId: demoOrg!._id, foodName: 'Vegetable Pulao & Dal Tadka [Sample]' },
      { $set: { availableUntil: new Date(Date.now() - 3600000), status: 'expired' } }
    ).exec();

    // Repeated demo refresh must re-anchor the sample active listing without creating duplicates
    await ensureDemoNgoWorkspace(false);

    const countAfter = await CommunityListingModel.countDocuments({ organizationId: demoOrg!._id });
    expect(countAfter).toBe(countBefore);

    const refreshedDemo = await CommunityListingModel.findOne({
      organizationId: demoOrg!._id,
      foodName: 'Vegetable Pulao & Dal Tadka [Sample]',
    }).lean().exec();
    expect(refreshedDemo?.status).toBe('published');
    expect(new Date(refreshedDemo!.availableUntil).getTime()).toBeGreaterThan(Date.now());

    // Real org expired listing must remain untouched
    const realAfter = await CommunityListingModel.findById(realExpired._id).lean().exec();
    expect(realAfter?.status).toBe('expired');
  });

  it('8. Impact reporting separates published/approved/collected/distributed; over-distribution blocked; verification audited', async () => {
    // Test 4 logged a distribution of 18 (the full collectedQuantity of request1Id).
    // Attempting to log an additional distribution for the same request must be rejected (400).
    const overDist = await request(app)
      .post('/api/v1/community/ngo/distributions')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({
        requestId: request1Id,
        quantityDistributed: 1,
        distributionMethod: 'Community Kitchen',
      });
    expect(overDist.status).toBe(400);

    const impactRes = await request(app)
      .get('/api/v1/community/restaurant/impact')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id);
    expect(impactRes.status).toBe(200);
    expect(impactRes.body.data.totalPublishedQuantity).toBeGreaterThanOrEqual(40);
    expect(impactRes.body.data.totalApprovedQuantity).toBeGreaterThanOrEqual(20);
    expect(impactRes.body.data.totalCollectedQuantity).toBe(18);
    expect(impactRes.body.data.totalDistributedQuantity).toBe(18);
    expect(impactRes.body.data.partialCollectionsCount).toBe(1);
    expect(impactRes.body.data.collectionCompletionRatePct).toBeGreaterThan(0);

    // NGO verification update creates an audit event
    const auditEvent = await AuditEventModel.findOne({
      organizationId: rest1Id,
      action: 'NGO_VERIFICATION_UPDATED',
    })
      .lean()
      .exec();
    expect(auditEvent).toBeTruthy();

    // NGO cannot call admin verify endpoint
    const ngoSelfVerify = await request(app)
      .patch(`/api/v1/community/admin/ngos/${ngo1Id}/verify`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ verificationStatus: 'verified' });
    expect(ngoSelfVerify.status).toBe(403);
  });

  it('9. Location sharing rejects invalid/inaccurate coordinates, throttles duplicates, audits consent & expires stale sessions', async () => {
    const pub = await request(app)
      .post('/api/v1/community/listings')
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({
        foodName: 'Phase 7 Tracked Meal',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 10,
        unit: 'portions',
        preparedAt: new Date().toISOString(),
        availableUntil: new Date(Date.now() + 6 * 3600000).toISOString(),
        pickupLocation: { address: '42 100ft Rd', city: 'Bengaluru', area: 'Indiranagar', coordinates: { lat: 12.9716, lng: 77.6412 } },
        storageInfo: 'Hot-held > 63C',
        contactPerson: 'Chef Aarav',
        operatorReviewed: true,
        publishNow: true,
      });
    const reqCreate = await request(app)
      .post('/api/v1/community/ngo/requests')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({
        listingId: pub.body.data.id,
        requestedQuantity: 5,
        preferredPickupTime: new Date(Date.now() + 3600000).toISOString(),
      });
    const trackReqId = reqCreate.body.data.id;

    await request(app)
      .patch(`/api/v1/community/requests/${trackReqId}/respond`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id)
      .send({ decision: 'approve', approvedQuantity: 5 });

    // Null-island (0, 0) & >5km inaccuracy rejected
    const badZero = await request(app)
      .post(`/api/v1/community/ngo/requests/${trackReqId}/location`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ lat: 0, lng: 0 });
    expect(badZero.status).toBe(400);

    const badAcc = await request(app)
      .post(`/api/v1/community/ngo/requests/${trackReqId}/location`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ lat: 12.975, lng: 77.64, accuracyMeters: 9000 });
    expect(badAcc.status).toBe(400);

    // Valid location starts sharing & audits consent
    const loc1 = await request(app)
      .post(`/api/v1/community/ngo/requests/${trackReqId}/location`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ lat: 12.975, lng: 77.64, accuracyMeters: 20 });
    expect(loc1.status).toBe(200);
    expect(loc1.body.data.tracking.isLocationSharingActive).toBe(true);

    // Immediate duplicate update within 5s is throttled
    const loc2 = await request(app)
      .post(`/api/v1/community/ngo/requests/${trackReqId}/location`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({ lat: 12.975, lng: 77.64, accuracyMeters: 20 });
    expect(loc2.status).toBe(200);
    expect(loc2.body.throttled).toBe(true);

    // Manual stop logs consent stop audit event
    const stopRes = await request(app)
      .post(`/api/v1/community/ngo/requests/${trackReqId}/location/stop`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .set('X-Organization-Id', ngo1Id)
      .send({});
    expect(stopRes.status).toBe(200);
    expect(stopRes.body.data.tracking.isLocationSharingActive).toBe(false);

    const consentAudit = await AuditEventModel.find({
      organizationId: ngo1Id,
      entityId: trackReqId,
      action: { $in: ['LOCATION_SHARING_STARTED', 'LOCATION_SHARING_STOPPED'] },
    })
      .lean()
      .exec();
    expect(consentAudit.length).toBeGreaterThanOrEqual(2);

    // Stale >30m location auto-expires on GET /collections/:id
    await CommunityRequestModel.updateOne(
      { _id: trackReqId },
      {
        $set: {
          'tracking.isLocationSharingActive': true,
          'tracking.latestLocation': { lat: 12.975, lng: 77.64, updatedAt: new Date(Date.now() - 35 * 60000) },
        },
      }
    ).exec();

    const staleCheck = await request(app)
      .get(`/api/v1/community/collections/${trackReqId}`)
      .set('Authorization', `Bearer ${rest1Token}`)
      .set('X-Organization-Id', rest1Id);
    expect(staleCheck.status).toBe(200);
    expect(staleCheck.body.data.locationFreshness).toBe('expired');
    expect(staleCheck.body.data.tracking.isLocationSharingActive).toBe(false);
  });
});
