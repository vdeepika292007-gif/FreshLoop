import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { UserRole } from '../config/permissions.js';
import { UserModel } from '../modules/auth/User.model.js';
import { OrganizationModel } from '../modules/organizations/Organization.model.js';
import { MembershipModel } from '../modules/organizations/Membership.model.js';
import { IngredientModel } from '../modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../modules/batches/Batch.model.js';
import { CommunityListingModel } from '../modules/community/CommunityListing.model.js';
import { CommunityRequestModel } from '../modules/community/CommunityRequest.model.js';
import { CommunityDistributionModel } from '../modules/community/CommunityDistribution.model.js';
import { CommunityNotificationModel } from '../modules/community/CommunityNotification.model.js';
import { seedOrganizationData } from './seedHelper.js';

export const DEMO_ORG_SLUG = 'green-valley-bistro-demo';
export const DEMO_OWNER_EMAIL = 'demo@freshloop.io';
export const DEMO_NGO_SLUG = 'hope-community-kitchen-demo';
export const DEMO_NGO_EMAIL = 'ngo.demo@freshloop.io';

export async function ensureGreenValleyDemoWorkspace(forceReset = false) {
  const demoPassword =
    env.DEMO_PASSWORD ||
    (env.NODE_ENV === 'production' ? crypto.randomBytes(16).toString('hex') : '[REDACTED_DEMO_PASSWORD]');
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(demoPassword, salt);

  const ensureUser = async (email: string, name: string) => {
    let user = await UserModel.findOne({ email }).exec();
    if (!user) {
      user = await UserModel.create({ email, name, passwordHash });
    }
    return user;
  };

  const ownerUser = await ensureUser(DEMO_OWNER_EMAIL, 'Chef Aarav [Demo Owner]');
  const managerUser = await ensureUser('manager.demo@freshloop.io', 'Meera Nair [Demo Manager]');
  const staffUser = await ensureUser('staff.demo@freshloop.io', 'Rohan Verma [Demo Kitchen Staff]');
  const receivingUser = await ensureUser('receiving.demo@freshloop.io', 'Kiran Joshi [Demo Receiving]');
  const complianceUser = await ensureUser('compliance.demo@freshloop.io', 'Priya Menon [Demo Compliance]');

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
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      createdBy: ownerUser._id,
      settings: {
        reminderLeadDays: 3,
        allowNegativeStock: false,
      },
      businessProfile: {
        cuisineType: 'Modern Indian & Bistro [Sample Data]',
        address: '42 Indiranagar 100ft Road, Bengaluru (Sample Data)',
        phone: '+91-80-0000-0100 (Sample)',
      },
      location: {
        address: '42 Indiranagar 100ft Road, Bengaluru',
        city: 'Bengaluru',
        serviceAreas: ['Indiranagar', 'Domlur', 'Ulsoor'],
        operatingRadiusKm: 15,
        coordinates: { lat: 12.9716, lng: 77.6412 },
      },
    });
  } else if (forceReset) {
    demoOrg.timezone = 'Asia/Kolkata';
    demoOrg.currency = 'INR';
    demoOrg.organizationType = 'restaurant';
    demoOrg.verificationStatus = 'verified';
    demoOrg.location = {
      address: '42 Indiranagar 100ft Road, Bengaluru',
      city: 'Bengaluru',
      serviceAreas: ['Indiranagar', 'Domlur', 'Ulsoor'],
      operatingRadiusKm: 15,
      coordinates: { lat: 12.9716, lng: 77.6412 },
    };
    demoOrg.businessProfile = {
      cuisineType: 'Modern Indian & Bistro [Sample Data]',
      address: '42 Indiranagar 100ft Road, Bengaluru (Sample Data)',
      phone: '+91-80-0000-0100 (Sample)',
    };
    await demoOrg.save();
  }

  const ensureMember = async (userId: any, role: UserRole) => {
    await MembershipModel.findOneAndUpdate(
      { organizationId: demoOrg!._id, userId },
      { organizationId: demoOrg!._id, userId, role, status: 'active' },
      { upsert: true, new: true }
    ).exec();
  };

  await ensureMember(ownerUser._id, 'owner');
  await ensureMember(managerUser._id, 'manager');
  await ensureMember(staffUser._id, 'staff');
  await ensureMember(receivingUser._id, 'receiving');
  await ensureMember(complianceUser._id, 'compliance');

  const existingBatchCount = await InventoryBatchModel.countDocuments({ organizationId: demoOrg._id });
  const existingIngCount = await IngredientModel.countDocuments({ organizationId: demoOrg._id, archivedAt: null });

  let stats: any = null;
  if (isNew || forceReset || existingBatchCount === 0 || existingIngCount === 0) {
    stats = await seedOrganizationData(demoOrg._id, ownerUser._id);
  }
  await ensureDemoNgoWorkspace(forceReset);

  return { ownerUser, demoOrg, stats };
}

export async function ensureDemoNgoWorkspace(forceReset = false) {
  const demoPassword =
    env.DEMO_PASSWORD ||
    (env.NODE_ENV === 'production' ? crypto.randomBytes(16).toString('hex') : '[REDACTED_DEMO_PASSWORD]');
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(demoPassword, salt);

  const ensureUser = async (email: string, name: string) => {
    let user = await UserModel.findOne({ email }).exec();
    if (!user) {
      user = await UserModel.create({ email, name, passwordHash });
    }
    return user;
  };

  const ngoUser = await ensureUser(DEMO_NGO_EMAIL, 'Ananya Rao [Demo NGO]');
  const helpingUser = await ensureUser('helpinghands.demo@freshloop.io', 'Suresh Kumar [Demo NGO]');
  const neighbourhoodUser = await ensureUser('neighbourhood.demo@freshloop.io', 'Kavita Iyer [Demo NGO]');

  const upsertNgoOrg = async (opts: {
    slug: string;
    name: string;
    owner: any;
    verificationStatus: 'verified' | 'pending_verification';
    city: string;
    areas: string[];
    coords: { lat: number; lng: number };
    capacityKg: number;
  }) => {
    let org = await OrganizationModel.findOne({ slug: opts.slug }).exec();
    if (!org) {
      org = await OrganizationModel.create({
        name: opts.name,
        slug: opts.slug,
        organizationType: 'ngo',
        verificationStatus: opts.verificationStatus,
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        createdBy: opts.owner._id,
        location: {
          address: `${opts.areas[0]}, ${opts.city} (Sample Data)`,
          city: opts.city,
          serviceAreas: opts.areas,
          operatingRadiusKm: 15,
          coordinates: opts.coords,
        },
        ngoProfile: {
          orgSubType: 'Community Kitchen / NGO [Sample]',
          registrationNumber: `DEMO-REG-${opts.slug.slice(0, 6).toUpperCase()}`,
          contactPerson: opts.owner.name,
          officialEmail: opts.owner.email,
          phone: '+91-80-0000-0200 (Sample)',
          acceptedFoodCategories: ['Cooked Meals', 'Dry Rations', 'Produce', 'Bakery'],
          collectionCapacityKg: opts.capacityKg,
          operatingHours: '08:00 - 22:00 IST',
          pickupAvailability: 'Daily',
        },
      });
    }
    await MembershipModel.findOneAndUpdate(
      { organizationId: org._id, userId: opts.owner._id },
      { organizationId: org._id, userId: opts.owner._id, role: 'owner', status: 'active' },
      { upsert: true, new: true }
    ).exec();
    return org;
  };

  const ngoOrg = await upsertNgoOrg({
    slug: DEMO_NGO_SLUG,
    name: 'Hope Community Kitchen [Sample NGO]',
    owner: ngoUser,
    verificationStatus: 'verified',
    city: 'Bengaluru',
    areas: ['Indiranagar', 'Domlur', 'Halasuru'],
    coords: { lat: 12.9784, lng: 77.6408 },
    capacityKg: 80,
  });

  await upsertNgoOrg({
    slug: 'helping-hands-foundation-demo',
    name: 'Helping Hands Foundation [Sample NGO]',
    owner: helpingUser,
    verificationStatus: 'verified',
    city: 'Bengaluru',
    areas: ['Koramangala', 'HSR Layout', 'Indiranagar'],
    coords: { lat: 12.9352, lng: 77.6245 },
    capacityKg: 120,
  });

  await upsertNgoOrg({
    slug: 'neighbourhood-food-support-demo',
    name: 'Neighbourhood Food Support Centre [Sample NGO]',
    owner: neighbourhoodUser,
    verificationStatus: 'pending_verification',
    city: 'Bengaluru',
    areas: ['Jayanagar', 'JP Nagar'],
    coords: { lat: 12.925, lng: 77.5938 },
    capacityKg: 40,
  });

  const restOrg = await OrganizationModel.findOne({ slug: DEMO_ORG_SLUG }).exec();
  if (restOrg) {
    const existingListings = await CommunityListingModel.countDocuments({ organizationId: restOrg._id });
    if (forceReset || existingListings === 0) {
      await Promise.all([
        CommunityListingModel.deleteMany({ organizationId: restOrg._id }),
        CommunityRequestModel.deleteMany({ restaurantOrgId: restOrg._id }),
        CommunityDistributionModel.deleteMany({ ngoOrgId: ngoOrg._id }),
        CommunityNotificationModel.deleteMany({ organizationId: { $in: [restOrg._id, ngoOrg._id] } }),
      ]);

      const now = Date.now();
      const hour = 3600000;

      // 1. Active published listing (30 portions)
      const activeListing = await CommunityListingModel.create({
        organizationId: restOrg._id,
        organizationName: restOrg.name,
        foodName: 'Vegetable Pulao & Dal Tadka [Sample]',
        foodCategory: 'Cooked Meals',
        description: 'Freshly prepared buffet surplus kept in insulated GN pans.',
        quantityAvailable: 30,
        quantityRemaining: 30,
        unit: 'portions',
        estimatedServings: 30,
        preparedAt: new Date(now - 2 * hour),
        availableUntil: new Date(now + 18 * hour),
        pickupLocation: {
          address: '42 Indiranagar 100ft Road, Bengaluru',
          city: 'Bengaluru',
          area: 'Indiranagar',
          coordinates: { lat: 12.9716, lng: 77.6412 },
        },
        storageInfo: 'Hot-held in insulated cambros above 63°C',
        handlingInfo: 'Bring food-grade insulated containers',
        collectionInstructions: 'Use rear service gate; ask for Shift Supervisor.',
        contactPerson: 'Chef Aarav [Demo Owner]',
        operatorReviewed: true,
        notifiedNgosCount: 2,
        status: 'published',
        publishedAt: new Date(now - 1 * hour),
        createdBy: restOrg.createdBy,
      });

      // 2. Completed historical listing + handover + distribution
      const completedListing = await CommunityListingModel.create({
        organizationId: restOrg._id,
        organizationName: restOrg.name,
        foodName: 'Jeera Rice & Paneer Curry [Sample]',
        foodCategory: 'Cooked Meals',
        description: 'Evening banquet surplus collected by Hope Community Kitchen.',
        quantityAvailable: 25,
        quantityRemaining: 0,
        unit: 'portions',
        estimatedServings: 25,
        preparedAt: new Date(now - 28 * hour),
        availableUntil: new Date(now - 20 * hour),
        pickupLocation: {
          address: '42 Indiranagar 100ft Road, Bengaluru',
          city: 'Bengaluru',
          area: 'Indiranagar',
          coordinates: { lat: 12.9716, lng: 77.6412 },
        },
        storageInfo: 'Chilled GN pans at 3°C',
        contactPerson: 'Chef Aarav [Demo Owner]',
        operatorReviewed: true,
        status: 'completed',
        publishedAt: new Date(now - 27 * hour),
        createdBy: restOrg.createdBy,
      });

      const completedReq = await CommunityRequestModel.create({
        listingId: completedListing._id,
        restaurantOrgId: restOrg._id,
        restaurantName: restOrg.name,
        ngoOrgId: ngoOrg._id,
        ngoName: ngoOrg.name,
        ngoVerificationStatus: 'verified',
        foodName: completedListing.foodName,
        unit: 'portions',
        requestedQuantity: 25,
        approvedQuantity: 25,
        collectedQuantity: 25,
        preferredPickupTime: new Date(now - 24 * hour),
        scheduledPickupTime: new Date(now - 24 * hour),
        pickupInstructions: 'Rear kitchen gate',
        status: 'collected',
        restaurantHandoverConfirmed: true,
        restaurantConfirmedBy: restOrg.createdBy,
        restaurantConfirmedAt: new Date(now - 23 * hour),
        ngoReceiptConfirmed: true,
        ngoConfirmedBy: ngoUser._id,
        ngoConfirmedAt: new Date(now - 23 * hour),
        requestedBy: ngoUser._id,
        respondedBy: restOrg.createdBy,
        respondedAt: new Date(now - 25 * hour),
        auditTrail: [
          { status: 'requested', actorId: ngoUser._id, actorOrgType: 'ngo', at: new Date(now - 26 * hour), note: 'Requested 25 portions' },
          { status: 'collected', actorId: restOrg.createdBy, actorOrgType: 'restaurant', at: new Date(now - 23 * hour), note: 'Handover & receipt confirmed' },
        ],
      });

      await CommunityDistributionModel.create({
        ngoOrgId: ngoOrg._id,
        requestId: completedReq._id,
        listingId: completedListing._id,
        foodName: completedListing.foodName,
        quantityDistributed: 25,
        unit: 'portions',
        distributedAt: new Date(now - 22 * hour),
        distributionMethod: 'Community Dining Hall [Sample]',
        beneficiaryCount: 25,
        notes: 'Distributed warm evening meals to local community residents [Sample].',
        recordedBy: ngoUser._id,
      });

      await CommunityNotificationModel.create([
        {
          organizationId: ngoOrg._id,
          type: 'NEW_MATCHING_LISTING',
          title: `New surplus food available: ${activeListing.foodName}`,
          message: `${restOrg.name} listed 30 portions in Indiranagar, Bengaluru.`,
          relatedType: 'CommunityListing',
          relatedId: activeListing._id.toString(),
          isRead: false,
        },
        {
          organizationId: restOrg._id,
          type: 'RECEIPT_CONFIRMED_BY_NGO',
          title: `Handover completed with ${ngoOrg.name}`,
          message: `25 portions of ${completedListing.foodName} collected and confirmed.`,
          relatedType: 'CommunityRequest',
          relatedId: completedReq._id.toString(),
          isRead: false,
        },
      ]);
    } else {
      // Idempotent demo-only timestamp refresh:
      // Keep the active sample listing fresh across >18h sessions without creating duplicates,
      // without resurrecting intentionally cancelled/completed records, and without touching real orgs.
      const now = Date.now();
      const hour = 3600000;
      const sampleActive = await CommunityListingModel.findOne({
        organizationId: restOrg._id,
        foodName: 'Vegetable Pulao & Dal Tadka [Sample]',
        status: { $in: ['published', 'partially_allocated', 'allocated', 'expired'] },
      }).exec();

      if (sampleActive && sampleActive.availableUntil.getTime() < now + 2 * hour) {
        sampleActive.preparedAt = new Date(now - 2 * hour);
        sampleActive.publishedAt = new Date(now - 1 * hour);
        sampleActive.availableUntil = new Date(now + 18 * hour);
        if (sampleActive.status === 'expired') {
          sampleActive.status =
            sampleActive.quantityRemaining <= 0
              ? 'allocated'
              : sampleActive.quantityRemaining < sampleActive.quantityAvailable
              ? 'partially_allocated'
              : 'published';
        }
        await sampleActive.save();
      }
    }
  }

  return { ngoUser, ngoOrg };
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
  console.log(`  Demo NGO:  ${DEMO_NGO_EMAIL} / [REDACTED_DEMO_PASSWORD] (Hope Community Kitchen)`);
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
