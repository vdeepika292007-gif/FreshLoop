import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import axios from 'axios';
import { env } from '../../config/env.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { CommunityListingModel } from '../community/CommunityListing.model.js';
import { CommunityRequestModel } from '../community/CommunityRequest.model.js';
import { OrganizationModel } from '../organizations/Organization.model.js';
import { MembershipModel } from '../organizations/Membership.model.js';
import { BranchModel } from '../branches/Branch.model.js';
import { SupplierModel } from '../suppliers/Supplier.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { ReceivingCheckModel } from '../receiving/ReceivingCheck.model.js';
import { SpotCountModel } from '../spot-counts/SpotCount.model.js';
import { DayCloseModel } from '../day-closes/DayClose.model.js';
import { TemperatureLogModel, HoldTimerModel } from '../safety/SafetyModels.js';
import { requireAuth, requireOrgMember } from '../../middleware/auth.js';
import { BadRequestError } from '../../middleware/errorHandler.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth, requireOrgMember);

dashboardRouter.get('/metrics', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const reminderLeadDays = req.organization?.settings?.reminderLeadDays || 3;
    const tz = req.organization?.timezone || 'Asia/Kolkata';

    // Branch awareness
    const branches = await BranchModel.find({ organizationId: orgId })
      .sort({ isDefault: -1, name: 1 })
      .select('name isDefault')
      .lean()
      .exec();

    let selectedBranch: { id: string; name: string } | null = null;
    const rawBranchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : '';
    if (rawBranchId && rawBranchId !== 'all') {
      if (!mongoose.Types.ObjectId.isValid(rawBranchId)) {
        throw new BadRequestError('Invalid branchId format');
      }
      const matched = branches.find((b) => b._id.toString() === rawBranchId);
      if (!matched) {
        throw new BadRequestError('Branch not found in this organization');
      }
      selectedBranch = { id: matched._id.toString(), name: matched.name };
    }

    const branchMatch = selectedBranch
      ? { branchId: new mongoose.Types.ObjectId(selectedBranch.id) }
      : {};

    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const fourteenDaysAgo = new Date(now);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 3600000);

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
    const monthStartStr = `${todayStr.slice(0, 7)}-01`;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 1. Total Active Batches
    const activeBatchesCount = await InventoryBatchModel.countDocuments({
      organizationId: orgId,
      ...branchMatch,
      status: 'active',
    });

    // 2. Total Ingredients
    const totalIngredientsCount = await IngredientModel.countDocuments({
      organizationId: orgId,
      archivedAt: null,
    });

    // 3. Review Queue Count
    const batchesWithDates = await InventoryBatchModel.find({
      organizationId: orgId,
      ...branchMatch,
      status: 'active',
      operatorRecordedDate: { $ne: null },
    })
      .select('operatorRecordedDate')
      .lean()
      .exec();

    let reviewQueueCount = 0;
    for (const b of batchesWithDates) {
      if (!b.operatorRecordedDate) continue;
      const d = new Date(b.operatorRecordedDate);
      d.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= reminderLeadDays) {
        reviewQueueCount++;
      }
    }

    // 4. Waste Breakdown by Reason in last 30 days + Weekly Waste KPI
    const [wasteByReasonAgg, weeklyWasteAgg, prevWeekWasteAgg] = await Promise.all([
      WasteEventModel.aggregate([
        {
          $match: {
            organizationId: orgId,
            ...branchMatch,
            recordedAt: { $gte: thirtyDaysAgo },
          },
        },
        {
          $group: {
            _id: '$reason',
            totalQuantity: { $sum: '$quantity' },
            totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalQuantity: -1 } },
      ]),
      WasteEventModel.aggregate([
        {
          $match: {
            organizationId: orgId,
            ...branchMatch,
            recordedAt: { $gte: sevenDaysAgo },
          },
        },
        {
          $group: {
            _id: null,
            totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
            count: { $sum: 1 },
          },
        },
      ]),
      WasteEventModel.aggregate([
        {
          $match: {
            organizationId: orgId,
            ...branchMatch,
            recordedAt: { $gte: fourteenDaysAgo, $lt: sevenDaysAgo },
          },
        },
        {
          $group: {
            _id: null,
            totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const wasteByReason = wasteByReasonAgg.map((w) => ({
      reason: w._id,
      totalQuantity: Math.round(w.totalQuantity * 100) / 100,
      totalCost: Math.round((w.totalCost || 0) * 100) / 100,
      count: w.count,
    }));

    const totalWasteCost30d = Math.round(
      wasteByReason.reduce((sum, w) => sum + (w.totalCost || 0), 0) * 100
    ) / 100;

    // 5. Total Waste in Last 30 Days Grouped by Unit
    const wasteByUnitAgg = await WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          recordedAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: '$unit',
          totalQuantity: { $sum: '$quantity' },
          count: { $sum: 1 },
        },
      },
    ]);

    const wasteByUnit = wasteByUnitAgg.map((u) => ({
      unit: u._id,
      quantity: Math.round(u.totalQuantity * 100) / 100,
      count: u.count,
    }));

    // 6. Recent Movements (last 5)
    const recentMovements = await StockMovementModel.find({ organizationId: orgId, ...branchMatch })
      .populate('ingredientId', 'name baseUnit')
      .populate('batchId', 'batchNumber')
      .populate('actorId', 'name')
      .sort({ occurredAt: -1 })
      .limit(6)
      .lean()
      .exec();

    // 7. Recent Waste Incidents (last 5)
    const recentWasteEvents = await WasteEventModel.find({ organizationId: orgId, ...branchMatch })
      .populate('ingredientId', 'name')
      .populate('batchId', 'batchNumber')
      .sort({ recordedAt: -1 })
      .limit(5)
      .lean()
      .exec();

    // 8. Movement totals by type in last 30 days
    const movementCountsByType = await StockMovementModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          occurredAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
        },
      },
    ]);

    const movementsByType: Record<string, number> = {
      receive: 0,
      use: 0,
      adjust: 0,
      waste: 0,
    };
    movementCountsByType.forEach((m) => {
      movementsByType[m._id] = m.count;
    });

    // 9. Total Inventory Valuation & Low-Stock Items
    const activeBatchesFull = await InventoryBatchModel.find({
      organizationId: orgId,
      ...branchMatch,
      status: 'active',
    })
      .populate('ingredientId', 'name category baseUnit defaultUnitCost minStockLevel supplier')
      .lean()
      .exec();

    let totalInventoryValue = 0;
    const stockOnHandByIng = new Map<string, number>();

    for (const b of activeBatchesFull) {
      const ing = b.ingredientId as any;
      const effectiveCost = (b.unitCost && b.unitCost > 0) ? b.unitCost : (ing?.defaultUnitCost || 0);
      totalInventoryValue += (b.currentQuantity || 0) * effectiveCost;
      if (ing?._id) {
        const key = ing._id.toString();
        stockOnHandByIng.set(key, (stockOnHandByIng.get(key) || 0) + (b.currentQuantity || 0));
      }
    }
    totalInventoryValue = Math.round(totalInventoryValue * 100) / 100;

    const trackedForLowStock = await IngredientModel.find({
      organizationId: orgId,
      archivedAt: null,
      minStockLevel: { $gt: 0 },
    })
      .lean()
      .exec();

    const lowStockItems: any[] = [];
    for (const ing of trackedForLowStock) {
      const onHand = Math.round((stockOnHandByIng.get(ing._id.toString()) || 0) * 100) / 100;
      const minLevel = ing.minStockLevel || 0;
      if (onHand <= minLevel) {
        lowStockItems.push({
          ingredientId: ing._id,
          name: ing.name,
          category: ing.category,
          unit: ing.baseUnit,
          supplier: ing.supplier || '',
          currentOnHand: onHand,
          minStockLevel: minLevel,
          status: onHand <= 0 ? 'out_of_stock' : 'low_stock',
        });
      }
    }

    // Check AI / Gemini configuration status (booleans only, never exposes secrets)
    let geminiConfigured =
      Boolean(process.env.GEMINI_API_KEY?.trim()) &&
      (process.env.ENABLE_LLM_OCR || 'false').toLowerCase() === 'true';
    let flaskReachable = false;
    if (env.NODE_ENV !== 'test') {
      try {
        const healthRes = await axios.get(`${env.AI_SERVICE_URL}/health`, { timeout: 800 });
        flaskReachable = healthRes.status === 200;
        if (typeof healthRes.data?.geminiConfigured === 'boolean') {
          geminiConfigured = geminiConfigured || healthRes.data.geminiConfigured;
        }
      } catch {
        flaskReachable = false;
      }
    }

    // Community Connect Pillar Summary + Operational Attention & Setup Metrics (real DB records)
    const [
      ccListings,
      ccRequests,
      verifiedNgoCount,
      recentPurchasesCount,
      openReceivingDiscrepancies,
      submittedSpotCounts,
      daysClosedThisMonth,
      todayDayClose,
      recentTempBreaches,
      overdueHoldTimers,
      suppliersCount,
      teamCount,
    ] = await Promise.all([
      CommunityListingModel.find({ organizationId: orgId, ...branchMatch }).lean().exec(),
      CommunityRequestModel.find({ restaurantOrgId: orgId }).lean().exec(),
      OrganizationModel.countDocuments({
        organizationType: { $in: ['ngo', 'community_org'] },
        verificationStatus: 'verified',
      }),
      PurchaseModel.countDocuments({ organizationId: orgId, ...branchMatch, invoiceDate: { $gte: thirtyDaysAgo } }),
      ReceivingCheckModel.countDocuments({
        organizationId: orgId,
        ...branchMatch,
        hasDiscrepancy: true,
        resolutionStatus: { $in: ['open', 'credit_requested'] },
      }),
      SpotCountModel.countDocuments({
        organizationId: orgId,
        ...branchMatch,
        status: 'submitted',
      }),
      DayCloseModel.countDocuments({
        organizationId: orgId,
        ...branchMatch,
        status: 'submitted',
        closeDate: { $gte: monthStartStr, $lte: todayStr },
      }),
      DayCloseModel.findOne({
        organizationId: orgId,
        ...branchMatch,
        closeDate: todayStr,
      })
        .select('status')
        .lean()
        .exec(),
      TemperatureLogModel.countDocuments({
        organizationId: orgId,
        ...branchMatch,
        isBreach: true,
        recordedAt: { $gte: twentyFourHoursAgo },
      }),
      HoldTimerModel.countDocuments({
        organizationId: orgId,
        ...branchMatch,
        status: 'active',
        expiresAt: { $lt: now },
      }),
      SupplierModel.countDocuments({ organizationId: orgId }),
      MembershipModel.countDocuments({ organizationId: orgId, status: 'active' }),
    ]);

    const ccActiveListings = ccListings.filter((l) => ['published', 'partially_allocated'].includes(l.status));
    const ccIncomingRequests = ccRequests.filter((r) => ['requested', 'under_review'].includes(r.status));
    const ccAwaitingPickup = ccRequests.filter((r) => ['approved', 'pickup_scheduled'].includes(r.status));
    const ccActivePickups = ccRequests.filter((r) =>
      ['ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(r.status)
    );
    const ccCompleted = ccRequests.filter((r) => ['collected', 'partially_collected', 'completed'].includes(r.status));
    const ccTotalRecovered =
      Math.round(ccCompleted.reduce((s, r) => s + (r.collectedQuantity ?? r.approvedQuantity ?? 0), 0) * 100) / 100;

    const dayCloseTodayStatus: 'submitted' | 'draft' | 'pending' =
      todayDayClose?.status === 'submitted'
        ? 'submitted'
        : todayDayClose?.status === 'draft'
        ? 'draft'
        : 'pending';

    // Weekly waste KPI + prior-week comparison only when prior data exists
    const weeklyWasteCost = Math.round((weeklyWasteAgg[0]?.totalCost || 0) * 100) / 100;
    const weeklyWasteEventsCount = weeklyWasteAgg[0]?.count || 0;
    const prevWeekCount = prevWeekWasteAgg[0]?.count || 0;
    const prevWeeklyWasteCost =
      prevWeekCount > 0 ? Math.round((prevWeekWasteAgg[0]?.totalCost || 0) * 100) / 100 : null;

    // Needs Attention Queue (ordered by urgency, deduped, real records only)
    const needsAttention: Array<{
      id: string;
      title: string;
      description: string;
      category: 'stock' | 'purchasing' | 'community' | 'safety' | 'operations';
      severity: 'high' | 'medium';
      to: string;
      actionLabel: string;
      count: number;
    }> = [];

    if (recentTempBreaches > 0 || overdueHoldTimers > 0) {
      needsAttention.push({
        id: 'safety-alerts',
        title: `${recentTempBreaches + overdueHoldTimers} food safety check${recentTempBreaches + overdueHoldTimers > 1 ? 's' : ''} need review`,
        description: `${recentTempBreaches} temperature breach(es) in the last 24h and ${overdueHoldTimers} expired hold timer(s).`,
        category: 'safety',
        severity: 'high',
        to: '/app/safety',
        actionLabel: 'Open Safety Today',
        count: recentTempBreaches + overdueHoldTimers,
      });
    }

    if (ccIncomingRequests.length > 0) {
      needsAttention.push({
        id: 'ngo-requests',
        title: `${ccIncomingRequests.length} NGO food request${ccIncomingRequests.length > 1 ? 's' : ''} awaiting approval`,
        description: 'Review requested quantities and approve or schedule pickup.',
        category: 'community',
        severity: 'high',
        to: '/app/community',
        actionLabel: 'Review Requests',
        count: ccIncomingRequests.length,
      });
    }

    if (reviewQueueCount > 0) {
      needsAttention.push({
        id: 'expiring-batches',
        title: `${reviewQueueCount} stock batch${reviewQueueCount > 1 ? 'es' : ''} nearing recorded date`,
        description: `Batches within your ${reminderLeadDays}-day review/expiry window.`,
        category: 'stock',
        severity: 'high',
        to: '/app/alerts',
        actionLabel: 'Inspect Batches',
        count: reviewQueueCount,
      });
    }

    if (lowStockItems.length > 0) {
      needsAttention.push({
        id: 'low-stock',
        title: `${lowStockItems.length} ingredient${lowStockItems.length > 1 ? 's' : ''} running low`,
        description: `${lowStockItems.slice(0, 3).map((i) => i.name).join(', ')}${lowStockItems.length > 3 ? '...' : ''} at or below minimum stock.`,
        category: 'stock',
        severity: 'medium',
        to: '/app/alerts',
        actionLabel: 'View Low Stock',
        count: lowStockItems.length,
      });
    }

    if (openReceivingDiscrepancies > 0) {
      needsAttention.push({
        id: 'receiving-discrepancies',
        title: `${openReceivingDiscrepancies} delivery mismatch${openReceivingDiscrepancies > 1 ? 'es' : ''} unresolved`,
        description: 'Billed vs. physically received quantity differences awaiting supplier resolution.',
        category: 'purchasing',
        severity: 'medium',
        to: '/app/receiving',
        actionLabel: 'Check Deliveries',
        count: openReceivingDiscrepancies,
      });
    }

    if (submittedSpotCounts > 0) {
      needsAttention.push({
        id: 'spot-count-review',
        title: `${submittedSpotCounts} stock count${submittedSpotCounts > 1 ? 's' : ''} ready to confirm`,
        description: 'Physical counts submitted for variance review.',
        category: 'stock',
        severity: 'medium',
        to: '/app/spot-counts',
        actionLabel: 'Review Variances',
        count: submittedSpotCounts,
      });
    }

    if (ccAwaitingPickup.length + ccActivePickups.length > 0) {
      const totalPickups = ccAwaitingPickup.length + ccActivePickups.length;
      needsAttention.push({
        id: 'scheduled-pickups',
        title: `${totalPickups} surplus pickup${totalPickups > 1 ? 's' : ''} scheduled or in progress`,
        description: 'Track NGO arrival and confirm food handover.',
        category: 'community',
        severity: 'medium',
        to: '/app/community',
        actionLabel: 'Track Pickups',
        count: totalPickups,
      });
    }

    if (dayCloseTodayStatus !== 'submitted' && (activeBatchesCount > 0 || totalIngredientsCount > 0)) {
      needsAttention.push({
        id: 'day-close-pending',
        title: dayCloseTodayStatus === 'draft' ? 'Today’s Day Close is saved as a draft' : 'Today’s Day Close is not submitted yet',
        description: `Record sales, covers, and leftovers for ${todayStr}.`,
        category: 'operations',
        severity: 'medium',
        to: '/app/day-close',
        actionLabel: 'Close the Day',
        count: 1,
      });
    }

    const setupSteps = [
      {
        id: 'branch',
        label: 'Set up your organisation & branch',
        completed: branches.length > 0,
        to: '/app/organizations',
        actionLabel: 'Manage Branches',
      },
      {
        id: 'ingredients',
        label: 'Add your first ingredients',
        completed: totalIngredientsCount > 0,
        to: '/app/ingredients',
        actionLabel: 'Add Ingredients',
      },
      {
        id: 'suppliers',
        label: 'Add suppliers',
        completed: suppliersCount > 0,
        to: '/app/suppliers',
        actionLabel: 'Add Suppliers',
      },
      {
        id: 'opening-stock',
        label: 'Record opening stock',
        completed: activeBatchesCount > 0,
        to: '/app/purchases',
        actionLabel: 'Add Stock',
      },
      {
        id: 'team',
        label: 'Invite your team',
        completed: teamCount > 1,
        to: '/app/organizations',
        actionLabel: 'Invite Staff',
      },
      {
        id: 'community',
        label: 'Explore Community Connect',
        completed: ccListings.length > 0 || ccCompleted.length > 0,
        to: '/app/community',
        actionLabel: 'Open Community Connect',
      },
    ];
    const completedSetupSteps = setupSteps.filter((s) => s.completed).length;

    res.json({
      success: true,
      data: {
        isDemo: req.organization?.slug === 'green-valley-bistro-demo' || Boolean(req.organization?.name?.includes('[Sample')),
        branches: branches.map((b) => ({ id: b._id, name: b.name, isDefault: b.isDefault })),
        selectedBranch,
        scopeLabel: selectedBranch ? selectedBranch.name : 'All Branches',
        dayCloseTodayStatus,
        needsAttention,
        kpis: {
          weeklyWasteCost: {
            value: weeklyWasteCost,
            eventsCount: weeklyWasteEventsCount,
            previousValue: prevWeeklyWasteCost,
            hasComparison: prevWeekCount > 0,
            definition: 'Sum of estimated waste cost recorded over the last 7 days.',
          },
          portionsRecovered: {
            value: ccTotalRecovered,
            completedCount: ccCompleted.length,
            definition: 'Total surplus food quantity confirmed as collected by verified NGOs.',
          },
          stockAlerts: {
            value: lowStockItems.length + reviewQueueCount,
            lowStockCount: lowStockItems.length,
            expiringCount: reviewQueueCount,
            definition: `Ingredients at/below minimum stock (${lowStockItems.length}) plus batches within ${reminderLeadDays}d review window (${reviewQueueCount}).`,
          },
          daysClosedThisMonth: {
            value: daysClosedThisMonth,
            todayStatus: dayCloseTodayStatus,
            definition: 'Submitted Day Close records in the current calendar month.',
          },
        },
        setupChecklist: {
          steps: setupSteps,
          completedCount: completedSetupSteps,
          totalCount: setupSteps.length,
          isComplete: completedSetupSteps === setupSteps.length,
        },
        aiStatus: {
          geminiConfigured,
          flaskReachable,
        },
        recentPurchasesCount,
        communitySummary: {
          availableListingsCount: ccActiveListings.length,
          verifiedNgoCount,
          incomingRequestsCount: ccIncomingRequests.length,
          awaitingPickupCount: ccAwaitingPickup.length,
          activePickupsCount: ccActivePickups.length,
          completedCollectionsCount: ccCompleted.length,
          totalFoodRecovered: ccTotalRecovered,
        },
        currency: req.organization?.currency || 'USD',
        activeBatchesCount,
        totalIngredientsCount,
        reviewQueueCount,
        lowStockCount: lowStockItems.length,
        lowStockItems,
        totalInventoryValue,
        totalWasteCost30d,
        wasteByReason,
        wasteByUnit,
        movementsByType,
        recentMovements: recentMovements.map((m) => {
          const ing = m.ingredientId as any;
          const b = m.batchId as any;
          const a = m.actorId as any;
          return {
            id: m._id,
            type: m.type,
            quantity: m.quantity,
            unit: m.unit,
            reason: m.reason,
            occurredAt: m.occurredAt,
            ingredientName: ing?.name || 'Unknown',
            batchNumber: b?.batchNumber,
            actorName: a?.name || 'Staff User',
          };
        }),
        recentWasteEvents: recentWasteEvents.map((w) => {
          const ing = w.ingredientId as any;
          const b = w.batchId as any;
          return {
            id: w._id,
            quantity: w.quantity,
            unit: w.unit,
            reason: w.reason,
            recordedAt: w.recordedAt,
            ingredientName: ing?.name || 'Unknown',
            batchNumber: b?.batchNumber,
          };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
});
