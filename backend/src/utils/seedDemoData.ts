import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { UserModel } from '../modules/auth/User.model.js';
import { OrganizationModel } from '../modules/organizations/Organization.model.js';
import { MembershipModel } from '../modules/organizations/Membership.model.js';
import { IngredientModel } from '../modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../modules/batches/Batch.model.js';
import { seedOrganizationData } from './seedHelper.js';

export const DEMO_ORG_SLUG = 'green-valley-bistro-demo';
export const DEMO_OWNER_EMAIL = 'demo@freshloop.io';

export async function ensureGreenValleyDemoWorkspace(forceReset = false) {
  const demoPassword = '[REDACTED_DEMO_PASSWORD]';
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(demoPassword, salt);

  const ensureUser = async (email: string, name: string) => {
    let user = await UserModel.findOne({ email }).exec();
    if (!user) {
      user = await UserModel.create({ email, name, passwordHash });
    }
    return user;
  };

  const ownerUser = await ensureUser(DEMO_OWNER_EMAIL, 'Chef Gordon [Demo]');
  const managerUser = await ensureUser('manager.demo@freshloop.io', 'Meera Nair [Demo Manager]');
  const staffUser = await ensureUser('staff.demo@freshloop.io', 'Rohan Verma [Demo Chef]');

  // Clean up any accidental secondary demo org so demo@freshloop.io stays focused on Green Valley Bistro
  const oldCafeOrg = await OrganizationModel.findOne({ slug: 'the-green-fork-cafe-demo' }).exec();
  if (oldCafeOrg) {
    await MembershipModel.deleteMany({ organizationId: oldCafeOrg._id });
    await OrganizationModel.deleteOne({ _id: oldCafeOrg._id });
  }

  let demoOrg = await OrganizationModel.findOne({ slug: DEMO_ORG_SLUG }).exec();
  let isNew = false;

  if (!demoOrg) {
    isNew = true;
    demoOrg = await OrganizationModel.create({
      name: 'Green Valley Bistro [Sample Kitchen]',
      slug: DEMO_ORG_SLUG,
      timezone: 'America/New_York',
      currency: 'USD',
      createdBy: ownerUser._id,
      settings: {
        reminderLeadDays: 3,
        allowNegativeStock: false,
      },
      businessProfile: {
        cuisineType: 'Farm-to-Table Bistro [Sample Data]',
        address: '42 Garden Boulevard, Culinary District (Fictional)',
        phone: '+1-555-0100 (Fictional Demo)',
      },
    });
  }

  const ensureMember = async (userId: any, role: 'owner' | 'manager' | 'staff') => {
    await MembershipModel.findOneAndUpdate(
      { organizationId: demoOrg!._id, userId },
      { organizationId: demoOrg!._id, userId, role, status: 'active' },
      { upsert: true, new: true }
    ).exec();
  };

  await ensureMember(ownerUser._id, 'owner');
  await ensureMember(managerUser._id, 'manager');
  await ensureMember(staffUser._id, 'staff');

  const existingBatchCount = await InventoryBatchModel.countDocuments({ organizationId: demoOrg._id });
  const existingIngCount = await IngredientModel.countDocuments({ organizationId: demoOrg._id, archivedAt: null });

  let stats: any = null;
  if (isNew || forceReset || existingBatchCount === 0 || existingIngCount === 0) {
    stats = await seedOrganizationData(demoOrg._id, ownerUser._id);
  }

  return { ownerUser, demoOrg, stats };
}

async function runCliSeed() {
  console.log('[Seed] Connecting to database...');
  await connectDatabase();

  console.log('[Seed] Populating Green Valley Bistro [Sample Kitchen]...');
  const { ownerUser, demoOrg, stats } = await ensureGreenValleyDemoWorkspace(true);

  console.log('================================================================');
  console.log('  Green Valley Bistro Demo Workspace Seeded Successfully!');
  console.log('================================================================');
  console.log(`  Workspace: ${demoOrg.name}`);
  console.log(`  Owner:     ${ownerUser.email} / [REDACTED_DEMO_PASSWORD]`);
  console.log(`  Manager:   manager.demo@freshloop.io / [REDACTED_DEMO_PASSWORD]`);
  console.log(`  Staff:     staff.demo@freshloop.io / [REDACTED_DEMO_PASSWORD]`);
  console.log(`  Counts:    ${JSON.stringify(stats)}`);
  console.log('================================================================');

  await disconnectDatabase();
}

const isDirectRun =
  process.argv[1]?.endsWith('seedDemoData.ts') ||
  process.argv[1]?.endsWith('seedDemoData.js');
if (isDirectRun) {
  runCliSeed().catch((err) => {
    console.error('[Seed] Error seeding demo data:', err);
    process.exit(1);
  });
}
