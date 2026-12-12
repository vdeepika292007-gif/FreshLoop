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
import { BranchModel } from '../modules/branches/Branch.model.js';
import { WasteEventModel } from '../modules/waste-events/WasteEvent.model.js';
import { DayCloseModel } from '../modules/day-closes/DayClose.model.js';
import { CommunityListingModel } from '../modules/community/CommunityListing.model.js';
import { CommunityRequestModel } from '../modules/community/CommunityRequest.model.js';
import { CommunityDistributionModel } from '../modules/community/CommunityDistribution.model.js';
import { CommunityNotificationModel } from '../modules/community/CommunityNotification.model.js';
import { seedOrganizationData } from './seedHelper.js';

export const DEMO_ORG_SLUG = 'green-valley-bistro-demo';
export const DEMO_OWNER_EMAIL = 'demo@freshloop.io';
export const DEMO_HOTEL_SLUG = 'royal-orchid-hotel-demo';
export const DEMO_HOTEL_EMAIL = 'hotel.demo@freshloop.io';
export const DEMO_CAFE_SLUG = 'filter-kaapi-cafe-demo';
export const DEMO_CAFE_EMAIL = 'cafe.demo@freshloop.io';
export const DEMO_NGO_SLUG = 'hope-community-kitchen-demo';
export const DEMO_NGO_EMAIL = 'ngo.demo@freshloop.io';
export const DEMO_PENDING_NGO_EMAIL = 'neighbourhood.demo@freshloop.io';

export type DemoPersona =
  | 'restaurant_owner'
  | 'restaurant_staff'
  | 'hotel_manager'
  | 'cafe_owner'
  | 'ngo_verified'
  | 'ngo_pending';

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

  // Ensure Green Valley Bistro has 2 branches for branch-switching demonstrations
  const existingBranches = await BranchModel.countDocuments({ organizationId: demoOrg._id });
  if (existingBranches === 0) {
    await BranchModel.create([
      {
        organizationId: demoOrg._id,
        name: 'Indiranagar Main [Sample]',
        code: 'GVB-IND',
        address: '42 Indiranagar 100ft Road, Bengaluru',
        isDefault: true,
        isActive: true,
        createdBy: ownerUser._id,
      },
      {
        organizationId: demoOrg._id,
        name: 'Koramangala Express [Sample]',
        code: 'GVB-KOR',
        address: '80ft Road, Koramangala, Bengaluru',
        isDefault: false,
        isActive: true,
        createdBy: ownerUser._id,
      },
    ]);
  }

  await ensureSecondaryFoodDemoOrgs(forceReset, passwordHash);
  await ensureDemoNgoWorkspace(forceReset);

  return { ownerUser, demoOrg, stats };
}

async function ensureSecondaryFoodDemoOrgs(forceReset: boolean, passwordHash: string) {
  const ensureUser = async (email: string, name: string) => {
    let user = await UserModel.findOne({ email }).exec();
    if (!user) {
      user = await UserModel.create({ email, name, passwordHash });
    }
    return user;
  };

  const hotelUser = await ensureUser(DEMO_HOTEL_EMAIL, 'Vikram Sethi [Demo Hotel Manager]');
  const cafeUser = await ensureUser(DEMO_CAFE_EMAIL, 'Divya Menon [Demo Cafe Owner]');

  // Sample Hotel
  let hotelOrg = await OrganizationModel.findOne({ slug: DEMO_HOTEL_SLUG }).exec();
  if (!hotelOrg) {
    hotelOrg = await OrganizationModel.create({
      name: 'Royal Orchid Heritage Hotel [Sample Hotel]',
      slug: DEMO_HOTEL_SLUG,
      organizationType: 'hotel',
      verificationStatus: 'verified',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      createdBy: hotelUser._id,
      settings: { reminderLeadDays: 3, allowNegativeStock: false },
      location: {
        address: '15 MG Road, Bengaluru',
        city: 'Bengaluru',
        serviceAreas: ['MG Road', 'Indiranagar', 'Shivajinagar'],
        operatingRadiusKm: 15,
        coordinates: { lat: 12.9756, lng: 77.6066 },
      },
    });
  }
  await MembershipModel.findOneAndUpdate(
    { organizationId: hotelOrg._id, userId: hotelUser._id },
    { organizationId: hotelOrg._id, userId: hotelUser._id, role: 'manager', status: 'active' },
    { upsert: true, new: true }
  ).exec();

  const hotelIngCount = await IngredientModel.countDocuments({ organizationId: hotelOrg._id, archivedAt: null });
  if (forceReset || hotelIngCount === 0) {
    await Promise.all([
      InventoryBatchModel.deleteMany({ organizationId: hotelOrg._id }),
      IngredientModel.deleteMany({ organizationId: hotelOrg._id }),
      WasteEventModel.deleteMany({ organizationId: hotelOrg._id }),
      DayCloseModel.deleteMany({ organizationId: hotelOrg._id }),
    ]);
    const now = Date.now();
    const day = 86400000;
    const hIngs = await IngredientModel.create([
      { organizationId: hotelOrg._id, name: 'Basmati Rice (Banquet)', category: 'Dry Goods & Grains', baseUnit: 'kg', defaultUnitCost: 115, minStockLevel: 25, supplier: 'Kaveri Grains [Sample]', createdBy: hotelUser._id },
      { organizationId: hotelOrg._id, name: 'Fresh Paneer Blocks', category: 'Dairy', baseUnit: 'kg', defaultUnitCost: 390, minStockLevel: 10, supplier: 'Nandini Dairy [Sample]', createdBy: hotelUser._id },
      { organizationId: hotelOrg._id, name: 'Whole Milk', category: 'Dairy', baseUnit: 'liters', defaultUnitCost: 62, minStockLevel: 20, supplier: 'Nandini Dairy [Sample]', createdBy: hotelUser._id },
      { organizationId: hotelOrg._id, name: 'Fresh Tomatoes', category: 'Produce', baseUnit: 'kg', defaultUnitCost: 55, minStockLevel: 15, supplier: 'Kolar Mandi [Sample]', createdBy: hotelUser._id },
    ]);
    const hBatches = await InventoryBatchModel.create([
      { organizationId: hotelOrg._id, ingredientId: hIngs[0]._id, batchNumber: 'ROH-RICE-01', receivedQuantity: 60, currentQuantity: 52, unit: 'kg', unitCost: 115, location: 'Dry Store', status: 'active', receivedAt: new Date(now - 3 * day), createdBy: hotelUser._id },
      { organizationId: hotelOrg._id, ingredientId: hIngs[1]._id, batchNumber: 'ROH-PAN-01', receivedQuantity: 15, currentQuantity: 8, unit: 'kg', unitCost: 390, location: 'Cold Room', status: 'active', receivedAt: new Date(now - 1 * day), operatorRecordedDate: new Date(now + 2 * day), dateType: 'expiry', createdBy: hotelUser._id },
      { organizationId: hotelOrg._id, ingredientId: hIngs[2]._id, batchNumber: 'ROH-MLK-01', receivedQuantity: 30, currentQuantity: 18, unit: 'liters', unitCost: 62, location: 'Chiller 1', status: 'active', receivedAt: new Date(now - 1 * day), operatorRecordedDate: new Date(now + 1 * day), dateType: 'expiry', createdBy: hotelUser._id },
    ]);
    await WasteEventModel.create({
      organizationId: hotelOrg._id,
      ingredientId: hIngs[1]._id,
      batchId: hBatches[1]._id,
      quantity: 2.5,
      unit: 'kg',
      unitCost: 390,
      estimatedCost: 975,
      reason: 'Overproduction',
      notes: 'Breakfast buffet surplus paneer bhurji [Sample]',
      actorId: hotelUser._id,
      recordedAt: new Date(now - 2 * day),
    });
    await DayCloseModel.create({
      organizationId: hotelOrg._id,
      closeDate: new Date(now - day).toISOString().slice(0, 10),
      salesTotal: 142000,
      coversCount: 280,
      importantLeftovers: 'Banquet rice & dal ~40 portions [Sample]',
      majorWasteEvents: 'Nothing to report',
      status: 'submitted',
      createdBy: hotelUser._id,
      submittedBy: hotelUser._id,
      submittedAt: new Date(now - day),
    });
  }

  // Sample Cafe
  let cafeOrg = await OrganizationModel.findOne({ slug: DEMO_CAFE_SLUG }).exec();
  if (!cafeOrg) {
    cafeOrg = await OrganizationModel.create({
      name: 'Filter Kaapi & Bakehouse [Sample Cafe]',
      slug: DEMO_CAFE_SLUG,
      organizationType: 'restaurant',
      verificationStatus: 'verified',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      createdBy: cafeUser._id,
      settings: { reminderLeadDays: 2, allowNegativeStock: false },
      location: {
        address: '19 Church Street, Bengaluru',
        city: 'Bengaluru',
        serviceAreas: ['Church Street', 'MG Road', 'Indiranagar'],
        operatingRadiusKm: 10,
        coordinates: { lat: 12.9746, lng: 77.6042 },
      },
    });
  }
  await MembershipModel.findOneAndUpdate(
    { organizationId: cafeOrg._id, userId: cafeUser._id },
    { organizationId: cafeOrg._id, userId: cafeUser._id, role: 'owner', status: 'active' },
    { upsert: true, new: true }
  ).exec();

  const cafeIngCount = await IngredientModel.countDocuments({ organizationId: cafeOrg._id, archivedAt: null });
  if (forceReset || cafeIngCount === 0) {
    await Promise.all([
      InventoryBatchModel.deleteMany({ organizationId: cafeOrg._id }),
      IngredientModel.deleteMany({ organizationId: cafeOrg._id }),
      WasteEventModel.deleteMany({ organizationId: cafeOrg._id }),
      DayCloseModel.deleteMany({ organizationId: cafeOrg._id }),
    ]);
    const now = Date.now();
    const day = 86400000;
    const cIngs = await IngredientModel.create([
      { organizationId: cafeOrg._id, name: 'Chikmagalur Arabica Roast', category: 'Beverages', baseUnit: 'kg', defaultUnitCost: 680, minStockLevel: 5, supplier: 'Estate Roasters [Sample]', createdBy: cafeUser._id },
      { organizationId: cafeOrg._id, name: 'Barista Whole Milk', category: 'Dairy', baseUnit: 'liters', defaultUnitCost: 68, minStockLevel: 12, supplier: 'Nandini Dairy [Sample]', createdBy: cafeUser._id },
      { organizationId: cafeOrg._id, name: 'Cultured Croissant Butter', category: 'Bakery', baseUnit: 'kg', defaultUnitCost: 540, minStockLevel: 4, supplier: 'Artisan Dairy [Sample]', createdBy: cafeUser._id },
    ]);
    await InventoryBatchModel.create([
      { organizationId: cafeOrg._id, ingredientId: cIngs[0]._id, batchNumber: 'FKB-COF-01', receivedQuantity: 10, currentQuantity: 7.5, unit: 'kg', unitCost: 680, location: 'Bar Counter', status: 'active', receivedAt: new Date(now - 4 * day), createdBy: cafeUser._id },
      { organizationId: cafeOrg._id, ingredientId: cIngs[1]._id, batchNumber: 'FKB-MLK-01', receivedQuantity: 20, currentQuantity: 9, unit: 'liters', unitCost: 68, location: 'Under-counter Fridge', status: 'active', receivedAt: new Date(now - 1 * day), operatorRecordedDate: new Date(now + 1 * day), dateType: 'expiry', createdBy: cafeUser._id },
    ]);
    await WasteEventModel.create({
      organizationId: cafeOrg._id,
      ingredientId: cIngs[2]._id,
      quantity: 0.8,
      unit: 'kg',
      unitCost: 540,
      estimatedCost: 432,
      reason: 'Preparation Waste',
      notes: 'Pastry trimmings & test bake [Sample]',
      actorId: cafeUser._id,
      recordedAt: new Date(now - 1 * day),
    });
  }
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

  const helpingOrg = await upsertNgoOrg({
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
  const hotelOrg = await OrganizationModel.findOne({ slug: DEMO_HOTEL_SLUG }).exec();
  const cafeOrg = await OrganizationModel.findOne({ slug: DEMO_CAFE_SLUG }).exec();

  if (restOrg) {
    const demoFoodOrgIds = [restOrg._id, ...(hotelOrg ? [hotelOrg._id] : []), ...(cafeOrg ? [cafeOrg._id] : [])];
    const demoNgoIds = [ngoOrg._id, helpingOrg._id];
    const existingListings = await CommunityListingModel.countDocuments({ organizationId: restOrg._id });

    if (forceReset || existingListings === 0) {
      await Promise.all([
        CommunityListingModel.deleteMany({ organizationId: { $in: demoFoodOrgIds } }),
        CommunityRequestModel.deleteMany({ restaurantOrgId: { $in: demoFoodOrgIds } }),
        CommunityDistributionModel.deleteMany({ ngoOrgId: { $in: demoNgoIds } }),
        CommunityNotificationModel.deleteMany({ organizationId: { $in: [...demoFoodOrgIds, ...demoNgoIds] } }),
      ]);

      const now = Date.now();
      const hour = 3600000;

      // 1. Active listing with 0 requests (Waiting for NGO)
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

      // 2. Approved & Scheduled pickup (Paneer Meal Boxes: 20 offered, 15 approved & scheduled)
      const scheduledListing = await CommunityListingModel.create({
        organizationId: restOrg._id,
        organizationName: restOrg.name,
        foodName: 'Paneer Meal Boxes [Sample]',
        foodCategory: 'Cooked Meals',
        description: 'Individually packed paneer butter masala & phulka boxes.',
        quantityAvailable: 20,
        quantityRemaining: 5,
        unit: 'portions',
        estimatedServings: 20,
        preparedAt: new Date(now - 1 * hour),
        availableUntil: new Date(now + 12 * hour),
        pickupLocation: {
          address: '42 Indiranagar 100ft Road, Bengaluru',
          city: 'Bengaluru',
          area: 'Indiranagar',
          coordinates: { lat: 12.9716, lng: 77.6412 },
        },
        storageInfo: 'Hot-held at 65°C',
        contactPerson: 'Chef Aarav [Demo Owner]',
        operatorReviewed: true,
        notifiedNgosCount: 2,
        status: 'partially_allocated',
        publishedAt: new Date(now - 1 * hour),
        createdBy: restOrg.createdBy,
      });

      const scheduledReq = await CommunityRequestModel.create({
        listingId: scheduledListing._id,
        restaurantOrgId: restOrg._id,
        restaurantName: restOrg.name,
        ngoOrgId: ngoOrg._id,
        ngoName: ngoOrg.name,
        ngoVerificationStatus: 'verified',
        foodName: scheduledListing.foodName,
        unit: 'portions',
        requestedQuantity: 15,
        approvedQuantity: 15,
        preferredPickupTime: new Date(now + 2 * hour),
        scheduledPickupTime: new Date(now + 2 * hour),
        pickupInstructions: 'Rear service gate — ask for Meera',
        status: 'pickup_scheduled',
        requestedBy: ngoUser._id,
        respondedBy: restOrg.createdBy,
        respondedAt: new Date(now - 30 * 60000),
        auditTrail: [
          { status: 'requested', actorId: ngoUser._id, actorOrgType: 'ngo', at: new Date(now - 45 * 60000), note: 'Requested 15 portions' },
          { status: 'pickup_scheduled', actorId: restOrg.createdBy, actorOrgType: 'restaurant', at: new Date(now - 30 * 60000), note: 'Approved 15 portions & scheduled pickup' },
        ],
      });

      // 3. Collection in progress (en_route)
      const enRouteListing = await CommunityListingModel.create({
        organizationId: restOrg._id,
        organizationName: restOrg.name,
        foodName: 'Tandoori Roti & Sabzi Packs [Sample]',
        foodCategory: 'Cooked Meals',
        quantityAvailable: 15,
        quantityRemaining: 0,
        unit: 'portions',
        preparedAt: new Date(now - 2 * hour),
        availableUntil: new Date(now + 8 * hour),
        pickupLocation: {
          address: '42 Indiranagar 100ft Road, Bengaluru',
          city: 'Bengaluru',
          area: 'Indiranagar',
          coordinates: { lat: 12.9716, lng: 77.6412 },
        },
        storageInfo: 'Insulated hot box',
        contactPerson: 'Chef Aarav [Demo Owner]',
        operatorReviewed: true,
        notifiedNgosCount: 2,
        status: 'allocated',
        publishedAt: new Date(now - 2 * hour),
        createdBy: restOrg.createdBy,
      });

      await CommunityRequestModel.create({
        listingId: enRouteListing._id,
        restaurantOrgId: restOrg._id,
        restaurantName: restOrg.name,
        ngoOrgId: helpingOrg._id,
        ngoName: helpingOrg.name,
        ngoVerificationStatus: 'verified',
        foodName: enRouteListing.foodName,
        unit: 'portions',
        requestedQuantity: 15,
        approvedQuantity: 15,
        preferredPickupTime: new Date(now + 1 * hour),
        scheduledPickupTime: new Date(now + 1 * hour),
        status: 'en_route',
        requestedBy: helpingUser._id,
        respondedBy: restOrg.createdBy,
        respondedAt: new Date(now - 1 * hour),
        auditTrail: [
          { status: 'requested', actorId: helpingUser._id, actorOrgType: 'ngo', at: new Date(now - 90 * 60000) },
          { status: 'en_route', actorId: helpingUser._id, actorOrgType: 'ngo', at: new Date(now - 15 * 60000), note: 'Driver en route' },
        ],
      });

      // 4. Partially collected + Completed distribution (25 offered/approved, 20 collected, 20 distributed)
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
        collectedQuantity: 20,
        preferredPickupTime: new Date(now - 24 * hour),
        scheduledPickupTime: new Date(now - 24 * hour),
        pickupInstructions: 'Rear kitchen gate',
        status: 'partially_collected',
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
          { status: 'partially_collected', actorId: restOrg.createdBy, actorOrgType: 'restaurant', at: new Date(now - 23 * hour), note: '20 of 25 portions collected & confirmed' },
        ],
      });

      await CommunityDistributionModel.create({
        ngoOrgId: ngoOrg._id,
        requestId: completedReq._id,
        listingId: completedListing._id,
        foodName: completedListing.foodName,
        quantityDistributed: 20,
        unit: 'portions',
        distributedAt: new Date(now - 22 * hour),
        distributionMethod: 'Community Dining Hall [Sample]',
        beneficiaryCount: 20,
        notes: 'Distributed warm evening meals to local community residents [Sample].',
        recordedBy: ngoUser._id,
      });

      // 5. Expired listing on Green Valley Bistro
      await CommunityListingModel.create({
        organizationId: restOrg._id,
        organizationName: restOrg.name,
        foodName: 'Evening Samosa Platter [Sample]',
        foodCategory: 'Bakery',
        quantityAvailable: 12,
        quantityRemaining: 12,
        unit: 'portions',
        preparedAt: new Date(now - 14 * hour),
        availableUntil: new Date(now - 4 * hour),
        pickupLocation: { address: '42 Indiranagar 100ft Road, Bengaluru', city: 'Bengaluru', area: 'Indiranagar' },
        storageInfo: 'Dry warm cabinet',
        contactPerson: 'Chef Aarav [Demo Owner]',
        operatorReviewed: true,
        status: 'expired',
        publishedAt: new Date(now - 13 * hour),
        createdBy: restOrg.createdBy,
      });

      // 6. Sample Hotel: Active listing with incoming request awaiting approval + 1 rejected request
      if (hotelOrg) {
        const hotelListing = await CommunityListingModel.create({
          organizationId: hotelOrg._id,
          organizationName: hotelOrg.name,
          foodName: 'Banquet Rice & Dal Meals [Sample]',
          foodCategory: 'Cooked Meals',
          description: 'Conference lunch surplus ready in sealed chafing containers.',
          quantityAvailable: 40,
          quantityRemaining: 40,
          unit: 'portions',
          preparedAt: new Date(now - 1 * hour),
          availableUntil: new Date(now + 16 * hour),
          pickupLocation: { address: '15 MG Road, Bengaluru', city: 'Bengaluru', area: 'MG Road', coordinates: { lat: 12.9756, lng: 77.6066 } },
          storageInfo: 'Hot-held above 63°C',
          contactPerson: 'Vikram Sethi [Demo Hotel Manager]',
          operatorReviewed: true,
          notifiedNgosCount: 2,
          status: 'published',
          publishedAt: new Date(now - 1 * hour),
          createdBy: hotelOrg.createdBy,
        });

        await CommunityRequestModel.create([
          {
            listingId: hotelListing._id,
            restaurantOrgId: hotelOrg._id,
            restaurantName: hotelOrg.name,
            ngoOrgId: ngoOrg._id,
            ngoName: ngoOrg.name,
            ngoVerificationStatus: 'verified',
            foodName: hotelListing.foodName,
            unit: 'portions',
            requestedQuantity: 20,
            preferredPickupTime: new Date(now + 3 * hour),
            ngoNotes: 'Can arrive at loading bay B with insulated crates.',
            status: 'requested',
            requestedBy: ngoUser._id,
            auditTrail: [{ status: 'requested', actorId: ngoUser._id, actorOrgType: 'ngo', at: new Date(now - 20 * 60000) }],
          },
          {
            listingId: hotelListing._id,
            restaurantOrgId: hotelOrg._id,
            restaurantName: hotelOrg.name,
            ngoOrgId: helpingOrg._id,
            ngoName: helpingOrg.name,
            ngoVerificationStatus: 'verified',
            foodName: hotelListing.foodName,
            unit: 'portions',
            requestedQuantity: 10,
            preferredPickupTime: new Date(now + 4 * hour),
            rejectionReason: 'Earlier pickup slot prioritized for closer kitchen.',
            status: 'rejected',
            requestedBy: helpingUser._id,
            respondedBy: hotelOrg.createdBy,
            respondedAt: new Date(now - 10 * 60000),
            auditTrail: [{ status: 'rejected', actorId: hotelOrg.createdBy, actorOrgType: 'hotel', at: new Date(now - 10 * 60000) }],
          },
        ]);
      }

      // 7. Sample Cafe: Fully collected + distributed listing AND 1 cancelled listing
      if (cafeOrg) {
        const cafeDoneListing = await CommunityListingModel.create({
          organizationId: cafeOrg._id,
          organizationName: cafeOrg.name,
          foodName: 'Breakfast & Bakery Packs [Sample]',
          foodCategory: 'Bakery',
          quantityAvailable: 25,
          quantityRemaining: 0,
          unit: 'packs',
          preparedAt: new Date(now - 30 * hour),
          availableUntil: new Date(now - 20 * hour),
          pickupLocation: { address: '19 Church Street, Bengaluru', city: 'Bengaluru', area: 'Church Street', coordinates: { lat: 12.9746, lng: 77.6042 } },
          storageInfo: 'Food-grade paper boxes',
          contactPerson: 'Divya Menon [Demo Cafe Owner]',
          operatorReviewed: true,
          status: 'completed',
          publishedAt: new Date(now - 29 * hour),
          createdBy: cafeOrg.createdBy,
        });

        const cafeReq = await CommunityRequestModel.create({
          listingId: cafeDoneListing._id,
          restaurantOrgId: cafeOrg._id,
          restaurantName: cafeOrg.name,
          ngoOrgId: helpingOrg._id,
          ngoName: helpingOrg.name,
          ngoVerificationStatus: 'verified',
          foodName: cafeDoneListing.foodName,
          unit: 'packs',
          requestedQuantity: 25,
          approvedQuantity: 25,
          collectedQuantity: 25,
          preferredPickupTime: new Date(now - 24 * hour),
          scheduledPickupTime: new Date(now - 24 * hour),
          status: 'collected',
          restaurantHandoverConfirmed: true,
          restaurantConfirmedBy: cafeOrg.createdBy,
          restaurantConfirmedAt: new Date(now - 23 * hour),
          ngoReceiptConfirmed: true,
          ngoConfirmedBy: helpingUser._id,
          ngoConfirmedAt: new Date(now - 23 * hour),
          requestedBy: helpingUser._id,
          respondedBy: cafeOrg.createdBy,
          respondedAt: new Date(now - 25 * hour),
        });

        await CommunityDistributionModel.create({
          ngoOrgId: helpingOrg._id,
          requestId: cafeReq._id,
          listingId: cafeDoneListing._id,
          foodName: cafeDoneListing.foodName,
          quantityDistributed: 25,
          unit: 'packs',
          distributedAt: new Date(now - 22 * hour),
          distributionMethod: 'Mobile Outreach Van [Sample]',
          beneficiaryCount: 25,
          notes: 'Morning bakery packs distributed [Sample].',
          recordedBy: helpingUser._id,
        });

        await CommunityListingModel.create({
          organizationId: cafeOrg._id,
          organizationName: cafeOrg.name,
          foodName: 'Afternoon Sandwich Trays [Sample]',
          foodCategory: 'Bakery',
          quantityAvailable: 10,
          quantityRemaining: 10,
          unit: 'trays',
          preparedAt: new Date(now - 8 * hour),
          availableUntil: new Date(now + 4 * hour),
          pickupLocation: { address: '19 Church Street, Bengaluru', city: 'Bengaluru', area: 'Church Street' },
          storageInfo: 'Chilled display case',
          contactPerson: 'Divya Menon [Demo Cafe Owner]',
          operatorReviewed: true,
          status: 'cancelled',
          createdBy: cafeOrg.createdBy,
        });
      }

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
          organizationId: ngoOrg._id,
          type: 'PICKUP_SCHEDULED',
          title: `Pickup scheduled: ${scheduledListing.foodName}`,
          message: `${restOrg.name} scheduled pickup for 15 portions.`,
          relatedType: 'CommunityRequest',
          relatedId: scheduledReq._id.toString(),
          isRead: false,
        },
        {
          organizationId: restOrg._id,
          type: 'RECEIPT_CONFIRMED_BY_NGO',
          title: `Handover completed with ${ngoOrg.name}`,
          message: `20 portions of ${completedListing.foodName} collected and confirmed.`,
          relatedType: 'CommunityRequest',
          relatedId: completedReq._id.toString(),
          isRead: false,
        },
      ]);
    } else {
      // Idempotent demo-only timestamp refresh for active sample listings across >18h sessions
      const now = Date.now();
      const hour = 3600000;
      const activeSampleTitles = [
        'Vegetable Pulao & Dal Tadka [Sample]',
        'Paneer Meal Boxes [Sample]',
        'Tandoori Roti & Sabzi Packs [Sample]',
        'Banquet Rice & Dal Meals [Sample]',
      ];

      const staleActives = await CommunityListingModel.find({
        organizationId: { $in: demoFoodOrgIds },
        foodName: { $in: activeSampleTitles },
        status: { $in: ['published', 'partially_allocated', 'allocated', 'expired'] },
      }).exec();

      for (const sampleActive of staleActives) {
        if (sampleActive.availableUntil.getTime() < now + 2 * hour) {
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
  }

  return { ngoUser, ngoOrg };
}

export async function resolveDemoPersona(persona: DemoPersona = 'restaurant_owner') {
  await ensureGreenValleyDemoWorkspace(false);

  const map: Record<DemoPersona, { email: string; orgSlug: string }> = {
    restaurant_owner: { email: DEMO_OWNER_EMAIL, orgSlug: DEMO_ORG_SLUG },
    restaurant_staff: { email: 'staff.demo@freshloop.io', orgSlug: DEMO_ORG_SLUG },
    hotel_manager: { email: DEMO_HOTEL_EMAIL, orgSlug: DEMO_HOTEL_SLUG },
    cafe_owner: { email: DEMO_CAFE_EMAIL, orgSlug: DEMO_CAFE_SLUG },
    ngo_verified: { email: DEMO_NGO_EMAIL, orgSlug: DEMO_NGO_SLUG },
    ngo_pending: { email: DEMO_PENDING_NGO_EMAIL, orgSlug: 'neighbourhood-food-support-demo' },
  };

  const target = map[persona] || map.restaurant_owner;
  const user = await UserModel.findOne({ email: target.email }).exec();
  const org = await OrganizationModel.findOne({ slug: target.orgSlug }).exec();
  if (!user || !org) {
    throw new Error(`Demo persona '${persona}' could not be resolved`);
  }
  return { user, org };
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
