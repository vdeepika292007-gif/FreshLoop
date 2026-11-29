import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { UserModel } from '../src/modules/auth/User.model.js';
import { IngredientModel } from '../src/modules/ingredients/Ingredient.model.js';
import { MembershipModel } from '../src/modules/organizations/Membership.model.js';

describe('Phase 2: Ingredient Catalogue Integration', () => {
  const app = createApp();

  let ownerToken: string;
  let ownerOrgId: string;
  let staffToken: string;
  let otherOrgToken: string;
  let otherOrgId: string;
  let createdIngredientId: string;

  beforeAll(async () => {
    await connectDatabase();

    // 1. Setup Owner user & org
    const ownerRes = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Gordon',
      email: 'gordon@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Savoy Grill',
    });
    ownerToken = ownerRes.body.token;
    ownerOrgId = ownerRes.body.organization.id;

    // 2. Setup Staff user
    const staffRes = await request(app).post('/api/v1/auth/signup').send({
      name: 'Staff Sammy',
      email: 'sammy@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
    });
    staffToken = staffRes.body.token;
    const staffUser = await UserModel.findOne({ email: 'sammy@test-freshloop.com' });

    // Add Sammy to Savoy Grill as Staff
    await MembershipModel.create({
      organizationId: ownerOrgId,
      userId: staffUser!._id,
      role: 'staff',
      status: 'active',
    });

    // 3. Setup Other Organization User
    const otherRes = await request(app).post('/api/v1/auth/signup').send({
      name: 'Chef Pierre',
      email: 'pierre@test-freshloop.com',
      password: '[REDACTED_DEMO_PASSWORD]',
      organizationName: 'Le Bistro',
    });
    otherOrgToken = otherRes.body.token;
    otherOrgId = otherRes.body.organization.id;
  });

  afterAll(async () => {
    const orgIds = [ownerOrgId, otherOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await IngredientModel.deleteMany({ organizationId: { $in: orgIds } });
    }
    await UserModel.deleteMany({ email: /@test-freshloop\.com$/ });
    await disconnectDatabase();
  });

  it('1. Owner can create a new ingredient', async () => {
    const res = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        name: 'Organic Roma Tomatoes',
        category: 'Produce',
        baseUnit: 'kg',
        supplier: 'Valley Farms Co.',
        storageNotes: 'Keep in dry ambient room or chill at 12C',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Organic Roma Tomatoes');
    expect(res.body.data.baseUnit).toBe('kg');
    createdIngredientId = res.body.data.id;
  });

  it('2. Enforces unique active ingredient names within an organization', async () => {
    const res = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        name: 'Organic Roma Tomatoes', // Duplicate
        category: 'Produce',
        baseUnit: 'kg',
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('3. Staff can list ingredients in their organization', async () => {
    const res = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Organization-Id', ownerOrgId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].name).toBe('Organic Roma Tomatoes');
  });

  it('4. Role permission: Staff CANNOT create ingredients (requires manager+)', async () => {
    const res = await request(app)
      .post('/api/v1/ingredients')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Organization-Id', ownerOrgId)
      .send({
        name: 'Whole Milk',
        category: 'Dairy',
        baseUnit: 'liters',
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('5. Organization isolation: Other organization CANNOT see this ingredient', async () => {
    const res = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${otherOrgToken}`)
      .set('X-Organization-Id', otherOrgId);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0); // Clean, no cross-contamination
  });

  it('6. Owner can archive an ingredient and it disappears from active list', async () => {
    const archiveRes = await request(app)
      .post(`/api/v1/ingredients/${createdIngredientId}/archive`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);

    expect(archiveRes.status).toBe(200);

    // Verify active list is now empty
    const listRes = await request(app)
      .get('/api/v1/ingredients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);

    expect(listRes.body.data.length).toBe(0);

    // Verify it is found when includeArchived=true
    const archivedListRes = await request(app)
      .get('/api/v1/ingredients?includeArchived=true')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Organization-Id', ownerOrgId);

    expect(archivedListRes.body.data.length).toBe(1);
    expect(archivedListRes.body.data[0].archivedAt).not.toBeNull();
  });
});
