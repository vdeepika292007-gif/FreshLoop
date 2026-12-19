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

export type BiDatePreset =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'this_year'
  | 'custom';

export interface BiFilterInput {
  preset?: BiDatePreset;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  branchId?: string;
}

const IST_OFFSET_MS = 5.5 * 3600000;

function getIstTodayStr(): string {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-').map((v) => parseInt(v, 10));
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function addDaysStr(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function getMonthLastDayStr(year: number, month1Based: number): string {
  const lastDay = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  return `${year}-${String(month1Based).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function enumerateMonths(startDateStr: string, endDateStr: string): string[] {
  const [sy, sm] = startDateStr.slice(0, 7).split('-').map(Number);
  const [ey, em] = endDateStr.slice(0, 7).split('-').map(Number);
  const months: string[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (months.length > 36) break;
  }
  return months;
}

export function resolveBiDateRange(input: BiFilterInput) {
  const todayStr = getIstTodayStr();
  const [curY, curM] = todayStr.slice(0, 7).split('-').map(Number);
  const preset: BiDatePreset = input.preset || 'this_month';

  let startDateStr: string;
  let endDateStr: string;
  let prevStartDateStr: string;
  let prevEndDateStr: string;
  let label: string;

  if (preset === 'last_month') {
    let py = curY;
    let pm = curM - 1;
    if (pm === 0) {
      pm = 12;
      py -= 1;
    }
    const mStr = `${py}-${String(pm).padStart(2, '0')}`;
    startDateStr = `${mStr}-01`;
    endDateStr = getMonthLastDayStr(py, pm);

    let p2y = py;
    let p2m = pm - 1;
    if (p2m === 0) {
      p2m = 12;
      p2y -= 1;
    }
    const pmStr = `${p2y}-${String(p2m).padStart(2, '0')}`;
    prevStartDateStr = `${pmStr}-01`;
    prevEndDateStr = getMonthLastDayStr(p2y, p2m);
    label = `Last Month (${formatMonthLabel(mStr)})`;
  } else if (preset === 'last_3_months' || preset === 'last_6_months') {
    const spanMonths = preset === 'last_3_months' ? 3 : 6;
    let sy = curY;
    let sm = curM - (spanMonths - 1);
    while (sm <= 0) {
      sm += 12;
      sy -= 1;
    }
    startDateStr = `${sy}-${String(sm).padStart(2, '0')}-01`;
    endDateStr = todayStr;

    let psy = sy;
    let psm = sm - spanMonths;
    while (psm <= 0) {
      psm += 12;
      psy -= 1;
    }
    let pey = sy;
    let pem = sm - 1;
    if (pem <= 0) {
      pem += 12;
      pey -= 1;
    }
    prevStartDateStr = `${psy}-${String(psm).padStart(2, '0')}-01`;
    prevEndDateStr = getMonthLastDayStr(pey, pem);
    label = preset === 'last_3_months' ? 'Last 3 Months' : 'Last 6 Months';
  } else if (preset === 'this_year') {
    startDateStr = `${curY}-01-01`;
    endDateStr = todayStr;
    prevStartDateStr = `${curY - 1}-01-01`;
    prevEndDateStr = `${curY - 1}-${todayStr.slice(5)}`;
    label = `This Year (${curY} YTD)`;
  } else if (preset === 'custom' && input.startDate && input.endDate) {
    startDateStr = input.startDate <= input.endDate ? input.startDate : input.endDate;
    endDateStr = input.startDate <= input.endDate ? input.endDate : input.startDate;
    const diffDays =
      Math.max(
        1,
        Math.round(
          (new Date(`${endDateStr}T00:00:00Z`).getTime() - new Date(`${startDateStr}T00:00:00Z`).getTime()) /
            86400000
        ) + 1
      );
    prevEndDateStr = addDaysStr(startDateStr, -1);
    prevStartDateStr = addDaysStr(prevEndDateStr, -(diffDays - 1));
    label = `Custom (${startDateStr} to ${endDateStr})`;
  } else {
    // this_month
    const mStr = todayStr.slice(0, 7);
    startDateStr = `${mStr}-01`;
    endDateStr = todayStr;

    let py = curY;
    let pm = curM - 1;
    if (pm === 0) {
      pm = 12;
      py -= 1;
    }
    const pmStr = `${py}-${String(pm).padStart(2, '0')}`;
    prevStartDateStr = `${pmStr}-01`;
    prevEndDateStr = getMonthLastDayStr(py, pm);
    label = `This Month (${formatMonthLabel(mStr)})`;
  }

  return {
    preset,
    startDateStr,
    endDateStr,
    startDate: new Date(`${startDateStr}T00:00:00.000+05:30`),
    endDate: new Date(`${endDateStr}T23:59:59.999+05:30`),
    prevStartDateStr,
    prevEndDateStr,
    prevStartDate: new Date(`${prevStartDateStr}T00:00:00.000+05:30`),
    prevEndDate: new Date(`${prevEndDateStr}T23:59:59.999+05:30`),
    label,
    monthsIncluded: enumerateMonths(startDateStr, endDateStr),
    isIncompletePeriod: endDateStr >= todayStr,
  };
}

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

async function computePeriodTotals(
  orgId: mongoose.Types.ObjectId,
  startDateStr: string,
  endDateStr: string,
  startDate: Date,
  endDate: Date,
  branchObjId?: mongoose.Types.ObjectId
) {
  const branchMatch = branchObjId ? { branchId: branchObjId } : {};
  const months = enumerateMonths(startDateStr, endDateStr);

  const [salesByDate, dayCloses, purchases, opExpenses, wasteAgg] = await Promise.all([
    SalesRecordModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          saleDate: { $gte: startDateStr, $lte: endDateStr },
        },
      },
      { $group: { _id: '$saleDate', revenue: { $sum: '$revenue' } } },
    ]),
    DayCloseModel.find({
      organizationId: orgId,
      ...branchMatch,
      closeDate: { $gte: startDateStr, $lte: endDateStr },
    })
      .select('closeDate salesTotal')
      .lean()
      .exec(),
    PurchaseModel.find({
      organizationId: orgId,
      ...branchMatch,
      status: 'confirmed',
      invoiceDate: { $gte: startDate, $lte: endDate },
    })
      .select('total')
      .lean()
      .exec(),
    OperatingExpenseModel.find({
      organizationId: orgId,
      ...(branchObjId ? { branchId: branchObjId } : {}),
      month: { $in: months },
    })
      .select('amount')
      .lean()
      .exec(),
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
          _id: null,
          totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          eventCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const salesDateSet = new Set<string>();
  let salesRevenue = 0;
  for (const row of salesByDate) {
    salesDateSet.add(row._id);
    salesRevenue += Number(row.revenue || 0);
  }
  let dayCloseRevenue = 0;
  for (const dc of dayCloses) {
    if (!salesDateSet.has(dc.closeDate) && Number(dc.salesTotal || 0) > 0) {
      dayCloseRevenue += Number(dc.salesTotal || 0);
    }
  }

  const totalRevenue = Number((salesRevenue + dayCloseRevenue).toFixed(2));
  const totalPurchasingSpend = Number(purchases.reduce((s, p) => s + Number(p.total || 0), 0).toFixed(2));
  const totalOperatingExpenses = Number(opExpenses.reduce((s, e) => s + Number(e.amount || 0), 0).toFixed(2));
  const totalExpenses = Number((totalPurchasingSpend + totalOperatingExpenses).toFixed(2));
  const estimatedNetProfit =
    totalRevenue > 0 || totalExpenses > 0 ? Number((totalRevenue - totalExpenses).toFixed(2)) : null;
  const totalWasteCost = Number((wasteAgg[0]?.totalCost || 0).toFixed(2));
  const wasteEventCount = Number(wasteAgg[0]?.eventCount || 0);

  return {
    totalRevenue,
    salesRevenue: Number(salesRevenue.toFixed(2)),
    dayCloseRevenue: Number(dayCloseRevenue.toFixed(2)),
    totalPurchasingSpend,
    purchaseCount: purchases.length,
    totalOperatingExpenses,
    operatingExpenseCount: opExpenses.length,
    totalExpenses,
    estimatedNetProfit,
    totalWasteCost,
    wasteEventCount,
  };
}

export async function generateBiDashboardAnalytics(
  orgId: mongoose.Types.ObjectId,
  input: BiFilterInput = {}
) {
  const range = resolveBiDateRange(input);
  const branchObjId =
    input.branchId && mongoose.Types.ObjectId.isValid(input.branchId)
      ? new mongoose.Types.ObjectId(input.branchId)
      : undefined;
  const branchMatch = branchObjId ? { branchId: branchObjId } : {};

  const [
    currentTotals,
    prevTotals,
    salesMonthlyRows,
    dayCloseRows,
    purchasesInRange,
    opExpensesInRange,
    wasteByReasonAgg,
    topWastedAgg,
    wasteMonthlyAgg,
    movementSummaryAgg,
    topUsedAgg,
    activeBatches,
    ingredients,
    listingsInRange,
    collectedInRange,
  ] = await Promise.all([
    computePeriodTotals(
      orgId,
      range.startDateStr,
      range.endDateStr,
      range.startDate,
      range.endDate,
      branchObjId
    ),
    computePeriodTotals(
      orgId,
      range.prevStartDateStr,
      range.prevEndDateStr,
      range.prevStartDate,
      range.prevEndDate,
      branchObjId
    ),
    SalesRecordModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          saleDate: { $gte: range.startDateStr, $lte: range.endDateStr },
        },
      },
      {
        $group: {
          _id: '$saleDate',
          revenue: { $sum: '$revenue' },
        },
      },
    ]),
    DayCloseModel.find({
      organizationId: orgId,
      ...branchMatch,
      closeDate: { $gte: range.startDateStr, $lte: range.endDateStr },
    })
      .select('closeDate salesTotal')
      .lean()
      .exec(),
    PurchaseModel.find({
      organizationId: orgId,
      ...branchMatch,
      status: 'confirmed',
      invoiceDate: { $gte: range.startDate, $lte: range.endDate },
    })
      .select('supplierName total invoiceDate')
      .lean()
      .exec(),
    OperatingExpenseModel.find({
      organizationId: orgId,
      ...(branchObjId ? { branchId: branchObjId } : {}),
      month: { $in: range.monthsIncluded },
    })
      .select('month amount category')
      .lean()
      .exec(),
    WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          recordedAt: { $gte: range.startDate, $lte: range.endDate },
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
          recordedAt: { $gte: range.startDate, $lte: range.endDate },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          totalQuantity: { $sum: '$quantity' },
          totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          unit: { $first: '$unit' },
          eventCount: { $sum: 1 },
        },
      },
      { $sort: { totalCost: -1, totalQuantity: -1 } },
      { $limit: 8 },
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
    WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          recordedAt: { $gte: range.startDate, $lte: range.endDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m', date: '$recordedAt', timezone: '+05:30' },
          },
          wasteQuantity: { $sum: '$quantity' },
          wasteCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          eventCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    StockMovementModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          occurredAt: { $gte: range.startDate, $lte: range.endDate },
        },
      },
      {
        $group: {
          _id: '$type',
          totalQuantity: { $sum: '$quantity' },
          eventCount: { $sum: 1 },
        },
      },
    ]),
    StockMovementModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          ...branchMatch,
          type: 'use',
          occurredAt: { $gte: range.startDate, $lte: range.endDate },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          totalUsedQuantity: { $sum: '$quantity' },
          unit: { $first: '$unit' },
          eventCount: { $sum: 1 },
        },
      },
      { $sort: { totalUsedQuantity: -1 } },
      { $limit: 8 },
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
    InventoryBatchModel.find({
      organizationId: orgId,
      ...branchMatch,
      status: 'active',
    })
      .populate('ingredientId', 'name baseUnit defaultUnitCost')
      .lean()
      .exec(),
    IngredientModel.find({
      organizationId: orgId,
      archivedAt: { $exists: false },
    })
      .select('name baseUnit minStockLevel')
      .lean()
      .exec(),
    CommunityListingModel.find({
      organizationId: orgId,
      ...(branchObjId ? { branchId: branchObjId } : {}),
      publishedAt: { $gte: range.startDate, $lte: range.endDate },
    })
      .select('quantityAvailable quantityRemaining status publishedAt')
      .lean()
      .exec(),
    CommunityRequestModel.find({
      restaurantOrgId: orgId,
      status: { $in: ['collected', 'partially_collected', 'completed'] },
      updatedAt: { $gte: range.startDate, $lte: range.endDate },
    })
      .select('collectedQuantity approvedQuantity updatedAt')
      .lean()
      .exec(),
  ]);

  // Build monthly map for all months in range
  const monthBuckets = new Map<
    string,
    {
      month: string;
      monthLabel: string;
      revenue: number;
      purchasingSpend: number;
      operatingExpenses: number;
      totalExpenses: number;
      estimatedProfitLoss: number;
      wasteCost: number;
      wasteQuantity: number;
      surplusPublishedQty: number;
      surplusCollectedQty: number;
    }
  >();

  for (const m of range.monthsIncluded) {
    monthBuckets.set(m, {
      month: m,
      monthLabel: formatMonthLabel(m),
      revenue: 0,
      purchasingSpend: 0,
      operatingExpenses: 0,
      totalExpenses: 0,
      estimatedProfitLoss: 0,
      wasteCost: 0,
      wasteQuantity: 0,
      surplusPublishedQty: 0,
      surplusCollectedQty: 0,
    });
  }

  const salesDatesSet = new Set<string>();
  for (const r of salesMonthlyRows) {
    salesDatesSet.add(r._id);
    const m = String(r._id).slice(0, 7);
    const b = monthBuckets.get(m);
    if (b) b.revenue += Number(r.revenue || 0);
  }
  for (const dc of dayCloseRows) {
    if (!salesDatesSet.has(dc.closeDate) && Number(dc.salesTotal || 0) > 0) {
      const m = String(dc.closeDate).slice(0, 7);
      const b = monthBuckets.get(m);
      if (b) b.revenue += Number(dc.salesTotal || 0);
    }
  }

  // Supplier distribution + monthly purchasing
  const supplierMap = new Map<string, { supplierName: string; totalSpend: number; invoiceCount: number }>();
  for (const p of purchasesInRange) {
    const amt = Number(p.total || 0);
    const supName = p.supplierName && String(p.supplierName).trim() ? String(p.supplierName).trim() : 'Unassigned';
    const curr = supplierMap.get(supName) || { supplierName: supName, totalSpend: 0, invoiceCount: 0 };
    curr.totalSpend = Number((curr.totalSpend + amt).toFixed(2));
    curr.invoiceCount += 1;
    supplierMap.set(supName, curr);

    if (p.invoiceDate) {
      const istMonth = new Date(new Date(p.invoiceDate).getTime() + IST_OFFSET_MS).toISOString().slice(0, 7);
      const b = monthBuckets.get(istMonth);
      if (b) b.purchasingSpend += amt;
    }
  }

  const purchasingBySupplier = Array.from(supplierMap.values())
    .sort((a, b) => b.totalSpend - a.totalSpend)
    .map((s) => ({
      ...s,
      sharePct:
        currentTotals.totalPurchasingSpend > 0
          ? Number(((s.totalSpend / currentTotals.totalPurchasingSpend) * 100).toFixed(1))
          : 0,
    }));

  for (const ex of opExpensesInRange) {
    const b = monthBuckets.get(ex.month);
    if (b) b.operatingExpenses += Number(ex.amount || 0);
  }

  for (const w of wasteMonthlyAgg) {
    const b = monthBuckets.get(w._id);
    if (b) {
      b.wasteCost += Number(w.wasteCost || 0);
      b.wasteQuantity += Number(w.wasteQuantity || 0);
    }
  }

  for (const l of listingsInRange) {
    if (l.publishedAt) {
      const istMonth = new Date(new Date(l.publishedAt).getTime() + IST_OFFSET_MS).toISOString().slice(0, 7);
      const b = monthBuckets.get(istMonth);
      if (b) b.surplusPublishedQty += Number(l.quantityAvailable || 0);
    }
  }
  for (const c of collectedInRange) {
    if (c.updatedAt) {
      const istMonth = new Date(new Date(c.updatedAt).getTime() + IST_OFFSET_MS).toISOString().slice(0, 7);
      const b = monthBuckets.get(istMonth);
      if (b) b.surplusCollectedQty += Number(c.collectedQuantity ?? c.approvedQuantity ?? 0);
    }
  }

  const monthlyTrends = Array.from(monthBuckets.values()).map((b) => {
    const rev = Number(b.revenue.toFixed(2));
    const pur = Number(b.purchasingSpend.toFixed(2));
    const opEx = Number(b.operatingExpenses.toFixed(2));
    const totEx = Number((pur + opEx).toFixed(2));
    return {
      month: b.month,
      monthLabel: b.monthLabel,
      revenue: rev,
      purchasingSpend: pur,
      operatingExpenses: opEx,
      totalExpenses: totEx,
      estimatedProfitLoss: Number((rev - totEx).toFixed(2)),
      wasteCost: Number(b.wasteCost.toFixed(2)),
      wasteQuantity: Number(b.wasteQuantity.toFixed(2)),
      surplusPublishedQty: Number(b.surplusPublishedQty.toFixed(2)),
      surplusCollectedQty: Number(b.surplusCollectedQty.toFixed(2)),
    };
  });

  // Waste analytics
  const totalWasteQty = wasteByReasonAgg.reduce((s, r) => s + Number(r.totalQuantity || 0), 0);
  const wasteByCategory = wasteByReasonAgg.map((r) => {
    const qty = Number((r.totalQuantity || 0).toFixed(2));
    const cost = Number((r.totalCost || 0).toFixed(2));
    const sharePct =
      currentTotals.totalWasteCost > 0
        ? Number(((cost / currentTotals.totalWasteCost) * 100).toFixed(1))
        : totalWasteQty > 0
        ? Number(((qty / totalWasteQty) * 100).toFixed(1))
        : 0;
    return {
      reason: r._id || 'Other',
      totalQuantity: qty,
      totalCost: cost,
      eventCount: Number(r.eventCount || 0),
      sharePct,
    };
  });

  const topWastedIngredients = topWastedAgg.map((t: any) => ({
    ingredientId: t._id?.toString() || '',
    ingredientName: t.ingredient?.name || 'Unknown Ingredient',
    unit: t.unit || t.ingredient?.baseUnit || '',
    totalQuantity: Number((t.totalQuantity || 0).toFixed(2)),
    totalCost: Number((t.totalCost || 0).toFixed(2)),
    eventCount: Number(t.eventCount || 0),
  }));

  // Current live inventory analytics
  let currentInventoryValue = 0;
  const stockByIngredient = new Map<string, number>();
  const nowMs = Date.now();
  const sevenDaysMs = nowMs + 7 * 86400000;
  const expiringSoonItems: Array<{ ingredientName: string; quantity: number; unit: string; expiryDate: Date }> = [];

  for (const b of activeBatches as any[]) {
    const qty = Number(b.currentQuantity || 0);
    const cost = b.unitCost && b.unitCost > 0 ? Number(b.unitCost) : Number(b.ingredientId?.defaultUnitCost || 0);
    currentInventoryValue += qty * cost;
    const ingId = b.ingredientId?._id?.toString() || b.ingredientId?.toString();
    if (ingId) {
      stockByIngredient.set(ingId, (stockByIngredient.get(ingId) || 0) + qty);
    }
    if (b.expiryDate && new Date(b.expiryDate).getTime() <= sevenDaysMs && qty > 0) {
      expiringSoonItems.push({
        ingredientName: b.ingredientId?.name || 'Unknown',
        quantity: Number(qty.toFixed(2)),
        unit: b.ingredientId?.baseUnit || '',
        expiryDate: b.expiryDate,
      });
    }
  }
  currentInventoryValue = Number(currentInventoryValue.toFixed(2));

  const lowStockItems = ingredients
    .filter((i) => typeof i.minStockLevel === 'number' && i.minStockLevel > 0)
    .map((i) => ({
      name: i.name,
      unit: i.baseUnit,
      currentQty: Number((stockByIngredient.get(i._id.toString()) || 0).toFixed(2)),
      minStockLevel: i.minStockLevel!,
    }))
    .filter((i) => i.currentQty <= i.minStockLevel);

  const movementLabelMap: Record<string, string> = {
    receive: 'Received',
    use: 'Used',
    waste: 'Wasted',
    adjust: 'Adjusted',
    transfer: 'Transferred',
    return: 'Returned',
  };
  const movementMap = new Map<string, { totalQuantity: number; eventCount: number }>();
  for (const m of movementSummaryAgg) {
    movementMap.set(m._id, {
      totalQuantity: Number((m.totalQuantity || 0).toFixed(2)),
      eventCount: Number(m.eventCount || 0),
    });
  }
  const stockMovements = ['receive', 'use', 'waste', 'adjust', 'transfer'].map((t) => {
    const found = movementMap.get(t);
    return {
      type: t,
      label: movementLabelMap[t],
      totalQuantity: found?.totalQuantity || 0,
      eventCount: found?.eventCount || 0,
    };
  });

  const topUsedIngredients = topUsedAgg.map((t: any) => ({
    ingredientId: t._id?.toString() || '',
    ingredientName: t.ingredient?.name || 'Unknown Ingredient',
    unit: t.unit || t.ingredient?.baseUnit || '',
    totalUsedQuantity: Number((t.totalUsedQuantity || 0).toFixed(2)),
    eventCount: Number(t.eventCount || 0),
  }));

  // Sustainability & Community Connect analytics
  const surplusListedQty = Number(
    listingsInRange.reduce((s, l) => s + Number(l.quantityAvailable || 0), 0).toFixed(2)
  );
  const surplusRemainingQty = Number(
    listingsInRange
      .filter((l) => l.status !== 'completed' && l.status !== 'expired' && l.status !== 'cancelled')
      .reduce((s, l) => s + Number(l.quantityRemaining || 0), 0)
      .toFixed(2)
  );
  const surplusCollectedQty = Number(
    collectedInRange.reduce((s, r) => s + Number(r.collectedQuantity ?? r.approvedQuantity ?? 0), 0).toFixed(2)
  );
  const collectionRatePct =
    surplusListedQty > 0 ? Number(((surplusCollectedQty / surplusListedQty) * 100).toFixed(1)) : null;

  const missingInformation: string[] = [];
  if (currentTotals.totalRevenue === 0) {
    missingInformation.push('No sales records or submitted Day Close revenue found in this period.');
  }
  if (currentTotals.purchaseCount === 0) {
    missingInformation.push('No confirmed purchase invoices recorded in this period.');
  }
  if (currentTotals.operatingExpenseCount === 0) {
    missingInformation.push(
      'No operating expenses (rent, salaries, utilities) recorded for months in this period.'
    );
  }
  if (range.isIncompletePeriod) {
    missingInformation.push(`Selected range includes ongoing period up to ${range.endDateStr}.`);
  }

  return {
    period: {
      preset: range.preset,
      label: range.label,
      startDateStr: range.startDateStr,
      endDateStr: range.endDateStr,
      prevStartDateStr: range.prevStartDateStr,
      prevEndDateStr: range.prevEndDateStr,
      monthsIncluded: range.monthsIncluded,
      isIncompletePeriod: range.isIncompletePeriod,
    },
    kpis: {
      totalRevenue: {
        value: currentTotals.totalRevenue,
        previousValue: prevTotals.totalRevenue,
        changePct: pctChange(currentTotals.totalRevenue, prevTotals.totalRevenue),
        salesRevenue: currentTotals.salesRevenue,
        dayCloseRevenue: currentTotals.dayCloseRevenue,
      },
      totalExpenses: {
        value: currentTotals.totalExpenses,
        previousValue: prevTotals.totalExpenses,
        changePct: pctChange(currentTotals.totalExpenses, prevTotals.totalExpenses),
        purchasingSpend: currentTotals.totalPurchasingSpend,
        operatingExpenses: currentTotals.totalOperatingExpenses,
      },
      estimatedNetProfit: {
        value: currentTotals.estimatedNetProfit,
        previousValue: prevTotals.estimatedNetProfit,
        changePct:
          currentTotals.estimatedNetProfit !== null &&
          prevTotals.estimatedNetProfit !== null &&
          prevTotals.estimatedNetProfit !== 0
            ? Number(
                (
                  ((currentTotals.estimatedNetProfit - prevTotals.estimatedNetProfit) /
                    Math.abs(prevTotals.estimatedNetProfit)) *
                  100
                ).toFixed(1)
              )
            : null,
        isEstimate: true,
      },
      totalPurchasingSpend: {
        value: currentTotals.totalPurchasingSpend,
        previousValue: prevTotals.totalPurchasingSpend,
        changePct: pctChange(currentTotals.totalPurchasingSpend, prevTotals.totalPurchasingSpend),
        purchaseCount: currentTotals.purchaseCount,
      },
      totalWasteCost: {
        value: currentTotals.totalWasteCost,
        previousValue: prevTotals.totalWasteCost,
        changePct: pctChange(currentTotals.totalWasteCost, prevTotals.totalWasteCost),
        eventCount: currentTotals.wasteEventCount,
        isEstimate: true,
      },
      currentInventoryValue: {
        value: currentInventoryValue,
        activeBatchCount: activeBatches.length,
        lowStockCount: lowStockItems.length,
        expiringSoonCount: expiringSoonItems.length,
      },
    },
    monthlyTrends,
    purchasingBySupplier,
    wasteAnalytics: {
      totalWasteCost: currentTotals.totalWasteCost,
      wasteEventCount: currentTotals.wasteEventCount,
      byCategory: wasteByCategory,
      topWastedIngredients,
      monthlyTrend: monthlyTrends.map((m) => ({
        month: m.month,
        monthLabel: m.monthLabel,
        wasteCost: m.wasteCost,
        wasteQuantity: m.wasteQuantity,
      })),
    },
    inventoryAnalytics: {
      currentInventoryValue,
      activeBatchCount: activeBatches.length,
      lowStockCount: lowStockItems.length,
      expiringSoonCount: expiringSoonItems.length,
      lowStockItems: lowStockItems.slice(0, 6),
      expiringSoonItems: expiringSoonItems.slice(0, 6),
      stockMovements,
      topUsedIngredients,
      historicalInventoryNote:
        'Current inventory value reflects live active batch balances. Historical point-in-time inventory valuation snapshots are not stored, so no historical inventory value trend is fabricated.',
    },
    sustainabilityAnalytics: {
      surplusListedQty,
      surplusListingsCount: listingsInRange.length,
      surplusCollectedQty,
      collectionsCompletedCount: collectedInRange.length,
      surplusRemainingQty,
      collectionRatePct,
      monthlyTrend: monthlyTrends.map((m) => ({
        month: m.month,
        monthLabel: m.monthLabel,
        listedQty: m.surplusPublishedQty,
        collectedQty: m.surplusCollectedQty,
      })),
      methodologyNote:
        'Only verified Community Connect listings and confirmed/completed NGO collections are included. No unverified CO2 or environmental savings multipliers are fabricated.',
    },
    dataQuality: {
      hasRevenue: currentTotals.totalRevenue > 0,
      hasPurchases: currentTotals.purchaseCount > 0,
      hasOperatingExpenses: currentTotals.operatingExpenseCount > 0,
      hasWaste: currentTotals.wasteEventCount > 0,
      hasMovements: movementSummaryAgg.length > 0,
      hasSurplus: listingsInRange.length > 0 || collectedInRange.length > 0,
      missingInformation,
    },
  };
}
