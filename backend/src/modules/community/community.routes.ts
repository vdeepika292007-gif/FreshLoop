import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { CommunityListingModel } from './CommunityListing.model.js';
import { CommunityRequestModel, ACTIVE_COLLECTION_STATUSES } from './CommunityRequest.model.js';
import { CommunityDistributionModel } from './CommunityDistribution.model.js';
import { CommunityNotificationModel, createUniqueNotification } from './CommunityNotification.model.js';
import { matchNgoToListing, computeDistanceKm } from './geoMatch.js';
import { OrganizationModel, VERIFICATION_STATUSES } from '../organizations/Organization.model.js';
import {
  requireAuth,
  requireOrgMember,
  requireOrgType,
  requirePermission,
  requireRole,
  requireVerifiedNgo,
} from '../../middleware/auth.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../middleware/errorHandler.js';
import { getAuthOrgId, getAuthUserId } from '../../utils/orgScope.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';
import { getRouteEstimate, getPublicMapboxToken } from './routingProvider.js';
import { buildDemoTrackingPayload, buildDemoListingMapPreview } from './demoTracking.js';

export const communityRouter = Router();
const inFlightNgoRequests = new Set<string>();

communityRouter.use(requireAuth, requireOrgMember);

const listingInputSchema = z.object({
  foodName: z.string().min(2).trim(),
  foodCategory: z.string().min(2).trim(),
  description: z.string().trim().optional().default(''),
  quantityAvailable: z.number().positive(),
  unit: z.string().min(1).trim(),
  estimatedServings: z.number().int().positive().optional(),
  preparedAt: z.string().or(z.date()),
  availableUntil: z.string().or(z.date()),
  pickupLocation: z.object({
    address: z.string().min(2).trim(),
    city: z.string().min(2).trim(),
    area: z.string().trim().optional().default(''),
    coordinates: z.object({ lat: z.number(), lng: z.number() }).optional(),
  }),
  photoDocumentIds: z.array(z.string()).optional().default([]),
  storageInfo: z.string().min(2).trim(),
  handlingInfo: z.string().trim().optional().default(''),
  collectionInstructions: z.string().trim().optional().default(''),
  contactPerson: z.string().min(2).trim(),
  specialRequirements: z.string().trim().optional().default(''),
  dietaryType: z.enum(['veg', 'non_veg', 'vegan', 'mixed']).optional().default('veg'),
  allergens: z.string().trim().optional().default(''),
  packaging: z.string().trim().optional().default(''),
  qualityNotes: z.string().trim().optional().default(''),
  operatorReviewed: z.boolean().default(false),
  publishNow: z.boolean().default(false),
});

async function notifyMatchingVerifiedNgos(listing: any): Promise<number> {
  const ngos = await OrganizationModel.find({
    organizationType: { $in: ['ngo', 'community_org'] },
    verificationStatus: 'verified',
  })
    .lean()
    .exec();

  let notifiedCount = 0;

  for (const ngo of ngos) {
    const match = matchNgoToListing({
      listingCity: listing.pickupLocation?.city,
      listingArea: listing.pickupLocation?.area,
      listingCategory: listing.foodCategory,
      listingCoords: listing.pickupLocation?.coordinates,
      ngoCity: ngo.location?.city,
      ngoServiceAreas: ngo.location?.serviceAreas,
      ngoRadiusKm: ngo.location?.operatingRadiusKm,
      ngoCoords: ngo.location?.coordinates,
      ngoCategories: ngo.ngoProfile?.acceptedFoodCategories,
    });

    if (match.matches) {
      notifiedCount++;
      await createUniqueNotification({
        organizationId: ngo._id as mongoose.Types.ObjectId,
        type: 'NEW_MATCHING_LISTING',
        title: `New surplus food available: ${listing.foodName}`,
        message: `${listing.organizationName} listed ${listing.quantityAvailable} ${listing.unit} in ${listing.pickupLocation.city}.`,
        relatedType: 'CommunityListing',
        relatedId: listing._id.toString(),
        dedupeKey: `listing:${listing._id.toString()}:ngo:${ngo._id.toString()}`,
      });
    }
  }

  await CommunityListingModel.updateOne(
    { _id: listing._id },
    { $set: { notifiedNgosCount: notifiedCount } }
  ).exec();

  return notifiedCount;
}

// ============================================================================
// RESTAURANT / HOTEL COMMUNITY CONNECT ENDPOINTS
// ============================================================================

communityRouter.get(
  '/restaurant/overview',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const now = new Date();
      await CommunityListingModel.updateMany(
        { organizationId: orgId, status: { $in: ['published', 'partially_allocated'] }, availableUntil: { $lt: now } },
        { $set: { status: 'expired' } }
      ).exec();

      const [listings, requests, verifiedNgoCount] = await Promise.all([
        CommunityListingModel.find({ organizationId: orgId }).sort({ createdAt: -1 }).lean().exec(),
        CommunityRequestModel.find({ restaurantOrgId: orgId }).sort({ createdAt: -1 }).lean().exec(),
        OrganizationModel.countDocuments({
          organizationType: { $in: ['ngo', 'community_org'] },
          verificationStatus: 'verified',
        }),
      ]);

      const listingMap = new Map(listings.map((l) => [l._id.toString(), l]));

      const activeListings = listings.filter((l) => ['published', 'partially_allocated'].includes(l.status));
      const incomingRequests = requests.filter((r) => ['requested', 'under_review'].includes(r.status));
      const pickupScheduled = requests.filter((r) => ['approved', 'pickup_scheduled'].includes(r.status));
      const currentlyBeingCollected = requests.filter((r) =>
        ['ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(r.status)
      );
      const completed = requests.filter((r) => ['collected', 'partially_collected', 'completed'].includes(r.status));
      const totalCollectedQty = Math.round(
        completed.reduce((s, r) => s + (r.collectedQuantity ?? r.approvedQuantity ?? 0), 0) * 100
      ) / 100;

      const liveCollections = requests
        .filter((r) => ACTIVE_COLLECTION_STATUSES.includes(r.status as any))
        .map((r) => {
          const listing = listingMap.get(r.listingId.toString());
          return {
            ...r,
            id: r._id,
            quantityOffered: listing?.quantityAvailable ?? r.requestedQuantity,
            collectionDeadline: listing?.availableUntil ?? null,
            pickupLocation: listing?.pickupLocation ?? null,
          };
        });

      // Build Live Food Collection Tracker cards for EVERY non-terminal published listing
      // (Never hide published listings just because they have 0 NGO requests yet)
      const reqsByListing = new Map<string, any[]>();
      for (const r of requests) {
        const key = r.listingId.toString();
        if (!reqsByListing.has(key)) reqsByListing.set(key, []);
        reqsByListing.get(key)!.push({ ...r, id: r._id });
      }

      const STAGE_META: Record<string, { idx: number; label: string }> = {
        requested: { idx: 3, label: 'NGO Request Received — Awaiting Approval' },
        under_review: { idx: 3, label: 'NGO Request Received — Awaiting Approval' },
        approved: { idx: 4, label: 'Approved — Pickup Scheduling Required' },
        pickup_scheduled: { idx: 5, label: 'Pickup Scheduled' },
        ngo_preparing: { idx: 6, label: 'NGO Preparing for Pickup' },
        en_route: { idx: 7, label: 'NGO En Route' },
        arrived: { idx: 8, label: 'NGO Arrived at Restaurant' },
        handover_in_progress: { idx: 9, label: 'Handover in Progress' },
        collected: { idx: 10, label: 'Collection Completed' },
        partially_collected: { idx: 10, label: 'Partially Collected' },
        completed: { idx: 10, label: 'Collection Completed' },
      };

      const liveTrackerCards = listings
        .filter((l) => {
          const lReqs = reqsByListing.get(l._id.toString()) || [];
          const hasActiveReq = lReqs.some((r) => ACTIVE_COLLECTION_STATUSES.includes(r.status));
          return ['published', 'partially_allocated', 'allocated'].includes(l.status) || hasActiveReq;
        })
        .map((l) => {
          const lReqs = reqsByListing.get(l._id.toString()) || [];
          const activeReqs = lReqs.filter((r) => !['cancelled', 'rejected', 'expired'].includes(r.status));
          const primaryReq = activeReqs[0] || null;

          let trackerStageIndex = 2; // Waiting for NGO Response
          let trackerStatusLabel = 'Waiting for NGO response';
          if (primaryReq && STAGE_META[primaryReq.status]) {
            trackerStageIndex = STAGE_META[primaryReq.status].idx;
            trackerStatusLabel = STAGE_META[primaryReq.status].label;
          }

          const stageTimestamps: Record<number, string | null> = {
            0: l.publishedAt ? new Date(l.publishedAt).toISOString() : new Date(l.createdAt).toISOString(),
            1: (l.notifiedNgosCount ?? 0) > 0 && l.publishedAt ? new Date(l.publishedAt).toISOString() : null,
            2: l.publishedAt ? new Date(l.publishedAt).toISOString() : new Date(l.createdAt).toISOString(),
          };
          if (primaryReq) {
            stageTimestamps[3] = primaryReq.createdAt ? new Date(primaryReq.createdAt).toISOString() : null;
            if (primaryReq.respondedAt && trackerStageIndex >= 4) {
              stageTimestamps[4] = new Date(primaryReq.respondedAt).toISOString();
            }
            for (const ev of primaryReq.auditTrail || []) {
              const meta = STAGE_META[ev.status];
              if (meta && !stageTimestamps[meta.idx]) {
                stageTimestamps[meta.idx] = ev.at ? new Date(ev.at).toISOString() : null;
              }
            }
          }

          return {
            listingId: l._id,
            id: l._id,
            foodName: l.foodName,
            foodCategory: l.foodCategory,
            description: l.description,
            restaurantName: l.organizationName,
            quantityAvailable: l.quantityAvailable,
            quantityRemaining: l.quantityRemaining,
            unit: l.unit,
            photoDocumentIds: l.photoDocumentIds || [],
            notifiedNgosCount: l.notifiedNgosCount ?? 0,
            requestsCount: activeReqs.length,
            requests: activeReqs,
            primaryRequest: primaryReq,
            publishedAt: l.publishedAt || l.createdAt,
            availableUntil: l.availableUntil,
            pickupLocation: l.pickupLocation,
            storageInfo: l.storageInfo,
            contactPerson: l.contactPerson,
            status: l.status,
            trackerStageIndex,
            trackerStatusLabel,
            stageTimestamps,
            latestActivityAt: primaryReq?.updatedAt || l.updatedAt,
          };
        });

      res.json({
        success: true,
        data: {
          activeListingsCount: activeListings.length,
          availableFoodCount: activeListings.length,
          verifiedNgoCount,
          incomingRequestsCount: incomingRequests.length,
          awaitingApprovalCount: incomingRequests.length,
          pickupScheduledCount: pickupScheduled.length,
          scheduledPickupsCount: pickupScheduled.length,
          currentlyBeingCollectedCount: currentlyBeingCollected.length,
          completedCollectionsCount: completed.length,
          totalRecoveredQuantity: totalCollectedQty,
          liveTrackerCards,
          liveCollections,
          recentRequests: requests.slice(0, 5).map((r) => ({ ...r, id: r._id })),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.get(
  '/listings',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const [listings, requests] = await Promise.all([
        CommunityListingModel.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(100).lean().exec(),
        CommunityRequestModel.find({ restaurantOrgId: orgId }).lean().exec(),
      ]);

      const reqsByListing = new Map<string, any[]>();
      for (const r of requests) {
        const key = r.listingId.toString();
        if (!reqsByListing.has(key)) reqsByListing.set(key, []);
        reqsByListing.get(key)!.push(r);
      }

      const deriveOperationalState = (l: any): string => {
        if (l.status === 'draft') return 'Draft';
        if (l.status === 'expired') return 'Expired';
        if (l.status === 'cancelled') return 'Cancelled';
        if (l.status === 'completed') return 'Completed';
        const lReqs = reqsByListing.get(l._id.toString()) || [];
        if (lReqs.some((r) => ['ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(r.status))) {
          return 'Being Collected';
        }
        if (lReqs.some((r) => r.status === 'pickup_scheduled')) return 'Pickup Scheduled';
        if (l.status === 'allocated' || lReqs.some((r) => r.status === 'approved')) return 'Reserved';
        if (lReqs.some((r) => ['requested', 'under_review'].includes(r.status))) return 'Requested';
        return 'Available';
      };

      res.json({
        success: true,
        data: listings.map((l) => ({
          ...l,
          id: l._id,
          operationalState: deriveOperationalState(l),
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.post(
  '/listings',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:publish'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const data = listingInputSchema.parse(req.body);

      if (data.publishNow && !data.operatorReviewed) {
        throw new BadRequestError('Operator review confirmation is required before publishing surplus food.');
      }

      const availableUntil = new Date(data.availableUntil);
      const preparedAt = new Date(data.preparedAt);
      if (availableUntil <= new Date()) {
        throw new BadRequestError('Collection deadline (availableUntil) must be in the future.');
      }

      const status = data.publishNow ? 'published' : 'draft';
      const listing = await CommunityListingModel.create({
        organizationId: orgId,
        organizationName: req.organization!.name,
        foodName: data.foodName,
        foodCategory: data.foodCategory,
        description: data.description,
        quantityAvailable: data.quantityAvailable,
        quantityRemaining: data.quantityAvailable,
        unit: data.unit,
        estimatedServings: data.estimatedServings,
        preparedAt,
        availableUntil,
        pickupLocation: data.pickupLocation,
        photoDocumentIds: data.photoDocumentIds.filter((id) => mongoose.Types.ObjectId.isValid(id)),
        storageInfo: data.storageInfo,
        handlingInfo: data.handlingInfo,
        collectionInstructions: data.collectionInstructions,
        contactPerson: data.contactPerson,
        specialRequirements: data.specialRequirements,
        operatorReviewed: data.operatorReviewed,
        status,
        publishedAt: data.publishNow ? new Date() : undefined,
        createdBy: userId,
      });

      if (data.publishNow) {
        await notifyMatchingVerifiedNgos(listing);
      }

      await logAuditEvent({
        organizationId: orgId,
        actorId: userId,
        action: data.publishNow ? 'COMMUNITY_LISTING_PUBLISHED' : 'COMMUNITY_LISTING_DRAFTED',
        entityType: 'CommunityListing',
        entityId: listing._id.toString(),
        metadata: { foodName: listing.foodName, quantity: listing.quantityAvailable, unit: listing.unit },
      });

      res.status(201).json({ success: true, data: { ...listing.toObject(), id: listing._id } });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.patch(
  '/listings/:id',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:publish'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid listing ID');

      const listing = await CommunityListingModel.findOne({ _id: id, organizationId: orgId }).exec();
      if (!listing) throw new NotFoundError('Listing not found in this organization');

      const body = z
        .object({
          action: z.enum(['publish', 'cancel']).optional(),
          operatorReviewed: z.boolean().optional(),
        })
        .parse(req.body);

      if (body.action === 'publish') {
        if (['completed', 'cancelled'].includes(listing.status)) {
          throw new BadRequestError(`Cannot publish a ${listing.status} listing`);
        }
        if (new Date(listing.availableUntil) <= new Date()) {
          listing.status = 'expired';
          await listing.save();
          throw new BadRequestError('Cannot publish an expired listing; update availableUntil first');
        }
        if (!body.operatorReviewed && !listing.operatorReviewed) {
          throw new BadRequestError('Operator review confirmation is required before publishing.');
        }
        listing.operatorReviewed = true;
        listing.status = 'published';
        listing.publishedAt = new Date();
        await listing.save();
        await notifyMatchingVerifiedNgos(listing);
      } else if (body.action === 'cancel') {
        if (listing.status === 'completed') {
          throw new BadRequestError('Completed listings cannot be cancelled');
        }
        const inProgressCount = await CommunityRequestModel.countDocuments({
          listingId: listing._id,
          status: { $in: ['ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'] },
        });
        if (inProgressCount > 0) {
          throw new ConflictError('Cannot cancel a listing while an NGO collection is actively in progress');
        }

        listing.status = 'cancelled';
        await listing.save();

        const openReqs = await CommunityRequestModel.find({
          listingId: listing._id,
          status: { $in: ['requested', 'under_review', 'approved', 'pickup_scheduled'] },
        }).exec();
        for (const reqDoc of openReqs) {
          reqDoc.status = 'cancelled';
          if (reqDoc.tracking) {
            reqDoc.tracking.isLocationSharingActive = false;
            reqDoc.tracking.stoppedAt = new Date();
            reqDoc.tracking.stopReason = 'Listing cancelled by restaurant';
          }
          reqDoc.auditTrail.push({
            status: 'cancelled',
            actorId: userId,
            actorOrgType: req.organization!.organizationType,
            at: new Date(),
            note: 'Listing cancelled by restaurant',
          });
          await reqDoc.save();
          await createUniqueNotification({
            organizationId: reqDoc.ngoOrgId,
            type: 'LISTING_CANCELLED',
            title: `Listing cancelled: ${listing.foodName}`,
            message: `${listing.organizationName} cancelled this surplus listing.`,
            relatedType: 'CommunityRequest',
            relatedId: reqDoc._id.toString(),
            dedupeKey: `listing-cancelled:${listing._id.toString()}:${reqDoc._id.toString()}`,
          });
        }
      }

      await logAuditEvent({
        organizationId: orgId,
        actorId: userId,
        action: 'COMMUNITY_LISTING_UPDATED',
        entityType: 'CommunityListing',
        entityId: listing._id.toString(),
        metadata: { status: listing.status },
      });

      res.json({ success: true, data: { ...listing.toObject(), id: listing._id } });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.get(
  '/nearby-ngos',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { city, category, search } = req.query as Record<string, string | undefined>;
      const restCoords = req.organization?.location?.coordinates;
      const restCity = city || req.organization?.location?.city || '';

      const filter: Record<string, any> = {
        organizationType: { $in: ['ngo', 'community_org'] },
        verificationStatus: 'verified',
      };
      if (search) {
        filter.$or = [
          { name: { $regex: search, $options: 'i' } },
          { 'location.city': { $regex: search, $options: 'i' } },
          { 'location.serviceAreas': { $regex: search, $options: 'i' } },
        ];
      }

      const ngos = await OrganizationModel.find(filter)
        .select('name organizationType verificationStatus location ngoProfile')
        .lean()
        .exec();

      const results = ngos.map((ngo) => {
        const match = matchNgoToListing({
          listingCity: restCity,
          listingCategory: category,
          listingCoords: restCoords,
          ngoCity: ngo.location?.city,
          ngoServiceAreas: ngo.location?.serviceAreas,
          ngoRadiusKm: ngo.location?.operatingRadiusKm,
          ngoCoords: ngo.location?.coordinates,
          ngoCategories: ngo.ngoProfile?.acceptedFoodCategories,
        });
        return {
          id: ngo._id,
          name: ngo.name,
          verificationStatus: ngo.verificationStatus,
          city: ngo.location?.city || '',
          serviceAreas: ngo.location?.serviceAreas || [],
          operatingRadiusKm: ngo.location?.operatingRadiusKm,
          acceptedFoodCategories: ngo.ngoProfile?.acceptedFoodCategories || [],
          collectionCapacityKg: ngo.ngoProfile?.collectionCapacityKg,
          operatingHours: ngo.ngoProfile?.operatingHours || '',
          pickupAvailability: ngo.ngoProfile?.pickupAvailability || '',
          distanceKm: match.distanceKm,
          matchBasis: match.matchBasis,
          matchesFilter: match.matches,
        };
      });

      res.json({
        success: true,
        data: results,
        locationNotice: restCoords
          ? 'Distances calculated from recorded coordinates.'
          : 'Exact restaurant coordinates not configured; showing city/service-area matches and manual search.',
      });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.get(
  '/restaurant/requests',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const requests = await CommunityRequestModel.find({ restaurantOrgId: orgId })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
        .exec();
      res.json({ success: true, data: requests.map((r) => ({ ...r, id: r._id })) });
    } catch (error) {
      next(error);
    }
  }
);

// Restaurant responds to an NGO request (approve / reject / counter-propose)
communityRouter.patch(
  '/requests/:id/respond',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:manage'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          decision: z.enum(['approve', 'reject']),
          approvedQuantity: z.number().positive().optional(),
          scheduledPickupTime: z.string().optional(),
          pickupInstructions: z.string().trim().optional().default(''),
          rejectionReason: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, restaurantOrgId: orgId }).exec();
      if (!requestDoc) throw new NotFoundError('Request not found in this organization');

      if (!['requested', 'under_review'].includes(requestDoc.status)) {
        throw new BadRequestError(`Request cannot be responded to in '${requestDoc.status}' status`);
      }

      if (body.decision === 'reject') {
        requestDoc.status = 'rejected';
        requestDoc.rejectionReason = body.rejectionReason;
        requestDoc.respondedBy = userId;
        requestDoc.respondedAt = new Date();
        requestDoc.auditTrail.push({
          status: 'rejected',
          actorId: userId,
          actorOrgType: req.organization!.organizationType,
          at: new Date(),
          note: body.rejectionReason || 'Request rejected',
        });
        await requestDoc.save();

        await createUniqueNotification({
          organizationId: requestDoc.ngoOrgId,
          type: 'REQUEST_REJECTED',
          title: `Request declined for ${requestDoc.foodName}`,
          message: body.rejectionReason || `${requestDoc.restaurantName} could not fulfill this request.`,
          relatedType: 'CommunityRequest',
          relatedId: requestDoc._id.toString(),
          dedupeKey: `req-rejected:${requestDoc._id.toString()}`,
        });

        res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
        return;
      }

      // Approve: atomically reserve quantityRemaining on listing to prevent concurrent over-allocation
      // and ensure the listing has not expired or been cancelled.
      const approvedQty = body.approvedQuantity ?? requestDoc.requestedQuantity;
      const now = new Date();
      const listing = await CommunityListingModel.findOneAndUpdate(
        {
          _id: requestDoc.listingId,
          organizationId: orgId,
          status: { $in: ['published', 'partially_allocated'] },
          availableUntil: { $gte: now },
          quantityRemaining: { $gte: approvedQty },
        },
        { $inc: { quantityRemaining: -approvedQty } },
        { new: true }
      ).exec();

      if (!listing) {
        await CommunityListingModel.updateOne(
          { _id: requestDoc.listingId, organizationId: orgId, status: { $in: ['published', 'partially_allocated'] }, availableUntil: { $lt: now } },
          { $set: { status: 'expired' } }
        ).exec();
        throw new ConflictError('Insufficient remaining quantity on listing or listing has expired/been cancelled');
      }

      listing.status = listing.quantityRemaining <= 0 ? 'allocated' : 'partially_allocated';
      await listing.save();

      const scheduledTime = body.scheduledPickupTime ? new Date(body.scheduledPickupTime) : requestDoc.preferredPickupTime;
      requestDoc.approvedQuantity = approvedQty;
      requestDoc.scheduledPickupTime = scheduledTime;
      requestDoc.pickupInstructions = body.pickupInstructions || listing.collectionInstructions;
      requestDoc.status = body.scheduledPickupTime ? 'pickup_scheduled' : 'approved';
      requestDoc.respondedBy = userId;
      requestDoc.respondedAt = new Date();
      requestDoc.auditTrail.push({
        status: requestDoc.status,
        actorId: userId,
        actorOrgType: req.organization!.organizationType,
        at: new Date(),
        note: `Approved ${approvedQty} ${requestDoc.unit}`,
      });
      await requestDoc.save();

      await createUniqueNotification({
        organizationId: requestDoc.ngoOrgId,
        type: 'REQUEST_APPROVED',
        title: `Request approved: ${requestDoc.foodName}`,
        message: `${requestDoc.restaurantName} approved ${approvedQty} ${requestDoc.unit}.`,
        relatedType: 'CommunityRequest',
        relatedId: requestDoc._id.toString(),
        dedupeKey: `req-approved:${requestDoc._id.toString()}`,
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.patch(
  '/requests/:id/schedule',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:manage'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          scheduledPickupTime: z.string(),
          pickupInstructions: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, restaurantOrgId: orgId }).exec();
      if (!requestDoc) throw new NotFoundError('Request not found');
      if (!['approved', 'pickup_scheduled'].includes(requestDoc.status)) {
        throw new BadRequestError('Only approved requests can be scheduled');
      }

      const nextTime = new Date(body.scheduledPickupTime);
      const isSameSchedule =
        requestDoc.status === 'pickup_scheduled' &&
        requestDoc.scheduledPickupTime?.getTime() === nextTime.getTime() &&
        (!body.pickupInstructions || body.pickupInstructions === requestDoc.pickupInstructions);

      requestDoc.scheduledPickupTime = nextTime;
      if (body.pickupInstructions) requestDoc.pickupInstructions = body.pickupInstructions;
      requestDoc.status = 'pickup_scheduled';
      if (!isSameSchedule) {
        requestDoc.auditTrail.push({
          status: 'pickup_scheduled',
          actorId: userId,
          actorOrgType: req.organization!.organizationType,
          at: new Date(),
          note: `Scheduled pickup for ${requestDoc.scheduledPickupTime.toISOString()}`,
        });
      }
      await requestDoc.save();

      await createUniqueNotification({
        organizationId: requestDoc.ngoOrgId,
        type: 'PICKUP_SCHEDULED',
        title: `Pickup scheduled for ${requestDoc.foodName}`,
        message: `Scheduled with ${requestDoc.restaurantName} at ${requestDoc.scheduledPickupTime.toLocaleString()}.`,
        relatedType: 'CommunityRequest',
        relatedId: requestDoc._id.toString(),
        dedupeKey: `pickup-sched:${requestDoc._id.toString()}:${requestDoc.scheduledPickupTime.getTime()}`,
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// Restaurant confirms handover
communityRouter.post(
  '/requests/:id/confirm-handover',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:manage'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          collectedQuantity: z.number().positive(),
        })
        .parse(req.body);

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, restaurantOrgId: orgId }).exec();
      if (!requestDoc) throw new NotFoundError('Request not found');
      if (
        ![
          'approved',
          'pickup_scheduled',
          'ngo_preparing',
          'en_route',
          'arrived',
          'handover_in_progress',
          'collected',
          'partially_collected',
        ].includes(requestDoc.status)
      ) {
        throw new BadRequestError(`Cannot confirm handover in '${requestDoc.status}' status`);
      }
      if (requestDoc.restaurantHandoverConfirmed) {
        res.json({ success: true, alreadyConfirmed: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
        return;
      }

      const approvedQty = requestDoc.approvedQuantity || requestDoc.requestedQuantity;
      if (body.collectedQuantity > approvedQty) {
        throw new BadRequestError('Collected quantity cannot exceed approved quantity');
      }

      requestDoc.restaurantHandoverConfirmed = true;
      requestDoc.restaurantConfirmedBy = userId;
      requestDoc.restaurantConfirmedAt = new Date();
      requestDoc.collectedQuantity = body.collectedQuantity;

      const isPartial = body.collectedQuantity < approvedQty;
      requestDoc.status = isPartial
        ? 'partially_collected'
        : requestDoc.ngoReceiptConfirmed
        ? 'completed'
        : 'collected';

      // Stop live location sharing on handover confirmation
      if (requestDoc.tracking?.isLocationSharingActive) {
        requestDoc.tracking.isLocationSharingActive = false;
        requestDoc.tracking.stoppedAt = new Date();
        requestDoc.tracking.stopReason = 'Handover confirmed by restaurant';
      }
      requestDoc.auditTrail.push({
        status: requestDoc.status,
        actorId: userId,
        actorOrgType: req.organization!.organizationType,
        at: new Date(),
        note: `Restaurant confirmed handover of ${body.collectedQuantity} ${requestDoc.unit}`,
      });
      await requestDoc.save();

      if (isPartial) {
        const diff = approvedQty - body.collectedQuantity;
        const listing = await CommunityListingModel.findOneAndUpdate(
          { _id: requestDoc.listingId, organizationId: orgId },
          { $inc: { quantityRemaining: diff } },
          { new: true }
        ).exec();
        if (listing && listing.status === 'allocated') {
          listing.status = 'partially_allocated';
          await listing.save();
        }
      } else {
        const listing = await CommunityListingModel.findById(requestDoc.listingId).exec();
        if (listing && listing.quantityRemaining <= 0) {
          listing.status = 'completed';
          await listing.save();
        }
      }

      await createUniqueNotification({
        organizationId: requestDoc.ngoOrgId,
        type: 'HANDOVER_CONFIRMED_BY_RESTAURANT',
        title: `Handover confirmed by ${requestDoc.restaurantName}`,
        message: `Recorded ${body.collectedQuantity} ${requestDoc.unit} of ${requestDoc.foodName}. Please confirm receipt.`,
        relatedType: 'CommunityRequest',
        relatedId: requestDoc._id.toString(),
        dedupeKey: `handover-rest:${requestDoc._id.toString()}`,
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.get(
  '/restaurant/impact',
  requireOrgType(['restaurant', 'hotel']),
  requirePermission('community:view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const [listings, allRequests] = await Promise.all([
        CommunityListingModel.find({ organizationId: orgId }).lean().exec(),
        CommunityRequestModel.find({ restaurantOrgId: orgId }).lean().exec(),
      ]);

      const nonDraftListings = listings.filter((l) => l.status !== 'draft');
      const totalPublishedQuantity =
        Math.round(nonDraftListings.reduce((s, l) => s + (l.quantityAvailable || 0), 0) * 100) / 100;
      const totalRequestedQuantity =
        Math.round(allRequests.reduce((s, r) => s + (r.requestedQuantity || 0), 0) * 100) / 100;

      const approvedStatuses = new Set([
        'approved',
        'pickup_scheduled',
        'ngo_preparing',
        'en_route',
        'arrived',
        'handover_in_progress',
        'collected',
        'partially_collected',
        'completed',
      ]);
      const approvedRequests = allRequests.filter((r) => approvedStatuses.has(r.status));
      const totalApprovedQuantity =
        Math.round(approvedRequests.reduce((s, r) => s + (r.approvedQuantity ?? 0), 0) * 100) / 100;

      const completedRequests = allRequests.filter((r) =>
        ['collected', 'partially_collected', 'completed'].includes(r.status)
      );
      const totalCollectedQuantity =
        Math.round(completedRequests.reduce((s, r) => s + (r.collectedQuantity ?? 0), 0) * 100) / 100;
      const partialCollectionsCount = completedRequests.filter((r) => r.status === 'partially_collected').length;
      const fullCollectionsCount = completedRequests.length - partialCollectionsCount;

      const completedRequestIds = completedRequests.map((r) => r._id);
      const distributions =
        completedRequestIds.length > 0
          ? await CommunityDistributionModel.find({ requestId: { $in: completedRequestIds } }).lean().exec()
          : [];
      const totalDistributedQuantity =
        Math.round(distributions.reduce((s, d) => s + (d.quantityDistributed || 0), 0) * 100) / 100;

      const collectionCompletionRatePct =
        totalApprovedQuantity > 0
          ? Math.round((totalCollectedQuantity / totalApprovedQuantity) * 1000) / 10
          : null;

      const participatingNgoIds = new Set(completedRequests.map((r) => r.ngoOrgId.toString()));

      res.json({
        success: true,
        data: {
          totalListingsCount: listings.length,
          completedHandoversCount: completedRequests.length,
          fullCollectionsCount,
          partialCollectionsCount,
          participatingNgosCount: participatingNgoIds.size,
          totalPublishedQuantity,
          totalRequestedQuantity,
          totalApprovedQuantity,
          totalCollectedQuantity,
          totalDistributedQuantity,
          collectionCompletionRatePct,
          note: 'Published, approved, collected, and distributed quantities are tracked separately. Only confirmed handovers count as collected, and only distribution records count as distributed.',
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// NGO / COMMUNITY ORGANISATION PORTAL ENDPOINTS
// ============================================================================

communityRouter.get(
  '/ngo/overview',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:browse'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const now = new Date();
      const [availableCount, requests, unreadNotifications] = await Promise.all([
        CommunityListingModel.countDocuments({
          status: { $in: ['published', 'partially_allocated'] },
          availableUntil: { $gt: now },
          quantityRemaining: { $gt: 0 },
        }),
        CommunityRequestModel.find({ ngoOrgId: orgId }).sort({ createdAt: -1 }).lean().exec(),
        CommunityNotificationModel.countDocuments({ organizationId: orgId, isRead: false }),
      ]);

      const activeCollections = requests.filter((r) =>
        ['approved', 'pickup_scheduled', 'ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(
          r.status
        )
      );

      res.json({
        success: true,
        data: {
          verificationStatus: req.organization!.verificationStatus,
          availableListingsCount: availableCount,
          unreadNotificationsCount: unreadNotifications,
          pendingRequestsCount: requests.filter((r) => ['requested', 'under_review'].includes(r.status)).length,
          approvedRequestsCount: requests.filter((r) => r.status === 'approved').length,
          scheduledPickupsCount: requests.filter((r) => r.status === 'pickup_scheduled').length,
          upcomingPickupsCount: requests.filter((r) => ['approved', 'pickup_scheduled'].includes(r.status)).length,
          activeCollectionsCount: activeCollections.length,
          completedCollectionsCount: requests.filter((r) =>
            ['collected', 'partially_collected', 'completed'].includes(r.status)
          ).length,
          activeCollections: activeCollections.map((r) => ({ ...r, id: r._id })),
          recentRequests: requests.slice(0, 5).map((r) => ({ ...r, id: r._id })),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// Available Food Near You — explicit public projection ONLY (no restaurant inventory/suppliers/analytics)
communityRouter.get(
  '/ngo/available',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:browse'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { city, category, search, maxDistanceKm } = req.query as Record<string, string | undefined>;
      const now = new Date();

      const filter: Record<string, any> = {
        status: { $in: ['published', 'partially_allocated'] },
        availableUntil: { $gt: now },
        quantityRemaining: { $gt: 0 },
      };

      if (city) filter['pickupLocation.city'] = { $regex: city, $options: 'i' };
      if (category) filter.foodCategory = { $regex: category, $options: 'i' };
      if (search) {
        filter.$or = [
          { foodName: { $regex: search, $options: 'i' } },
          { organizationName: { $regex: search, $options: 'i' } },
          { 'pickupLocation.area': { $regex: search, $options: 'i' } },
        ];
      }

      const listings = await CommunityListingModel.find(filter)
        .select(
          'organizationName foodName foodCategory description quantityAvailable quantityRemaining unit estimatedServings preparedAt availableUntil pickupLocation storageInfo handlingInfo collectionInstructions contactPerson specialRequirements status publishedAt'
        )
        .sort({ availableUntil: 1 })
        .limit(100)
        .lean()
        .exec();

      const ngoOrgId = getAuthOrgId(req);
      const listingIds = listings.map((l) => l._id);
      const activeRequests =
        listingIds.length > 0
          ? await CommunityRequestModel.find({
              ngoOrgId,
              listingId: { $in: listingIds },
              status: { $in: ACTIVE_COLLECTION_STATUSES },
            })
              .select('_id listingId status requestedQuantity approvedQuantity scheduledPickupTime createdAt')
              .lean()
              .exec()
          : [];
      const activeRequestByListing = new Map<string, any>();
      for (const ar of activeRequests) {
        activeRequestByListing.set(ar.listingId.toString(), {
          id: ar._id,
          status: ar.status,
          requestedQuantity: ar.requestedQuantity,
          approvedQuantity: ar.approvedQuantity,
          scheduledPickupTime: ar.scheduledPickupTime,
          createdAt: ar.createdAt,
        });
      }

      const ngoCoords = req.organization?.location?.coordinates;
      const maxDist = maxDistanceKm ? Number(maxDistanceKm) : null;

      const mapped = listings
        .map((l) => {
          const match = matchNgoToListing({
            listingCity: l.pickupLocation?.city,
            listingArea: l.pickupLocation?.area,
            listingCategory: l.foodCategory,
            listingCoords: l.pickupLocation?.coordinates,
            ngoCity: req.organization?.location?.city,
            ngoServiceAreas: req.organization?.location?.serviceAreas,
            ngoRadiusKm: req.organization?.location?.operatingRadiusKm,
            ngoCoords,
            ngoCategories: req.organization?.ngoProfile?.acceptedFoodCategories,
          });
          return {
            id: l._id,
            restaurantName: l.organizationName,
            foodName: l.foodName,
            foodCategory: l.foodCategory,
            description: l.description,
            quantityAvailable: l.quantityAvailable,
            quantityRemaining: l.quantityRemaining,
            unit: l.unit,
            estimatedServings: l.estimatedServings,
            preparedAt: l.preparedAt,
            availableUntil: l.availableUntil,
            pickupLocation: l.pickupLocation,
            storageInfo: l.storageInfo,
            handlingInfo: l.handlingInfo,
            collectionInstructions: l.collectionInstructions,
            contactPerson: l.contactPerson,
            specialRequirements: l.specialRequirements,
            status: l.status,
            distanceKm: match.distanceKm,
            matchBasis: match.matchBasis,
            activeRequest: activeRequestByListing.get(l._id.toString()) || null,
          };
        })
        .filter((item) => {
          if (maxDist !== null && item.distanceKm !== null) {
            return item.distanceKm <= maxDist;
          }
          return true;
        });

      res.json({ success: true, data: mapped });
    } catch (error) {
      next(error);
    }
  }
);

// NGO requests food (only verified NGOs!)
communityRouter.post(
  '/ngo/requests',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  requireVerifiedNgo,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const body = z
        .object({
          listingId: z.string(),
          requestedQuantity: z.number().positive(),
          preferredPickupTime: z.string(),
          ngoNotes: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      if (!mongoose.Types.ObjectId.isValid(body.listingId)) {
        throw new BadRequestError('Invalid listing ID');
      }

      const listing = await CommunityListingModel.findById(body.listingId).exec();
      if (!listing) throw new NotFoundError('Listing not found');

      if (!['published', 'partially_allocated'].includes(listing.status)) {
        throw new BadRequestError('This listing is no longer available for requests');
      }
      if (new Date(listing.availableUntil) <= new Date()) {
        listing.status = 'expired';
        await listing.save();
        throw new BadRequestError('This listing has expired');
      }
      if (body.requestedQuantity > listing.quantityRemaining) {
        throw new BadRequestError(`Requested quantity exceeds remaining available (${listing.quantityRemaining} ${listing.unit})`);
      }

      const lockKey = `${listing._id.toString()}:${ngoOrgId.toString()}`;
      if (inFlightNgoRequests.has(lockKey)) {
        throw new ConflictError('A request submission for this listing is already in progress');
      }
      inFlightNgoRequests.add(lockKey);
      let reqDoc;
      try {
        const existingActive = await CommunityRequestModel.findOne({
          listingId: listing._id,
          ngoOrgId,
          status: { $in: ACTIVE_COLLECTION_STATUSES },
        }).exec();
        if (existingActive) {
          throw new ConflictError('Your organization already has an active request for this listing');
        }

        reqDoc = await CommunityRequestModel.create({
          listingId: listing._id,
          restaurantOrgId: listing.organizationId,
          restaurantName: listing.organizationName,
          ngoOrgId,
          ngoName: req.organization!.name,
          ngoVerificationStatus: req.organization!.verificationStatus,
          foodName: listing.foodName,
          unit: listing.unit,
          requestedQuantity: body.requestedQuantity,
          preferredPickupTime: new Date(body.preferredPickupTime),
          ngoNotes: body.ngoNotes,
          status: 'requested',
          requestedBy: userId,
          auditTrail: [
            {
              status: 'requested',
              actorId: userId,
              actorOrgType: req.organization!.organizationType,
              at: new Date(),
              note: `Requested ${body.requestedQuantity} ${listing.unit}`,
            },
          ],
        });
      } finally {
        inFlightNgoRequests.delete(lockKey);
      }

      await createUniqueNotification({
        organizationId: listing.organizationId,
        type: 'NEW_NGO_REQUEST',
        title: `New food request from ${req.organization!.name}`,
        message: `Requested ${body.requestedQuantity} ${listing.unit} of ${listing.foodName}.`,
        relatedType: 'CommunityRequest',
        relatedId: reqDoc._id.toString(),
        dedupeKey: `new-req:${reqDoc._id.toString()}`,
      });

      res.status(201).json({ success: true, data: { ...reqDoc.toObject(), id: reqDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.get(
  '/ngo/requests',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:browse'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const requests = await CommunityRequestModel.find({ ngoOrgId }).sort({ createdAt: -1 }).limit(100).lean().exec();
      res.json({ success: true, data: requests.map((r) => ({ ...r, id: r._id })) });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.patch(
  '/ngo/requests/:id/cancel',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          reason: z.string().trim().optional().default(''),
        })
        .optional()
        .parse(req.body);

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, ngoOrgId }).exec();
      if (!requestDoc) throw new NotFoundError('Request not found in this organization');

      if (!['requested', 'under_review', 'approved', 'pickup_scheduled'].includes(requestDoc.status)) {
        throw new BadRequestError(`Cannot cancel request in '${requestDoc.status}' status`);
      }

      const wasAllocated = ['approved', 'pickup_scheduled', 'ngo_preparing', 'en_route', 'arrived'].includes(
        requestDoc.status
      );
      requestDoc.status = 'cancelled';
      if (requestDoc.tracking?.isLocationSharingActive) {
        requestDoc.tracking.isLocationSharingActive = false;
        requestDoc.tracking.stoppedAt = new Date();
        requestDoc.tracking.stopReason = 'Request cancelled by NGO';
      }
      requestDoc.auditTrail.push({
        status: 'cancelled',
        actorId: userId,
        actorOrgType: req.organization!.organizationType,
        at: new Date(),
        note: body?.reason ? `Cancelled by NGO: ${body.reason}` : 'Cancelled by NGO',
      });
      await requestDoc.save();

      if (wasAllocated && requestDoc.approvedQuantity) {
        const listing = await CommunityListingModel.findByIdAndUpdate(
          requestDoc.listingId,
          { $inc: { quantityRemaining: requestDoc.approvedQuantity } },
          { new: true }
        ).exec();
        if (listing && listing.status === 'allocated') {
          listing.status = 'partially_allocated';
          await listing.save();
        }
      }

      await createUniqueNotification({
        organizationId: requestDoc.restaurantOrgId,
        type: 'REQUEST_CANCELLED',
        title: `Request cancelled by ${requestDoc.ngoName}`,
        message: `${requestDoc.ngoName} cancelled their request for ${requestDoc.foodName}.`,
        relatedType: 'CommunityRequest',
        relatedId: requestDoc._id.toString(),
        dedupeKey: `req-cancelled:${requestDoc._id.toString()}`,
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// NGO confirms receipt
communityRouter.post(
  '/ngo/requests/:id/confirm-receipt',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  requireVerifiedNgo,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z.object({ collectedQuantity: z.number().positive() }).parse(req.body);
      const requestDoc = await CommunityRequestModel.findOne({ _id: id, ngoOrgId }).exec();
      if (!requestDoc) throw new NotFoundError('Request not found in this organization');

      if (
        ![
          'approved',
          'pickup_scheduled',
          'ngo_preparing',
          'en_route',
          'arrived',
          'handover_in_progress',
          'collected',
          'partially_collected',
        ].includes(requestDoc.status)
      ) {
        throw new BadRequestError(`Cannot confirm receipt in '${requestDoc.status}' status`);
      }
      if (requestDoc.ngoReceiptConfirmed) {
        res.json({ success: true, alreadyConfirmed: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
        return;
      }

      const approvedQty = requestDoc.approvedQuantity || requestDoc.requestedQuantity;
      if (body.collectedQuantity > approvedQty) {
        throw new BadRequestError('Collected quantity cannot exceed approved quantity');
      }

      const wasRestConfirmed = Boolean(requestDoc.restaurantHandoverConfirmed);
      const isPartial = body.collectedQuantity < approvedQty;

      requestDoc.ngoReceiptConfirmed = true;
      requestDoc.ngoConfirmedBy = userId;
      requestDoc.ngoConfirmedAt = new Date();
      requestDoc.collectedQuantity = body.collectedQuantity;
      requestDoc.status = isPartial
        ? 'partially_collected'
        : wasRestConfirmed
        ? 'completed'
        : 'collected';

      if (requestDoc.tracking?.isLocationSharingActive) {
        requestDoc.tracking.isLocationSharingActive = false;
        requestDoc.tracking.stoppedAt = new Date();
        requestDoc.tracking.stopReason = 'Receipt confirmed by NGO';
      }
      requestDoc.auditTrail.push({
        status: requestDoc.status,
        actorId: userId,
        actorOrgType: req.organization!.organizationType,
        at: new Date(),
        note: `NGO confirmed receipt of ${body.collectedQuantity} ${requestDoc.unit}`,
      });
      await requestDoc.save();

      if (!wasRestConfirmed) {
        if (isPartial) {
          const diff = approvedQty - body.collectedQuantity;
          const listing = await CommunityListingModel.findByIdAndUpdate(
            requestDoc.listingId,
            { $inc: { quantityRemaining: diff } },
            { new: true }
          ).exec();
          if (listing && listing.status === 'allocated') {
            listing.status = 'partially_allocated';
            await listing.save();
          }
        } else {
          const listing = await CommunityListingModel.findById(requestDoc.listingId).exec();
          if (listing && listing.quantityRemaining <= 0) {
            listing.status = 'completed';
            await listing.save();
          }
        }
      }

      await createUniqueNotification({
        organizationId: requestDoc.restaurantOrgId,
        type: 'RECEIPT_CONFIRMED_BY_NGO',
        title: `Receipt confirmed by ${requestDoc.ngoName}`,
        message: `${requestDoc.ngoName} confirmed collecting ${body.collectedQuantity} ${requestDoc.unit} of ${requestDoc.foodName}.`,
        relatedType: 'CommunityRequest',
        relatedId: requestDoc._id.toString(),
        dedupeKey: `receipt-ngo:${requestDoc._id.toString()}`,
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// Distribution Records
communityRouter.get(
  '/ngo/distributions',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:browse'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const records = await CommunityDistributionModel.find({ ngoOrgId }).sort({ distributedAt: -1 }).limit(100).lean().exec();
      res.json({ success: true, data: records.map((r) => ({ ...r, id: r._id })) });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.post(
  '/ngo/distributions',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:manage'),
  requireVerifiedNgo,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const body = z
        .object({
          requestId: z.string(),
          quantityDistributed: z.number().positive(),
          distributedAt: z.string().optional(),
          distributionMethod: z.string().min(2).trim(),
          beneficiaryCount: z.number().int().positive().optional(),
          notes: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      if (!mongoose.Types.ObjectId.isValid(body.requestId)) throw new BadRequestError('Invalid request ID');
      const requestDoc = await CommunityRequestModel.findOne({ _id: body.requestId, ngoOrgId }).lean().exec();
      if (!requestDoc) throw new NotFoundError('Collection request not found in this organization');
      if (!['collected', 'partially_collected', 'completed'].includes(requestDoc.status)) {
        throw new BadRequestError('Distribution can only be logged for collected food');
      }

      const maxDistributable = requestDoc.collectedQuantity ?? requestDoc.approvedQuantity ?? 0;
      const existingDists = await CommunityDistributionModel.find({ ngoOrgId, requestId: requestDoc._id }).lean().exec();
      const alreadyDistributed = existingDists.reduce((s, d) => s + (d.quantityDistributed || 0), 0);
      if (Math.round((alreadyDistributed + body.quantityDistributed) * 1000) / 1000 > maxDistributable) {
        throw new BadRequestError(
          `Distribution exceeds collected quantity (${alreadyDistributed} already logged of ${maxDistributable} ${requestDoc.unit} collected)`
        );
      }

      const record = await CommunityDistributionModel.create({
        ngoOrgId,
        requestId: requestDoc._id,
        listingId: requestDoc.listingId,
        foodName: requestDoc.foodName,
        quantityDistributed: body.quantityDistributed,
        unit: requestDoc.unit,
        distributedAt: body.distributedAt ? new Date(body.distributedAt) : new Date(),
        distributionMethod: body.distributionMethod,
        beneficiaryCount: body.beneficiaryCount,
        notes: body.notes,
        recordedBy: userId,
      });

      res.status(201).json({ success: true, data: { ...record.toObject(), id: record._id } });
    } catch (error) {
      next(error);
    }
  }
);

// NGO Organisation Profile (cannot self-verify)
communityRouter.get(
  '/ngo/profile',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:browse'),
  async (req: Request, res: Response) => {
    const org = req.organization!;
    res.json({
      success: true,
      data: {
        id: org._id,
        name: org.name,
        organizationType: org.organizationType,
        verificationStatus: org.verificationStatus,
        verificationNotes: org.verificationNotes,
        location: org.location,
        ngoProfile: org.ngoProfile,
      },
    });
  }
);

communityRouter.patch(
  '/ngo/profile',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:manage'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = getAuthOrgId(req);
      const body = z
        .object({
          location: z
            .object({
              address: z.string().trim().optional(),
              city: z.string().trim().optional(),
              serviceAreas: z.array(z.string().trim()).optional(),
              operatingRadiusKm: z.number().min(1).max(500).optional(),
              coordinates: z.object({ lat: z.number(), lng: z.number() }).optional(),
            })
            .optional(),
          ngoProfile: z
            .object({
              contactPerson: z.string().trim().optional(),
              phone: z.string().trim().optional(),
              acceptedFoodCategories: z.array(z.string().trim()).optional(),
              collectionCapacityKg: z.number().min(1).optional(),
              operatingHours: z.string().trim().optional(),
              pickupAvailability: z.string().trim().optional(),
            })
            .optional(),
        })
        .parse(req.body);

      const org = await OrganizationModel.findById(orgId).exec();
      if (!org) throw new NotFoundError('Organization not found');
      if (body.location) {
        for (const [k, v] of Object.entries(body.location)) {
          if (v !== undefined) {
            org.set(`location.${k}`, v);
          }
        }
      }
      if (body.ngoProfile) {
        for (const [k, v] of Object.entries(body.ngoProfile)) {
          if (v !== undefined) {
            org.set(`ngoProfile.${k}`, v);
          }
        }
      }
      await org.save();

      res.json({
        success: true,
        data: {
          id: org._id,
          name: org.name,
          verificationStatus: org.verificationStatus,
          location: org.location,
          ngoProfile: org.ngoProfile,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// LIVE COLLECTION TRACKING & PRIVACY-CONSCIOUS LOCATION SHARING
// Retention policy: Only the latest shared location is stored on the active
// request; sharing stops automatically upon collection completion/cancellation.
// ============================================================================

const LOCATION_STALE_AFTER_MS = 10 * 60 * 1000; // 10 minutes
const LOCATION_EXPIRE_AFTER_MS = 30 * 60 * 1000; // 30 minutes
const LOCATION_THROTTLE_MS = 5 * 1000; // 5 seconds minimum between writes

// Shared collection detail view (only owning restaurant OR owning NGO with permission)
communityRouter.get('/collections/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const orgType = req.organization!.organizationType;
    const requiredPerm = orgType === 'ngo' || orgType === 'community_org' ? 'ngo:browse' : 'community:view';
    const perms = req.membership ? (await import('../../config/permissions.js')).getPermissionsForRole(req.membership.role, orgType) : [];
    if (!perms.includes(requiredPerm as any)) {
      throw new ForbiddenError('You do not have permission to view collection tracking');
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid collection ID');

    let requestDoc = await CommunityRequestModel.findOne({
      _id: id,
      $or: [{ restaurantOrgId: orgId }, { ngoOrgId: orgId }],
    }).exec();

    // Fallback: if caller passed a CommunityListing ID belonging to this org, resolve its primary request
    if (!requestDoc) {
      const listingMatch = await CommunityListingModel.findOne({
        _id: id,
        organizationId: orgId,
      })
        .select('_id')
        .lean()
        .exec();
      if (listingMatch) {
        requestDoc = await CommunityRequestModel.findOne({
          listingId: listingMatch._id,
          restaurantOrgId: orgId,
          status: { $nin: ['cancelled', 'rejected', 'expired'] },
        })
          .sort({ updatedAt: -1 })
          .exec();
      }
    }

    if (!requestDoc) {
      throw new NotFoundError('Collection transaction not found or access denied');
    }

    // Auto-expire stale location-sharing sessions (> 30 mins without update)
    const nowMs = Date.now();
    let locationFreshness: 'fresh' | 'stale' | 'expired' | 'inactive' = 'inactive';
    if (requestDoc.tracking?.isLocationSharingActive && requestDoc.tracking.latestLocation?.updatedAt) {
      const ageMs = nowMs - new Date(requestDoc.tracking.latestLocation.updatedAt).getTime();
      if (ageMs > LOCATION_EXPIRE_AFTER_MS) {
        requestDoc.tracking.isLocationSharingActive = false;
        requestDoc.tracking.stoppedAt = new Date();
        requestDoc.tracking.stopReason = 'Location session expired due to inactivity';
        await requestDoc.save();
        locationFreshness = 'expired';
      } else if (ageMs > LOCATION_STALE_AFTER_MS) {
        locationFreshness = 'stale';
      } else {
        locationFreshness = 'fresh';
      }
    }

    const [listing, ngoOrg, restaurantOrg] = await Promise.all([
      CommunityListingModel.findById(requestDoc.listingId)
        .select('quantityAvailable quantityRemaining availableUntil pickupLocation storageInfo collectionInstructions contactPerson')
        .lean()
        .exec(),
      OrganizationModel.findById(requestDoc.ngoOrgId)
        .select('name slug location.city location.address location.coordinates')
        .lean()
        .exec(),
      OrganizationModel.findById(requestDoc.restaurantOrgId)
        .select('name slug')
        .lean()
        .exec(),
    ]);

    const obj = requestDoc.toObject();
    const demoTracking = buildDemoTrackingPayload({
      restaurantOrg,
      ngoOrg,
      restaurantName: requestDoc.restaurantName,
      ngoName: requestDoc.ngoName,
      pickupAddress: [
        listing?.pickupLocation?.address,
        listing?.pickupLocation?.area,
        listing?.pickupLocation?.city,
      ]
        .filter(Boolean)
        .join(', '),
      status: requestDoc.status,
      isRealGpsActive: Boolean(obj.tracking?.isLocationSharingActive),
    });

    const restCoords =
      listing?.pickupLocation?.coordinates ??
      (demoTracking?.enabled ? demoTracking.restaurantCoords : undefined);
    const ngoCoords = obj.tracking?.isLocationSharingActive
      ? obj.tracking?.latestLocation
      : demoTracking?.enabled
      ? demoTracking.ngoStartCoords
      : undefined;
    const routeInfo =
      restCoords &&
      ngoCoords &&
      typeof restCoords.lat === 'number' &&
      typeof restCoords.lng === 'number' &&
      typeof ngoCoords.lat === 'number' &&
      typeof ngoCoords.lng === 'number'
        ? await getRouteEstimate(
            { lat: ngoCoords.lat, lng: ngoCoords.lng },
            { lat: restCoords.lat, lng: restCoords.lng }
          )
        : null;

    res.json({
      success: true,
      data: {
        ...obj,
        id: obj._id,
        locationFreshness,
        routeInfo,
        mapboxPublicToken: getPublicMapboxToken(),
        demoTracking,
        ngoDestination: ngoOrg?.location
          ? {
              city: ngoOrg.location.city,
              address: ngoOrg.location.address,
              coordinates: ngoOrg.location.coordinates,
            }
          : null,
        listing: listing
          ? {
              id: listing._id,
              quantityAvailable: listing.quantityAvailable,
              quantityRemaining: listing.quantityRemaining,
              availableUntil: listing.availableUntil,
              pickupLocation: listing.pickupLocation,
              storageInfo: listing.storageInfo,
              collectionInstructions: listing.collectionInstructions,
              contactPerson: listing.contactPerson,
            }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
});

// NGO updates collection stage (preparing -> en_route -> arrived -> handover_in_progress)
communityRouter.patch(
  '/ngo/requests/:id/stage',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  requireVerifiedNgo,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          stage: z.enum(['ngo_preparing', 'en_route', 'arrived', 'handover_in_progress']),
          note: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, ngoOrgId }).exec();
      if (!requestDoc) throw new NotFoundError('Collection request not found in this organization');

      const STAGE_ORDER = [
        'approved',
        'pickup_scheduled',
        'ngo_preparing',
        'en_route',
        'arrived',
        'handover_in_progress',
      ] as const;

      if (
        !STAGE_ORDER.includes(requestDoc.status as (typeof STAGE_ORDER)[number])
      ) {
        throw new BadRequestError(`Cannot update stage when collection is '${requestDoc.status}'`);
      }

      if (requestDoc.status === body.stage) {
        res.json({
          success: true,
          duplicateIgnored: true,
          data: { ...requestDoc.toObject(), id: requestDoc._id },
        });
        return;
      }

      const currentStagePos = STAGE_ORDER.indexOf(requestDoc.status as (typeof STAGE_ORDER)[number]);
      const nextStagePos = STAGE_ORDER.indexOf(body.stage);
      if (nextStagePos < currentStagePos) {
        throw new BadRequestError(
          `Cannot move collection stage backwards from '${requestDoc.status}' to '${body.stage}'`
        );
      }

      requestDoc.status = body.stage;
      requestDoc.auditTrail.push({
        status: body.stage,
        actorId: userId,
        actorOrgType: req.organization!.organizationType,
        at: new Date(),
        note: body.note || `NGO updated status to ${body.stage.replace(/_/g, ' ')}`,
      });
      await requestDoc.save();

      await createUniqueNotification({
        organizationId: requestDoc.restaurantOrgId,
        type: 'COLLECTION_STAGE_UPDATED',
        title: `${requestDoc.ngoName}: ${body.stage.replace(/_/g, ' ')}`,
        message: `${requestDoc.foodName} pickup status updated by ${requestDoc.ngoName}.`,
        relatedType: 'CommunityRequest',
        relatedId: requestDoc._id.toString(),
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// NGO shares live location (explicit permission required; active pickups only; stores latest only)
communityRouter.post(
  '/ngo/requests/:id/location',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  requireVerifiedNgo,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
          accuracyMeters: z.number().min(0).optional(),
          permissionState: z.enum(['granted', 'denied', 'unavailable']).optional().default('granted'),
        })
        .parse(req.body);

      if (body.lat === 0 && body.lng === 0) {
        throw new BadRequestError('Invalid GPS coordinates (0, 0)');
      }
      if (body.accuracyMeters !== undefined && body.accuracyMeters > 5000) {
        throw new BadRequestError('Location accuracy is too low (> 5 km); please use manual stage updates');
      }

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, ngoOrgId }).exec();
      if (!requestDoc) throw new NotFoundError('Collection request not found in this organization');

      if (
        !['approved', 'pickup_scheduled', 'ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(
          requestDoc.status
        )
      ) {
        throw new BadRequestError(`Location sharing is closed because collection status is '${requestDoc.status}'`);
      }

      // Throttle duplicate/excessive location writes within 5 seconds if position barely changed
      const prevLoc = requestDoc.tracking?.latestLocation;
      if (requestDoc.tracking?.isLocationSharingActive && prevLoc?.updatedAt) {
        const elapsed = Date.now() - new Date(prevLoc.updatedAt).getTime();
        const movedKm = computeDistanceKm({ lat: body.lat, lng: body.lng }, { lat: prevLoc.lat, lng: prevLoc.lng }) ?? 0;
        if (elapsed < LOCATION_THROTTLE_MS && movedKm < 0.01) {
          res.json({ success: true, throttled: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
          return;
        }
      }

      const wasActive = Boolean(requestDoc.tracking?.isLocationSharingActive);
      const listing = await CommunityListingModel.findById(requestDoc.listingId).select('pickupLocation').lean().exec();
      const distanceKm = computeDistanceKm(
        { lat: body.lat, lng: body.lng },
        listing?.pickupLocation?.coordinates
      );

      requestDoc.tracking = {
        isLocationSharingActive: true,
        locationPermissionState: body.permissionState,
        latestLocation: {
          lat: body.lat,
          lng: body.lng,
          accuracyMeters: body.accuracyMeters,
          updatedAt: new Date(),
        },
        distanceToRestaurantKm: distanceKm,
      };
      await requestDoc.save();

      if (!wasActive) {
        await logAuditEvent({
          organizationId: ngoOrgId,
          actorId: userId,
          action: 'LOCATION_SHARING_STARTED',
          entityType: 'CommunityRequest',
          entityId: requestDoc._id.toString(),
          metadata: { permissionState: body.permissionState },
        });
        await createUniqueNotification({
          organizationId: requestDoc.restaurantOrgId,
          type: 'LOCATION_SHARING_STARTED',
          title: `${requestDoc.ngoName} started live location sharing`,
          message: `Live pickup location is now active for ${requestDoc.foodName}.`,
          relatedType: 'CommunityRequest',
          relatedId: requestDoc._id.toString(),
          dedupeKey: `loc-start:${requestDoc._id.toString()}:${Math.floor(Date.now() / 60000)}`,
        });
      }

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// NGO records denied/unavailable GPS permission state without fabricating coordinates
communityRouter.post(
  '/ngo/requests/:id/location/state',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const body = z
        .object({
          permissionState: z.enum(['denied', 'unavailable']),
        })
        .parse(req.body);

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, ngoOrgId }).exec();
      if (!requestDoc) throw new NotFoundError('Collection request not found in this organization');

      if (!requestDoc.tracking) {
        requestDoc.tracking = {
          isLocationSharingActive: false,
          locationPermissionState: body.permissionState,
          stoppedAt: new Date(),
          stopReason:
            body.permissionState === 'denied'
              ? 'Browser location permission denied'
              : 'Device GPS unavailable',
        };
      } else {
        requestDoc.tracking.isLocationSharingActive = false;
        requestDoc.tracking.locationPermissionState = body.permissionState;
        requestDoc.tracking.stoppedAt = new Date();
        requestDoc.tracking.stopReason =
          body.permissionState === 'denied'
            ? 'Browser location permission denied'
            : 'Device GPS unavailable';
      }
      await requestDoc.save();

      await logAuditEvent({
        organizationId: ngoOrgId,
        actorId: userId,
        action:
          body.permissionState === 'denied' ? 'LOCATION_PERMISSION_DENIED' : 'LOCATION_UNAVAILABLE',
        entityType: 'CommunityRequest',
        entityId: requestDoc._id.toString(),
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// NGO manually stops location sharing
communityRouter.post(
  '/ngo/requests/:id/location/stop',
  requireOrgType(['ngo', 'community_org']),
  requirePermission('ngo:request'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ngoOrgId = getAuthOrgId(req);
      const userId = getAuthUserId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid request ID');

      const requestDoc = await CommunityRequestModel.findOne({ _id: id, ngoOrgId }).exec();
      if (!requestDoc) throw new NotFoundError('Collection request not found in this organization');

      if (!requestDoc.tracking) {
        requestDoc.tracking = {
          isLocationSharingActive: false,
          locationPermissionState: 'not_requested',
          stoppedAt: new Date(),
          stopReason: 'Stopped manually by NGO',
        };
      } else {
        requestDoc.tracking.isLocationSharingActive = false;
        requestDoc.tracking.stoppedAt = new Date();
        requestDoc.tracking.stopReason = 'Stopped manually by NGO';
      }
      await requestDoc.save();

      await logAuditEvent({
        organizationId: ngoOrgId,
        actorId: userId,
        action: 'LOCATION_SHARING_STOPPED',
        entityType: 'CommunityRequest',
        entityId: requestDoc._id.toString(),
        metadata: { reason: 'manual_stop' },
      });

      res.json({ success: true, data: { ...requestDoc.toObject(), id: requestDoc._id } });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// SHARED NOTIFICATIONS & ADMIN NGO VERIFICATION
// ============================================================================

communityRouter.get('/notifications', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const items = await CommunityNotificationModel.find({ organizationId: orgId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();
    res.json({
      success: true,
      data: items.map((n) => ({ ...n, id: n._id })),
      unreadCount: items.filter((n) => !n.isRead).length,
    });
  } catch (error) {
    next(error);
  }
});

communityRouter.patch('/notifications/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new BadRequestError('Invalid notification ID');
    const updated = await CommunityNotificationModel.findOneAndUpdate(
      { _id: id, organizationId: orgId },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    ).exec();
    if (!updated) throw new NotFoundError('Notification not found');
    res.json({ success: true, data: { ...updated.toObject(), id: updated._id } });
  } catch (error) {
    next(error);
  }
});

communityRouter.post('/notifications/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getAuthOrgId(req);
    await CommunityNotificationModel.updateMany(
      { organizationId: orgId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    ).exec();
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    next(error);
  }
});

// Admin NGO Verification (NGOs cannot verify themselves)
communityRouter.get(
  '/admin/ngos',
  requireOrgType(['restaurant', 'hotel']),
  requireRole(['owner', 'admin']),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const ngos = await OrganizationModel.find({ organizationType: { $in: ['ngo', 'community_org'] } })
        .select('name organizationType verificationStatus verificationNotes location ngoProfile createdAt')
        .sort({ createdAt: -1 })
        .lean()
        .exec();
      res.json({ success: true, data: ngos.map((n) => ({ ...n, id: n._id })) });
    } catch (error) {
      next(error);
    }
  }
);

communityRouter.patch(
  '/admin/ngos/:ngoOrgId/verify',
  requireOrgType(['restaurant', 'hotel']),
  requireRole(['owner', 'admin']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = getAuthUserId(req);
      const { ngoOrgId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(ngoOrgId)) throw new BadRequestError('Invalid NGO organization ID');

      const body = z
        .object({
          verificationStatus: z.enum(VERIFICATION_STATUSES),
          verificationNotes: z.string().trim().optional().default(''),
        })
        .parse(req.body);

      const ngo = await OrganizationModel.findOne({
        _id: ngoOrgId,
        organizationType: { $in: ['ngo', 'community_org'] },
      }).exec();

      if (!ngo) throw new NotFoundError('NGO organization not found');
      if (ngo._id.toString() === req.organization!._id.toString()) {
        throw new ForbiddenError('Organizations cannot verify themselves');
      }

      ngo.verificationStatus = body.verificationStatus;
      ngo.verificationNotes = body.verificationNotes;
      ngo.verifiedBy = userId;
      ngo.verifiedAt = new Date();
      await ngo.save();

      await createUniqueNotification({
        organizationId: ngo._id as mongoose.Types.ObjectId,
        type: 'VERIFICATION_STATUS_UPDATED',
        title: `Verification status updated: ${body.verificationStatus.replace(/_/g, ' ')}`,
        message: body.verificationNotes || `Your organization status is now ${body.verificationStatus}.`,
        relatedType: 'Organization',
        relatedId: ngo._id.toString(),
      });

      await logAuditEvent({
        organizationId: req.organization!._id,
        actorId: userId,
        action: 'NGO_VERIFICATION_UPDATED',
        entityType: 'Organization',
        entityId: ngo._id.toString(),
        metadata: {
          ngoName: ngo.name,
          verificationStatus: body.verificationStatus,
          verificationNotes: body.verificationNotes,
        },
      });

      res.json({
        success: true,
        data: {
          id: ngo._id,
          name: ngo.name,
          verificationStatus: ngo.verificationStatus,
          verificationNotes: ngo.verificationNotes,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// Instant Demo Mapbox Preview for any demo listing (no NGO/restaurant approval wait required)
communityRouter.get('/demo-map-preview/:listingId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { listingId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(listingId)) {
      throw new BadRequestError('Invalid listing ID');
    }
    const listing = await CommunityListingModel.findById(listingId).lean().exec();
    if (!listing) {
      throw new NotFoundError('Listing not found');
    }
    const restaurantOrg = await OrganizationModel.findById(listing.organizationId)
      .select('name slug')
      .lean()
      .exec();

    const demoTracking = buildDemoListingMapPreview({
      restaurantOrg,
      restaurantName: restaurantOrg?.name || 'Sample Kitchen',
      pickupAddress: [
        listing.pickupLocation?.address,
        listing.pickupLocation?.area,
        listing.pickupLocation?.city,
      ]
        .filter(Boolean)
        .join(', '),
    });

    if (!demoTracking) {
      throw new ForbiddenError('Instant map preview is only available for sample/demo listings');
    }

    const restCoords = listing.pickupLocation?.coordinates ?? demoTracking.restaurantCoords;
    const ngoCoords = demoTracking.ngoStartCoords;
    const routeInfo = await getRouteEstimate(
      { lat: ngoCoords.lat, lng: ngoCoords.lng },
      { lat: restCoords.lat, lng: restCoords.lng }
    );

    res.json({
      success: true,
      data: {
        listingId: listing._id,
        foodName: listing.foodName,
        restaurantName: demoTracking.restaurantName,
        ngoName: demoTracking.ngoName,
        pickupLocation: listing.pickupLocation,
        demoTracking,
        routeInfo,
        mapboxPublicToken: getPublicMapboxToken(),
      },
    });
  } catch (error) {
    next(error);
  }
});
