import mongoose from 'mongoose';
import { SalesRecordModel } from '../sales/SalesRecord.model.js';
import { DayCloseModel } from '../day-closes/DayClose.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { CommunityListingModel } from '../community/CommunityListing.model.js';
import { CommunityRequestModel } from '../community/CommunityRequest.model.js';
import { OperatingExpenseModel } from './OperatingExpense.model.js';

export interface MonthlyInsight {
  id: string;
  category: 'waste' | 'purchasing' | 'inventory' | 'recovery' | 'financial';
  severity: 'info' | 'warning' | 'positive';
  title: string;
  explanation: string;
  dataPeriod: string;
  recommendation: string;
}

export function getCurrentIstMonth(): string {
  const istNow = new Date(Date.now() + 5.5 * 3600000);
  return istNow.toISOString().slice(0, 7);
}

export function getPreviousMonth(month: string): string {
  const [yStr, mStr] = month.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10) - 1;
  if (m === 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function getMonthRangeIst(month: string) {
  const [yStr, mStr] = month.split('-');
  const year = parseInt(yStr, 10);
  const mon = parseInt(mStr, 10);
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const startDateStr = `${month}-01`;
  const endDateStr = `${month}-${String(lastDay).padStart(2, '0')}`;
  const startDate = new Date(`${startDateStr}T00:00:00.000+05:30`);
  const endDate = new Date(`${endDateStr}T23:59:59.999+05:30`);
  return { startDateStr, endDateStr, startDate, endDate };
}

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

async function computeMonthSnapshot(
  orgId: mongoose.Types.ObjectId,
  month: string,
  branchObjId?: mongoose.Types.ObjectId
) {
  const { startDateStr, endDateStr, startDate, endDate } = getMonthRangeIst(month);
  const branchMatch = branchObjId ? { branchId: branchObjId } : {};

  // 1. Revenue: SalesRecord per date, falling back to DayClose.salesTotal only for dates without SalesRecord
  const [salesByDate, dayCloses] = await Promise.all([
    SalesRecordModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          saleDate: { $gte: startDateStr, $lte: endDateStr },
        },
      },
      { $group: { _id: '$saleDate', revenue: { $sum: '$revenue' }, qty: { $sum: '$quantitySold' } } },
    ]),
    DayCloseModel.find({
      organizationId: orgId,
      ...branchMatch,
      closeDate: { $gte: startDateStr, $lte: endDateStr },
    })
      .select('closeDate salesTotal coversCount status')
      .lean()
      .exec(),
  ]);

  const salesDateSet = new Set<string>();
  let salesRecordsRevenue = 0;
  for (const row of salesByDate) {
    salesDateSet.add(row._id);
    salesRecordsRevenue += Number(row.revenue || 0);
  }

  let dayCloseFallbackRevenue = 0;
  let dayClosesSubmitted = 0;
  let totalCovers = 0;
  for (const dc of dayCloses) {
    if (dc.status === 'submitted') dayClosesSubmitted += 1;
    totalCovers += Number(dc.coversCount || 0);
    if (!salesDateSet.has(dc.closeDate) && Number(dc.salesTotal || 0) > 0) {
      dayCloseFallbackRevenue += Number(dc.salesTotal || 0);
    }
  }
  const totalRecordedRevenue = Number((salesRecordsRevenue + dayCloseFallbackRevenue).toFixed(2));

  // 2. Confirmed Purchases & Supplier Spending
  const purchases = await PurchaseModel.find({
    organizationId: orgId,
    ...branchMatch,
    status: 'confirmed',
    invoiceDate: { $gte: startDate, $lte: endDate },
  })
    .select('supplierName total subtotal taxTotal invoiceDate')
    .lean()
    .exec();

  let totalPurchasingSpend = 0;
  const supplierMap = new Map<string, { supplierName: string; totalSpend: number; invoiceCount: number }>();
  for (const p of purchases) {
    const amt = Number(p.total || 0);
    totalPurchasingSpend += amt;
    const key = p.supplierName || 'Unspecified Supplier';
    const curr = supplierMap.get(key) || { supplierName: key, totalSpend: 0, invoiceCount: 0 };
    curr.totalSpend = Number((curr.totalSpend + amt).toFixed(2));
    curr.invoiceCount += 1;
    supplierMap.set(key, curr);
  }
  totalPurchasingSpend = Number(totalPurchasingSpend.toFixed(2));
  const supplierBreakdown = Array.from(supplierMap.values()).sort((a, b) => b.totalSpend - a.totalSpend);

  // 3. Operating Expenses (explicitly entered rent, salaries, utilities, etc.)
  const opExpenseFilter: Record<string, any> = {
    organizationId: orgId,
    month,
  };
  if (branchObjId) {
    opExpenseFilter.branchId = branchObjId;
  }
  const operatingExpenses = await OperatingExpenseModel.find(opExpenseFilter)
    .sort({ createdAt: -1 })
    .lean()
    .exec();

  let totalOperatingExpenses = 0;
  const opByCategoryMap = new Map<string, number>();
  for (const ex of operatingExpenses) {
    const amt = Number(ex.amount || 0);
    totalOperatingExpenses += amt;
    opByCategoryMap.set(ex.category, Number(((opByCategoryMap.get(ex.category) || 0) + amt).toFixed(2)));
  }
  totalOperatingExpenses = Number(totalOperatingExpenses.toFixed(2));

  // 4. Waste Events (operational loss memo — never double-counted as a second purchase expense)
  const [wasteByReasonAgg, topWastedAgg] = await Promise.all([
    WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          recordedAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$reason',
          totalQuantity: { $sum: '$quantity' },
          totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          eventCount: { $sum: 1 },
        },
      },
      { $sort: { totalCost: -1, totalQuantity: -1 } },
    ]),
    WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          recordedAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          totalQuantity: { $sum: '$quantity' },
          totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          eventCount: { $sum: 1 },
        },
      },
      { $sort: { totalCost: -1, totalQuantity: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'ingredients',
          localField: '_id',
          foreignField: '_id',
          as: 'ingredient',
        },
      },
      { $unwind: { path: '$ingredient', preserveNullAndEmptyArrays: true } },
    ]),
  ]);

  const totalWasteCost = Number(
    wasteByReasonAgg.reduce((sum, r) => sum + Number(r.totalCost || 0), 0).toFixed(2)
  );
  const wasteEventCount = wasteByReasonAgg.reduce((sum, r) => sum + Number(r.eventCount || 0), 0);

  // 5. Stock Movements in month
  const movementAgg = await StockMovementModel.aggregate([
    {
      $match: {
        organizationId: orgId,
        ...branchMatch,
        occurredAt: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: '$type',
        eventCount: { $sum: 1 },
        totalQuantity: { $sum: '$quantity' },
      },
    },
  ]);

  // 6. Community Connect Food Recovery in month
  const [publishedListings, collectedRequests] = await Promise.all([
    CommunityListingModel.find({
      organizationId: orgId,
      ...(branchObjId ? { branchId: branchObjId } : {}),
      publishedAt: { $gte: startDate, $lte: endDate },
    })
      .select('quantityAvailable estimatedServings status')
      .lean()
      .exec(),
    CommunityRequestModel.find({
      restaurantOrgId: orgId,
      status: { $in: ['collected', 'partially_collected', 'completed'] },
      updatedAt: { $gte: startDate, $lte: endDate },
    })
      .select('collectedQuantity approvedQuantity status')
      .lean()
      .exec(),
  ]);

  const surplusPublishedQuantity = Number(
    publishedListings.reduce((s, l) => s + Number(l.quantityAvailable || 0), 0).toFixed(2)
  );
  const totalCollectedQuantity = Number(
    collectedRequests.reduce((s, r) => s + Number(r.collectedQuantity ?? r.approvedQuantity ?? 0), 0).toFixed(2)
  );

  const totalRecordedExpenses = Number((totalPurchasingSpend + totalOperatingExpenses).toFixed(2));
  const hasRevenue = totalRecordedRevenue > 0;
  const hasAnyExpenses = totalRecordedExpenses > 0;
  const estimatedOperatingResult =
    hasRevenue || hasAnyExpenses ? Number((totalRecordedRevenue - totalRecordedExpenses).toFixed(2)) : null;

  return {
    month,
    startDateStr,
    endDateStr,
    revenue: {
      totalRecordedRevenue,
      salesRecordsRevenue: Number(salesRecordsRevenue.toFixed(2)),
      dayCloseFallbackRevenue: Number(dayCloseFallbackRevenue.toFixed(2)),
      dayClosesSubmitted,
      totalCovers,
    },
    purchasing: {
      totalPurchasingSpend,
      purchaseCount: purchases.length,
      supplierBreakdown,
    },
    operatingExpenses: {
      totalOperatingExpenses,
      entryCount: operatingExpenses.length,
      byCategory: Array.from(opByCategoryMap.entries()).map(([category, amount]) => ({ category, amount })),
      entries: operatingExpenses.map((e) => ({
        id: e._id.toString(),
        category: e.category,
        description: e.description,
        amount: e.amount,
        month: e.month,
        createdAt: e.createdAt,
      })),
    },
    expensesSummary: {
      totalRecordedExpenses,
      estimatedOperatingResult,
    },
    waste: {
      totalWasteCost,
      wasteEventCount,
      byReason: wasteByReasonAgg.map((r) => ({
        reason: r._id,
        totalQuantity: Number((r.totalQuantity || 0).toFixed(2)),
        totalCost: Number((r.totalCost || 0).toFixed(2)),
        eventCount: r.eventCount,
      })),
      topIngredients: topWastedAgg.map((t) => ({
        ingredientName: t.ingredient?.name || 'Unknown Ingredient',
        unit: t.ingredient?.baseUnit || '',
        totalQuantity: Number((t.totalQuantity || 0).toFixed(2)),
        totalCost: Number((t.totalCost || 0).toFixed(2)),
        eventCount: t.eventCount,
      })),
    },
    movements: movementAgg.map((m) => ({
      type: m._id,
      eventCount: m.eventCount,
      totalQuantity: Number((m.totalQuantity || 0).toFixed(2)),
    })),
    recovery: {
      surplusListingsCount: publishedListings.length,
      surplusPublishedQuantity,
      collectionsCompletedCount: collectedRequests.length,
      totalCollectedQuantity,
    },
  };
}

export async function generateMonthlyBusinessReport(
  orgId: mongoose.Types.ObjectId,
  monthInput?: string,
  branchId?: string
) {
  const month = monthInput && /^\d{4}-\d{2}$/.test(monthInput) ? monthInput : getCurrentIstMonth();
  const prevMonth = getPreviousMonth(month);
  const branchObjId = branchId && mongoose.Types.ObjectId.isValid(branchId) ? new mongoose.Types.ObjectId(branchId) : undefined;

  const [current, previous, activeBatches, ingredients] = await Promise.all([
    computeMonthSnapshot(orgId, month, branchObjId),
    computeMonthSnapshot(orgId, prevMonth, branchObjId),
    InventoryBatchModel.find({
      organizationId: orgId,
      ...(branchObjId ? { branchId: branchObjId } : {}),
      status: 'active',
    })
      .select('ingredientId currentQuantity unitCost')
      .lean()
      .exec(),
    IngredientModel.find({
      organizationId: orgId,
      archivedAt: { $exists: false },
    })
      .select('name baseUnit minStockLevel')
      .lean()
      .exec(),
  ]);

  let currentActiveInventoryValue = 0;
  const stockByIngredient = new Map<string, number>();
  for (const b of activeBatches) {
    currentActiveInventoryValue += Number(b.currentQuantity || 0) * Number(b.unitCost || 0);
    const ingId = b.ingredientId?.toString();
    if (ingId) {
      stockByIngredient.set(ingId, (stockByIngredient.get(ingId) || 0) + Number(b.currentQuantity || 0));
    }
  }
  currentActiveInventoryValue = Number(currentActiveInventoryValue.toFixed(2));

  const lowStockIngredients = ingredients
    .filter((i) => typeof i.minStockLevel === 'number' && i.minStockLevel > 0)
    .map((i) => ({
      name: i.name,
      unit: i.baseUnit,
      currentQty: Number((stockByIngredient.get(i._id.toString()) || 0).toFixed(2)),
      minStockLevel: i.minStockLevel!,
    }))
    .filter((i) => i.currentQty <= i.minStockLevel);

  const currentIstMonth = getCurrentIstMonth();
  const isIncompletePeriod = month >= currentIstMonth;

  const missingInformation: string[] = [];
  if (current.revenue.totalRecordedRevenue === 0) {
    missingInformation.push('No sales records or submitted Day Close revenue found for this month.');
  }
  if (current.purchasing.purchaseCount === 0) {
    missingInformation.push('No confirmed purchase invoices recorded for this month.');
  }
  if (current.operatingExpenses.entryCount === 0) {
    missingInformation.push(
      'Operating expenses (rent, salaries, utilities) are not recorded for this month. Estimated Operating Result reflects purchasing spend only.'
    );
  }
  if (isIncompletePeriod) {
    missingInformation.push(`${month} is still in progress (partial month data up to today).`);
  }

  const comparison = {
    previousMonth: prevMonth,
    revenueChangePct: pctChange(current.revenue.totalRecordedRevenue, previous.revenue.totalRecordedRevenue),
    purchasingChangePct: pctChange(current.purchasing.totalPurchasingSpend, previous.purchasing.totalPurchasingSpend),
    expensesChangePct: pctChange(current.expensesSummary.totalRecordedExpenses, previous.expensesSummary.totalRecordedExpenses),
    wasteCostChangePct: pctChange(current.waste.totalWasteCost, previous.waste.totalWasteCost),
    recoveryChangePct: pctChange(current.recovery.totalCollectedQuantity, previous.recovery.totalCollectedQuantity),
    previousTotals: {
      revenue: previous.revenue.totalRecordedRevenue,
      purchasingSpend: previous.purchasing.totalPurchasingSpend,
      operatingExpenses: previous.operatingExpenses.totalOperatingExpenses,
      totalExpenses: previous.expensesSummary.totalRecordedExpenses,
      wasteCost: previous.waste.totalWasteCost,
      collectedQuantity: previous.recovery.totalCollectedQuantity,
    },
  };

  // Explainable AI-style recommendations grounded strictly in recorded data
  const insights: MonthlyInsight[] = [];

  if (current.waste.totalWasteCost > 0 && previous.waste.totalWasteCost > 0) {
    const diffPct = comparison.wasteCostChangePct!;
    if (diffPct > 10) {
      insights.push({
        id: 'waste-increase',
        category: 'waste',
        severity: 'warning',
        title: `Food waste cost increased by ${diffPct}% vs ${prevMonth}`,
        explanation: `Recorded waste cost rose from INR ${previous.waste.totalWasteCost.toLocaleString('en-IN')} in ${prevMonth} to INR ${current.waste.totalWasteCost.toLocaleString('en-IN')} in ${month}.`,
        dataPeriod: `${prevMonth} vs ${month}`,
        recommendation:
          current.waste.topIngredients[0]
            ? `Review prep quantities and storage for ${current.waste.topIngredients[0].ingredientName}, your highest-waste ingredient this month.`
            : 'Review top waste reasons in Daily Operations -> Waste & Leftovers.',
      });
    } else if (diffPct < -10) {
      insights.push({
        id: 'waste-decrease',
        category: 'waste',
        severity: 'positive',
        title: `Food waste cost reduced by ${Math.abs(diffPct)}% vs ${prevMonth}`,
        explanation: `Recorded waste cost dropped from INR ${previous.waste.totalWasteCost.toLocaleString('en-IN')} to INR ${current.waste.totalWasteCost.toLocaleString('en-IN')}.`,
        dataPeriod: `${prevMonth} vs ${month}`,
        recommendation: 'Continue current batch rotation and prep-planning practices.',
      });
    }
  }

  if (current.purchasing.supplierBreakdown.length > 0) {
    const topSup = current.purchasing.supplierBreakdown[0];
    const prevTop = previous.purchasing.supplierBreakdown.find((s) => s.supplierName === topSup.supplierName);
    if (prevTop && prevTop.totalSpend > 0) {
      const supPct = pctChange(topSup.totalSpend, prevTop.totalSpend);
      if (supPct !== null && supPct > 15) {
        insights.push({
          id: 'supplier-spend-up',
          category: 'purchasing',
          severity: 'warning',
          title: `Spending with ${topSup.supplierName} rose ${supPct}%`,
          explanation: `Confirmed invoices with ${topSup.supplierName} increased from INR ${prevTop.totalSpend.toLocaleString('en-IN')} (${prevMonth}) to INR ${topSup.totalSpend.toLocaleString('en-IN')} (${month}).`,
          dataPeriod: `${prevMonth} vs ${month}`,
          recommendation: 'Check Supplier Performance and price-spike alerts to verify rate changes vs higher order volume.',
        });
      }
    }
  }

  if (lowStockIngredients.length > 0) {
    insights.push({
      id: 'low-stock-ingredients',
      category: 'inventory',
      severity: 'warning',
      title: `${lowStockIngredients.length} ingredient(s) currently at or below minimum stock`,
      explanation: `Items needing replenishment review: ${lowStockIngredients.slice(0, 3).map((i) => `${i.name} (${i.currentQty}/${i.minStockLevel} ${i.unit})`).join(', ')}.`,
      dataPeriod: `Current active inventory`,
      recommendation: 'Review Stock Alerts and upcoming deliveries before placing new supplier orders.',
    });
  }

  if (current.recovery.totalCollectedQuantity > 0) {
    insights.push({
      id: 'recovery-impact',
      category: 'recovery',
      severity: 'positive',
      title: `${current.recovery.totalCollectedQuantity} units of surplus food recovered by verified NGOs`,
      explanation: `${current.recovery.collectionsCompletedCount} collection(s) were verified and completed in ${month}.`,
      dataPeriod: month,
      recommendation: 'Keep publishing eligible surplus early to maximise verified NGO pickups before expiry.',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'insufficient-data',
      category: 'financial',
      severity: 'info',
      title: 'Not enough comparative data yet for trend insights',
      explanation: `FreshLoop needs recorded sales, confirmed purchases, waste events, or prior-month history to generate month-over-month comparisons for ${month}.`,
      dataPeriod: month,
      recommendation: 'Continue recording deliveries, waste events, Day Closes, and operating expenses.',
    });
  }

  return {
    month,
    previousMonth: prevMonth,
    isIncompletePeriod,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    accountingNotes: {
      operatingResultLabel:
        current.operatingExpenses.entryCount > 0 && current.revenue.totalRecordedRevenue > 0
          ? 'Estimated Operating Result'
          : 'Estimated Operating Result (Incomplete Data)',
      noDoubleCountingPolicy:
        'Confirmed food purchases and logged operating expenses are summed once; recorded food waste cost is shown as an operational loss indicator and is not double-counted as a second expense.',
      revenueSourcePolicy:
        'Uses itemized Sales Records per date where available, falling back to Day Close sales totals only for dates without itemized sales.',
    },
    dataQuality: {
      hasRevenue: current.revenue.totalRecordedRevenue > 0,
      hasPurchases: current.purchasing.purchaseCount > 0,
      hasOperatingExpenses: current.operatingExpenses.entryCount > 0,
      hasWaste: current.waste.wasteEventCount > 0,
      missingInformation,
    },
    current,
    inventoryValuation: {
      currentActiveInventoryValue,
      activeBatchCount: activeBatches.length,
      lowStockCount: lowStockIngredients.length,
      lowStockIngredients: lowStockIngredients.slice(0, 8),
    },
    comparison,
    insights,
  };
}
