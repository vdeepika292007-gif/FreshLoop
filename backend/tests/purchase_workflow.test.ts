import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ensureGreenValleyDemoWorkspace } from '../src/utils/seedDemoData.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';

const app = createApp();

describe('Purchasing & Invoices End-to-End Workflow', () => {
  let agent = request.agent(app);
  let orgId = '';
  let supplierId = '';
  let supplierName = '';
  let ingredientId = '';
  let ingredientName = '';
  let ingredientUnit = '';

  beforeAll(async () => {
    await connectDatabase();
    await ensureGreenValleyDemoWorkspace();
    const login = await agent.post('/api/v1/auth/demo-login').send({ persona: 'restaurant_owner' });
    expect(login.status).toBe(200);
    orgId = login.body.organizations[0].id || login.body.organizations[0]._id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('1. Loads suppliers & ingredients (limit=100) and returns fieldErrors on invalid query/body', async () => {
    const supRes = await agent.get('/api/v1/suppliers').set('X-Organization-Id', orgId);
    expect(supRes.status).toBe(200);
    expect(supRes.body.data.length).toBeGreaterThan(0);
    supplierId = supRes.body.data[0].id;
    supplierName = supRes.body.data[0].name;

    const ingRes = await agent.get('/api/v1/ingredients?limit=100&page=1').set('X-Organization-Id', orgId);
    expect(ingRes.status).toBe(200);
    expect(ingRes.body.data.length).toBeGreaterThan(0);
    ingredientId = ingRes.body.data[0].id;
    ingredientName = ingRes.body.data[0].name;
    ingredientUnit = ingRes.body.data[0].baseUnit;

    const invalidLimit = await agent.get('/api/v1/ingredients?limit=200').set('X-Organization-Id', orgId);
    expect(invalidLimit.status).toBe(400);
    expect(invalidLimit.body.error.fieldErrors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'limit' })])
    );
  });

  it('2. Draft purchase does NOT alter inventory; confirm creates batch & ledger idempotently once', async () => {
    const beforeBatches = await InventoryBatchModel.countDocuments({ organizationId: orgId, ingredientId });
    const beforeMovements = await StockMovementModel.countDocuments({ organizationId: orgId, ingredientId });

    const docRes = await agent
      .post('/api/v1/documents')
      .set('X-Organization-Id', orgId)
      .send({
        type: 'invoice',
        originalName: 'test-purchase-invoice.pdf',
        mimeType: 'application/pdf',
        contentBase64: 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PD4+CmVuZG9iag==',
        relatedType: 'Purchase',
      });
    expect(docRes.status).toBe(201);
    const documentId = docRes.body.data.id;

    const invNo = `INV-QA-${Date.now()}`;
    const draftRes = await agent
      .post('/api/v1/purchases')
      .set('X-Organization-Id', orgId)
      .send({
        supplierId,
        supplierName,
        invoiceNumber: invNo,
        invoiceDate: new Date().toISOString().slice(0, 10),
        documentId,
        lineItems: [
          {
            rawName: ingredientName,
            ingredientId,
            quantity: 12,
            unit: ingredientUnit,
            rate: 100,
            taxAmount: 0,
          },
        ],
      });
    expect(draftRes.status).toBe(201);
    const purchaseId = draftRes.body.data.id;
    expect(draftRes.body.data.status).toBe('draft');

    // Inventory unchanged after draft
    expect(await InventoryBatchModel.countDocuments({ organizationId: orgId, ingredientId })).toBe(beforeBatches);
    expect(await StockMovementModel.countDocuments({ organizationId: orgId, ingredientId })).toBe(beforeMovements);

    // First confirm creates 1 batch and 1 ledger entry
    const confirm1 = await agent
      .post(`/api/v1/purchases/${purchaseId}/confirm`)
      .set('X-Organization-Id', orgId)
      .send({});
    expect(confirm1.status).toBe(200);
    expect(confirm1.body.batchesCreated).toBe(1);

    expect(await InventoryBatchModel.countDocuments({ organizationId: orgId, ingredientId })).toBe(beforeBatches + 1);
    expect(await StockMovementModel.countDocuments({ organizationId: orgId, ingredientId })).toBe(beforeMovements + 1);

    // Second confirm is idempotent
    const confirm2 = await agent
      .post(`/api/v1/purchases/${purchaseId}/confirm`)
      .set('X-Organization-Id', orgId)
      .send({});
    expect(confirm2.status).toBe(200);
    expect(confirm2.body.alreadyConfirmed).toBe(true);
    expect(await InventoryBatchModel.countDocuments({ organizationId: orgId, ingredientId })).toBe(beforeBatches + 1);
    expect(await StockMovementModel.countDocuments({ organizationId: orgId, ingredientId })).toBe(beforeMovements + 1);
  });
});
