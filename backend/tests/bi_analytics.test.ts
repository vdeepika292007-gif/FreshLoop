import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';
import { CommunityListingModel } from '../src/modules/community/CommunityListing.model.js';

const app = createApp();

describe('BI Analytics Dashboard, PDF/CSV Exports & Instant Demo Map Preview', () => {
  let ownerOrgId = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('1. Returns complete BI dashboard metrics with date presets and custom range for Green Valley demo', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' });
    expect(login.status).toBe(200);
    ownerOrgId = login.body.organizations[0].id || login.body.organizations[0]._id;

    const res = await agent
      .get('/api/v1/reports/bi-dashboard?preset=last_3_months')
      .set('X-Organization-Id', ownerOrgId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const d = res.body.data;
    expect(d.period.preset).toBe('last_3_months');
    expect(d.kpis.totalRevenue).toBeDefined();
    expect(d.kpis.totalExpenses).toBeDefined();
    expect(d.kpis.estimatedNetProfit.isEstimate).toBe(true);
    expect(d.kpis.totalPurchasingSpend).toBeDefined();
    expect(d.kpis.totalWasteCost.isEstimate).toBe(true);
    expect(d.kpis.currentInventoryValue.value).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(d.monthlyTrends)).toBe(true);
    expect(d.monthlyTrends.length).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(d.inventoryAnalytics.stockMovements)).toBe(true);
    expect(d.inventoryAnalytics.stockMovements.map((m: any) => m.type)).toEqual([
      'receive',
      'use',
      'waste',
      'adjust',
      'transfer',
    ]);

    // Custom date range
    const customRes = await agent
      .get('/api/v1/reports/bi-dashboard?preset=custom&startDate=2026-12-01&endDate=2026-12-19')
      .set('X-Organization-Id', ownerOrgId);
    expect(customRes.status).toBe(200);
    expect(customRes.body.data.period.startDateStr).toBe('2026-12-01');
    expect(customRes.body.data.period.endDateStr).toBe('2026-12-19');
  });

  it('2. Enforces strict organisation isolation on BI dashboard (new org sees zeros, not demo data)', async () => {
    const agent = request.agent(app);
    const ts = Date.now() + 1;
    const reg = await agent.post('/api/v1/auth/signup').send({
      name: 'Fresh Org User',
      email: `fresh_bi_${ts}@freshloop.test`,
      password: 'FreshLoopTestOnly#2026',
      organizationName: `Fresh BI Org ${ts}`,
      organizationType: 'restaurant',
    });
    expect(reg.status).toBe(201);
    const newOrgId = reg.body.organization?.id || reg.body.organizations?.[0]?.id;

    const res = await agent
      .get('/api/v1/reports/bi-dashboard?preset=this_month')
      .set('X-Organization-Id', newOrgId);

    expect(res.status).toBe(200);
    expect(res.body.data.kpis.totalRevenue.value).toBe(0);
    expect(res.body.data.kpis.totalPurchasingSpend.value).toBe(0);
    expect(res.body.data.kpis.currentInventoryValue.value).toBe(0);
    expect(res.body.data.purchasingBySupplier).toEqual([]);
  });

  it('3. Exports upgraded BI PDF and preserves CSV exports', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' });
    const orgId = login.body.organizations[0].id || login.body.organizations[0]._id;

    const pdfRes = await agent
      .get('/api/v1/reports/monthly/pdf?preset=last_3_months')
      .set('X-Organization-Id', orgId);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.text || pdfRes.body?.toString('utf8')).toContain('%PDF-1.4');

    const csvInv = await agent
      .get('/api/v1/reports/export/valuation.csv')
      .set('X-Organization-Id', orgId);
    expect(csvInv.status).toBe(200);
    expect(csvInv.headers['content-type']).toContain('text/csv');

    const csvMov = await agent
      .get('/api/v1/reports/export/movements.csv')
      .set('X-Organization-Id', orgId);
    expect(csvMov.status).toBe(200);
    expect(csvMov.headers['content-type']).toContain('text/csv');
  });

  it('4. Instant demo map preview works for demo listing without waiting for NGO/restaurant approval', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' });
    const orgId = login.body.organizations[0].id || login.body.organizations[0]._id;

    const listing = await CommunityListingModel.findOne({ organizationId: orgId }).lean().exec();
    expect(listing).toBeTruthy();

    const preview = await agent
      .get(`/api/v1/community/demo-map-preview/${listing!._id}`)
      .set('X-Organization-Id', orgId);

    expect(preview.status).toBe(200);
    expect(preview.body.data.demoTracking.enabled).toBe(true);
    expect(preview.body.data.demoTracking.mode).toBe('simulated');
    expect(preview.body.data.routeInfo).toBeTruthy();
  });
});
