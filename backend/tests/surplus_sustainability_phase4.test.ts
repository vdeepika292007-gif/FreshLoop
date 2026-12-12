import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { SurplusItemModel } from '../src/modules/surplus/SurplusItem.model.js';
import { CommunityPartnerModel } from '../src/modules/surplus/Partner.model.js';
import { LeftoverModel } from '../src/modules/surplus/Leftover.model.js';
import { UtilityLogModel } from '../src/modules/sustainability/UtilityLog.model.js';
import { AuditEventModel } from '../src/modules/audit/AuditEvent.model.js';

const app = createApp();

describe('Phase 4: Surplus Router, Partners, Leftovers & Sustainability', () => {
  const orgIds: mongoose.Types.ObjectId[] = [];
  const userIds: mongoose.Types.ObjectId[] = [];
  let token = '';
  let orgId = '';

  beforeAll(async () => {
    await connectDatabase();
    const ts = Date.now();
    const res = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase4 Owner',
      email: `p4-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase4 Kitchen ${ts}`,
    });
    token = res.body.token;
    orgId = res.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(res.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(orgId));
  });

  afterAll(async () => {
    await Promise.all([
      SurplusItemModel.deleteMany({ organizationId: { $in: orgIds } }),
      CommunityPartnerModel.deleteMany({ organizationId: { $in: orgIds } }),
      LeftoverModel.deleteMany({ organizationId: { $in: orgIds } }),
      UtilityLogModel.deleteMany({ organizationId: { $in: orgIds } }),
      AuditEventModel.deleteMany({ organizationId: { $in: orgIds } }),
      MembershipModel.deleteMany({ organizationId: { $in: orgIds } }),
      OrganizationModel.deleteMany({ _id: { $in: orgIds } }),
      UserModel.deleteMany({ _id: { $in: userIds } }),
    ]);
    await disconnectDatabase();
  });

  it('1. Enforces valid surplus state transitions and rejects invalid transitions', async () => {
    const partnerRes = await request(app)
      .post('/api/v1/surplus/partners')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'Annapurna Community Trust', type: 'NGO', area: 'Indiranagar' });
    expect(partnerRes.status).toBe(201);

    const itemRes = await request(app)
      .post('/api/v1/surplus/items')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        itemName: 'Cooked Jeera Rice',
        quantity: 4,
        unit: 'kg',
        disposition: 'community_redistribution',
        partnerId: partnerRes.body.data.id,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.id;

    // Invalid direct jump from listed -> collected
    const invalidRes = await request(app)
      .patch(`/api/v1/surplus/items/${itemId}/transition`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ status: 'collected' });
    expect(invalidRes.status).toBe(400);

    // Valid transitions: listed -> under_review -> offered -> collected
    for (const next of ['under_review', 'offered', 'collected']) {
      const ok = await request(app)
        .patch(`/api/v1/surplus/items/${itemId}/transition`)
        .set('Authorization', `Bearer ${token}`)
        .set('X-Organization-Id', orgId)
        .send({ status: next });
      expect(ok.status).toBe(200);
      expect(ok.body.data.status).toBe(next);
    }
  });

  it('2. Logs utilities and computes per-cover sustainability metrics without fabricating carbon claims', async () => {
    const utilRes = await request(app)
      .post('/api/v1/sustainability/utilities')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({
        logDate: new Date().toISOString().slice(0, 10),
        electricityKwh: 120,
        waterLiters: 900,
        lpgKg: 15,
        coversServed: 100,
      });
    expect(utilRes.status).toBe(201);

    const sumRes = await request(app)
      .get('/api/v1/sustainability/summary?days=30')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId);
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.recorded.surplusRecoveredItemsCount).toBe(1);
    expect(sumRes.body.data.estimated.electricityPerCoverKwh).toBe(1.2);
    expect(sumRes.body.data.note).toContain('no unverified carbon conversions');
  });
});
