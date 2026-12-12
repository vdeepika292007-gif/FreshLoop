import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { EquipmentModel, TemperatureLogModel, HoldTimerModel, OilLogModel, ComplianceDocModel } from '../src/modules/safety/SafetyModels.js';
import { AuditEventModel } from '../src/modules/audit/AuditEvent.model.js';

const app = createApp();

describe('Phase 5: Cold-Room Guard, Hold-Clock, Frying Oil, Compliance Binder & What-If', () => {
  const orgIds: mongoose.Types.ObjectId[] = [];
  const userIds: mongoose.Types.ObjectId[] = [];
  let token = '';
  let orgId = '';

  beforeAll(async () => {
    await connectDatabase();
    const ts = Date.now();
    const res = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase5 Owner',
      email: `p5-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase5 Kitchen ${ts}`,
    });
    token = res.body.token;
    orgId = res.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(res.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(orgId));
  });

  afterAll(async () => {
    await Promise.all([
      EquipmentModel.deleteMany({ organizationId: { $in: orgIds } }),
      TemperatureLogModel.deleteMany({ organizationId: { $in: orgIds } }),
      HoldTimerModel.deleteMany({ organizationId: { $in: orgIds } }),
      OilLogModel.deleteMany({ organizationId: { $in: orgIds } }),
      ComplianceDocModel.deleteMany({ organizationId: { $in: orgIds } }),
      AuditEventModel.deleteMany({ organizationId: { $in: orgIds } }),
      MembershipModel.deleteMany({ organizationId: { $in: orgIds } }),
      OrganizationModel.deleteMany({ _id: { $in: orgIds } }),
      UserModel.deleteMany({ _id: { $in: userIds } }),
    ]);
    await disconnectDatabase();
  });

  it('1. Cold-Room Guard flags breach against user-configured temperature limits', async () => {
    const eqRes = await request(app)
      .post('/api/v1/safety/equipment')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ name: 'Dairy Chiller', equipmentType: 'chiller', minTempC: 1, maxTempC: 4 });
    expect(eqRes.status).toBe(201);

    const okLog = await request(app)
      .post('/api/v1/safety/temperatures')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ equipmentId: eqRes.body.data.id, tempC: 3.2 });
    expect(okLog.status).toBe(201);
    expect(okLog.body.data.isBreach).toBe(false);

    const breachLog = await request(app)
      .post('/api/v1/safety/temperatures')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ equipmentId: eqRes.body.data.id, tempC: 8.5, notes: 'Power cut' });
    expect(breachLog.status).toBe(201);
    expect(breachLog.body.data.isBreach).toBe(true);
  });

  it('2. Hold-Clock, Frying Oil, Compliance Binder & What-If Simulator persist and return disclaimers', async () => {
    const timer = await request(app)
      .post('/api/v1/safety/hold-timers')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ itemName: 'Sambar Batch 1', durationMinutes: 90 });
    expect(timer.status).toBe(201);

    const oil = await request(app)
      .post('/api/v1/safety/oil-logs')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ fryerName: 'Fryer A', actionType: 'inspection', readingValue: 'Clear' });
    expect(oil.status).toBe(201);

    const doc = await request(app)
      .post('/api/v1/safety/compliance-docs')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ category: 'Licence', title: 'FSSAI State Licence' });
    expect(doc.status).toBe(201);

    const sim = await request(app)
      .post('/api/v1/safety/what-if')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', orgId)
      .send({ wasteReductionPct: 25, supplierPriceChangePct: 5 });
    expect(sim.status).toBe(200);
    expect(sim.body.data.disclaimer).toContain('do not guarantee savings');
  });
});
