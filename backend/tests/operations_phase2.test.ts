import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { OrganizationModel } from '../src/modules/organizations/Organization.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../src/modules/batches/Batch.model.js';
import { StockMovementModel } from '../src/modules/stock-movements/StockMovement.model.js';
import { DocumentModel } from '../src/modules/documents/Document.model.js';
import { PurchaseModel } from '../src/modules/purchases/Purchase.model.js';
import { ReceivingCheckModel } from '../src/modules/receiving/ReceivingCheck.model.js';
import { SpotCountModel } from '../src/modules/spot-counts/SpotCount.model.js';
import { DayCloseModel } from '../src/modules/day-closes/DayClose.model.js';
import { AuditEventModel } from '../src/modules/audit/AuditEvent.model.js';

const app = createApp();

describe('Phase 2: Documents, Purchasing, Receiving, Spot-Count & Day Close', () => {
  const orgIds: mongoose.Types.ObjectId[] = [];
  const userIds: mongoose.Types.ObjectId[] = [];

  let tokenA = '';
  let orgAId = '';
  let tokenB = '';
  let orgBId = '';
  let paneerId = '';

  beforeAll(async () => {
    await connectDatabase();
    const ts = Date.now();

    const resA = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase2 Owner A',
      email: `p2-a-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase2 Kitchen A ${ts}`,
    });
    tokenA = resA.body.token;
    orgAId = resA.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(resA.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(orgAId));

    const resB = await request(app).post('/api/v1/auth/signup').send({
      name: 'Phase2 Owner B',
      email: `p2-b-${ts}@example.com`,
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: `Phase2 Kitchen B ${ts}`,
    });
    tokenB = resB.body.token;
    orgBId = resB.body.organization.id;
    userIds.push(new mongoose.Types.ObjectId(resB.body.user.id));
    orgIds.push(new mongoose.Types.ObjectId(orgBId));

    const ingRes = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ name: 'Paneer', category: 'Dairy', baseUnit: 'kg', defaultUnitCost: 380 });
    paneerId = ingRes.body.data.id;
  });

  afterAll(async () => {
    await Promise.all([
      DocumentModel.deleteMany({ organizationId: { $in: orgIds } }),
      PurchaseModel.deleteMany({ organizationId: { $in: orgIds } }),
      ReceivingCheckModel.deleteMany({ organizationId: { $in: orgIds } }),
      SpotCountModel.deleteMany({ organizationId: { $in: orgIds } }),
      DayCloseModel.deleteMany({ organizationId: { $in: orgIds } }),
      StockMovementModel.deleteMany({ organizationId: { $in: orgIds } }),
      InventoryBatchModel.deleteMany({ organizationId: { $in: orgIds } }),
      IngredientModel.deleteMany({ organizationId: { $in: orgIds } }),
      AuditEventModel.deleteMany({ organizationId: { $in: orgIds } }),
      MembershipModel.deleteMany({ organizationId: { $in: orgIds } }),
      OrganizationModel.deleteMany({ _id: { $in: orgIds } }),
      UserModel.deleteMany({ _id: { $in: userIds } }),
    ]);
    await disconnectDatabase();
  });

  it('1. Document upload validates magic bytes and enforces organization isolation on download', async () => {
    const fakePdfBase64 = Buffer.from('NOT_A_PDF_FILE').toString('base64');
    const badRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        type: 'invoice',
        originalName: 'spoof.pdf',
        mimeType: 'application/pdf',
        contentBase64: fakePdfBase64,
      });
    expect(badRes.status).toBe(400);

    const validPdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n').toString('base64');
    const goodRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        type: 'invoice',
        originalName: 'invoice-001.pdf',
        mimeType: 'application/pdf',
        contentBase64: validPdfBase64,
      });
    expect(goodRes.status).toBe(201);
    const docId = goodRes.body.data.id;

    const dlA = await request(app)
      .get(`/api/v1/documents/${docId}/download`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId);
    expect(dlA.status).toBe(200);

    const dlB = await request(app)
      .get(`/api/v1/documents/${docId}/download`)
      .set('Authorization', `Bearer ${tokenB}`)
      .set('X-Organization-Id', orgBId);
    expect(dlB.status).toBe(404);
  });

  it('2. Purchase draft does not alter stock; confirmation is idempotent; duplicate invoice is blocked', async () => {
    const draftRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        supplierName: 'Daily Dairy Supplies',
        invoiceNumber: 'INV-P2-100',
        lineItems: [
          { rawName: 'Paneer', ingredientId: paneerId, quantity: 20, unit: 'kg', rate: 380, taxAmount: 0 },
        ],
      });
    expect(draftRes.status).toBe(201);
    const purchaseId = draftRes.body.data.id;

    // Draft must not create batches
    const batchesBefore = await InventoryBatchModel.countDocuments({ organizationId: orgAId });
    expect(batchesBefore).toBe(0);

    // Duplicate invoice blocked
    const dupRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        supplierName: 'Daily Dairy Supplies',
        invoiceNumber: 'INV-P2-100',
        lineItems: [
          { rawName: 'Paneer', ingredientId: paneerId, quantity: 20, unit: 'kg', rate: 380 },
        ],
      });
    expect(dupRes.status).toBe(409);

    // Confirm purchase
    const confirm1 = await request(app)
      .post(`/api/v1/purchases/${purchaseId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(confirm1.status).toBe(200);
    expect(confirm1.body.batchesCreated).toBe(1);

    // Retry confirmation must be idempotent
    const confirm2 = await request(app)
      .post(`/api/v1/purchases/${purchaseId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(confirm2.status).toBe(200);
    expect(confirm2.body.alreadyConfirmed).toBe(true);

    const batchesAfter = await InventoryBatchModel.countDocuments({ organizationId: orgAId });
    expect(batchesAfter).toBe(1);
  });

  it('3. Receiving check detects 2 kg paneer shortfall and tracks resolution', async () => {
    const recRes = await request(app)
      .post('/api/v1/receiving')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        supplierName: 'Daily Dairy Supplies',
        invoiceNumber: 'INV-P2-100',
        items: [
          { ingredientId: paneerId, itemName: 'Paneer', billedQty: 20, receivedQty: 18, unit: 'kg' },
        ],
      });
    expect(recRes.status).toBe(201);
    expect(recRes.body.data.hasDiscrepancy).toBe(true);
    expect(recRes.body.data.items[0].discrepancyQty).toBe(-2);

    const resUpdate = await request(app)
      .patch(`/api/v1/receiving/${recRes.body.data.id}/resolution`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ resolutionStatus: 'credit_requested', resolutionNotes: 'Requested credit note for 2 kg' });
    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.data.resolutionStatus).toBe('credit_requested');
  });

  it('4. Blind spot-count hides expectedQty & varianceQty throughout entire draft (partial & full) until submitted, then creates idempotent adjustments on confirm', async () => {
    // Create a second ingredient so we can test partial vs full draft counts
    const ing2Res = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ name: 'Basmati Rice', category: 'Dry Goods & Grains', baseUnit: 'kg', defaultUnitCost: 90 });
    expect(ing2Res.status).toBe(201);
    const riceId = ing2Res.body.data.id;

    // 1. Newly created draft: expectedQty and varianceQty must be hidden
    const startRes = await request(app)
      .post('/api/v1/spot-counts')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ title: 'Evening Paneer & Rice Check', ingredientIds: [paneerId, riceId] });
    expect(startRes.status).toBe(201);
    expect(startRes.body.data.status).toBe('draft');
    for (const item of startRes.body.data.items) {
      expect(item.expectedQty).toBeUndefined();
      expect(item.varianceQty).toBeUndefined();
    }
    const countId = startRes.body.data.id;

    // 2. Partially counted draft: counted AND uncounted items must STILL hide expectedQty & varianceQty
    const partialRes = await request(app)
      .patch(`/api/v1/spot-counts/${countId}/counts`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ items: [{ ingredientId: paneerId, countedQty: 17, reason: 'Prep usage variance' }] });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.status).toBe('draft');
    for (const item of partialRes.body.data.items) {
      expect(item.expectedQty).toBeUndefined();
      expect(item.varianceQty).toBeUndefined();
    }

    // Cannot submit while an item is still uncounted
    const earlySubmit = await request(app)
      .post(`/api/v1/spot-counts/${countId}/submit`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(earlySubmit.status).toBe(400);

    // 3. Fully counted but not yet submitted draft: expectedQty & varianceQty STILL hidden
    const fullDraftRes = await request(app)
      .patch(`/api/v1/spot-counts/${countId}/counts`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        items: [
          { ingredientId: paneerId, countedQty: 17, reason: 'Prep usage variance' },
          { ingredientId: riceId, countedQty: 0, reason: '' },
        ],
      });
    expect(fullDraftRes.status).toBe(200);
    expect(fullDraftRes.body.data.status).toBe('draft');
    for (const item of fullDraftRes.body.data.items) {
      expect(item.expectedQty).toBeUndefined();
      expect(item.varianceQty).toBeUndefined();
    }

    // Attempting to read expectedQty via GET /api/v1/spot-counts while in draft must also hide them
    const listWhileDraft = await request(app)
      .get('/api/v1/spot-counts')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId);
    expect(listWhileDraft.status).toBe(200);
    const draftRec = listWhileDraft.body.data.find((c: any) => c.id === countId);
    for (const item of draftRec.items) {
      expect(item.expectedQty).toBeUndefined();
      expect(item.varianceQty).toBeUndefined();
    }

    // Attempting to confirm directly from draft without submitting must be rejected
    const skipSubmitConfirm = await request(app)
      .post(`/api/v1/spot-counts/${countId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(skipSubmitConfirm.status).toBe(400);

    // 4. Submit count for variance review: expectedQty & varianceQty become visible
    const submitRes = await request(app)
      .post(`/api/v1/spot-counts/${countId}/submit`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe('submitted');
    const paneerItem = submitRes.body.data.items.find((i: any) => i.ingredientId === paneerId);
    expect(paneerItem.expectedQty).toBe(20);
    expect(paneerItem.varianceQty).toBe(-3);

    // 5. Confirm submitted count and verify idempotency
    const confirm1 = await request(app)
      .post(`/api/v1/spot-counts/${countId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(confirm1.status).toBe(200);
    expect(confirm1.body.data.status).toBe('confirmed');
    expect(confirm1.body.adjustmentsCreated).toBe(1);

    const confirm2 = await request(app)
      .post(`/api/v1/spot-counts/${countId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({});
    expect(confirm2.status).toBe(200);
    expect(confirm2.body.alreadyConfirmed).toBe(true);

    const batch = await InventoryBatchModel.findOne({ organizationId: orgAId, ingredientId: paneerId }).lean().exec();
    expect(batch?.currentQuantity).toBe(17);
  });

  it('5. Day Close persists draft/submitted and returns prior-day comparison', async () => {
    const d1 = await request(app)
      .post('/api/v1/day-closes')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ closeDate: '2026-12-07', salesTotal: 38000, coversCount: 95, status: 'submitted' });
    expect(d1.status).toBe(201);

    const d2 = await request(app)
      .post('/api/v1/day-closes')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ closeDate: '2026-12-08', salesTotal: 42500, coversCount: 110, status: 'submitted' });
    expect(d2.status).toBe(201);

    const list = await request(app)
      .get('/api/v1/day-closes')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId);
    expect(list.status).toBe(200);
    expect(list.body.data[0].priorComparison.salesDelta).toBe(4500);

    // Duplicate Day Close submission for an already-submitted date is blocked (409)
    const dupDayClose = await request(app)
      .post('/api/v1/day-closes')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({ closeDate: '2026-12-08', salesTotal: 99999, status: 'submitted' });
    expect(dupDayClose.status).toBe(409);
  });

  it('6. Duplicate receiving check for the same purchaseId is blocked (409)', async () => {
    const pRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        supplierName: 'Fresh Produce Co',
        invoiceNumber: 'INV-P4-DUP',
        lineItems: [{ rawName: 'Tomatoes', ingredientId: paneerId, quantity: 10, unit: 'kg', rate: 60 }],
      });
    expect(pRes.status).toBe(201);
    const pid = pRes.body.data.id;

    const r1 = await request(app)
      .post('/api/v1/receiving')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        purchaseId: pid,
        supplierName: 'Fresh Produce Co',
        items: [{ itemName: 'Tomatoes', billedQty: 10, receivedQty: 10, unit: 'kg' }],
      });
    expect(r1.status).toBe(201);

    const r2 = await request(app)
      .post('/api/v1/receiving')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Organization-Id', orgAId)
      .send({
        purchaseId: pid,
        supplierName: 'Fresh Produce Co',
        items: [{ itemName: 'Tomatoes', billedQty: 10, receivedQty: 9, unit: 'kg' }],
      });
    expect(r2.status).toBe(409);
  });
});
