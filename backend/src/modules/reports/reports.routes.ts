import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { BranchModel } from '../branches/Branch.model.js';
import { SUPPORTED_POS_PROVIDERS } from '../../services/posAdapter.js';
import { requireAuth, requireOrgMember, requireRole, requirePermission } from '../../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../../middleware/errorHandler.js';
import { EXPENSE_CATEGORIES, OperatingExpenseModel } from './OperatingExpense.model.js';
import { generateMonthlyBusinessReport } from './monthlyReportService.js';
import { buildPdfBuffer, PdfLine } from './pdfBuilder.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth, requireOrgMember);

const summaryQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

// 1. Comprehensive Operational Summary
reportsRouter.get('/summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = summaryQuerySchema.parse(req.query);
    const orgId = req.organization!._id;

    const startDate = q.startDate ? new Date(q.startDate) : new Date(Date.now() - 30 * 86400000);
    const endDate = q.endDate ? new Date(q.endDate) : new Date();

    // Waste in period
    const wasteSummary = await WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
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
      { $sort: { totalQuantity: -1 } },
    ]);

    // Top wasted ingredients
    const topWastedIngredients = await WasteEventModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          recordedAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          totalQuantity: { $sum: '$quantity' },
          totalCost: { $sum: { $ifNull: ['$estimatedCost', 0] } },
          unit: { $first: '$unit' },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'ingredients',
          localField: '_id',
          foreignField: '_id',
          as: 'ingredient',
        },
      },
      { $unwind: { path: '$ingredient', preserveNullAndEmptyArrays: true } },
    ]);

    // Stock movements in period
    const movementsSummary = await StockMovementModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          occurredAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
        },
      },
    ]);

    // Active Inventory Breakdown by Category
    const inventoryByCategory = await InventoryBatchModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          status: 'active',
        },
      },
      {
        $lookup: {
          from: 'ingredients',
          localField: 'ingredientId',
          foreignField: '_id',
          as: 'ingredient',
        },
      },
      { $unwind: '$ingredient' },
      {
        $group: {
          _id: '$ingredient.category',
          batchCount: { $sum: 1 },
          totalUnits: { $sum: '$currentQuantity' },
        },
      },
      { $sort: { batchCount: -1 } },
    ]);

    // Active Inventory Valuation
    const activeBatches = await InventoryBatchModel.find({
      organizationId: orgId,
      status: 'active',
    })
      .populate('ingredientId', 'defaultUnitCost')
      .lean()
      .exec();

    let totalInventoryValue = 0;
    for (const b of activeBatches) {
      const ing = b.ingredientId as any;
      const cost = (b.unitCost && b.unitCost > 0) ? b.unitCost : (ing?.defaultUnitCost || 0);
      totalInventoryValue += (b.currentQuantity || 0) * cost;
    }
    totalInventoryValue = Math.round(totalInventoryValue * 100) / 100;

    const totalWasteCost = Math.round(
      wasteSummary.reduce((sum, w) => sum + (w.totalCost || 0), 0) * 100
    ) / 100;

    // Repeated waste detection (ingredients with >= 2 waste incidents in period)
    const repeatedWasteIngredients = topWastedIngredients
      .filter((i) => i.count >= 2)
      .map((i) => ({
        ingredientId: i._id,
        name: i.ingredient?.name || 'Unknown',
        incidents: i.count,
        totalQuantity: Math.round(i.totalQuantity * 100) / 100,
        totalCost: Math.round((i.totalCost || 0) * 100) / 100,
        unit: i.unit,
      }));

    // Purchase & Delivery Analysis by Supplier
    const purchaseAgg = await InventoryBatchModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          receivedAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: { $ifNull: ['$supplier', 'Unspecified Supplier'] },
          deliveriesCount: { $sum: 1 },
          totalReceivedUnits: { $sum: '$receivedQuantity' },
          totalPurchaseCost: {
            $sum: { $multiply: ['$receivedQuantity', { $ifNull: ['$unitCost', 0] }] },
          },
        },
      },
      { $sort: { totalPurchaseCost: -1, deliveriesCount: -1 } },
    ]);

    // Ingredient Usage Trends (top consumed ingredients in period)
    const usageTrendsAgg = await StockMovementModel.aggregate([
      {
        $match: {
          organizationId: orgId,
          type: 'use',
          occurredAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$ingredientId',
          totalUsed: { $sum: '$quantity' },
          usageCount: { $sum: 1 },
          unit: { $first: '$unit' },
        },
      },
      { $sort: { totalUsed: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'ingredients',
          localField: '_id',
          foreignField: '_id',
          as: 'ingredient',
        },
      },
      { $unwind: { path: '$ingredient', preserveNullAndEmptyArrays: true } },
    ]);

    // Branch Comparison
    const branches = await BranchModel.find({ organizationId: orgId }).lean().exec();
    const branchStatsMap = new Map<string, { name: string; code: string; batchCount: number; inventoryValue: number }>();
    for (const br of branches) {
      branchStatsMap.set(br._id.toString(), { name: br.name, code: br.code, batchCount: 0, inventoryValue: 0 });
    }
    const unassignedKey = 'unassigned';
    for (const b of activeBatches) {
      const ing = b.ingredientId as any;
      const cost = (b.unitCost && b.unitCost > 0) ? b.unitCost : (ing?.defaultUnitCost || 0);
      const val = (b.currentQuantity || 0) * cost;
      const bKey = b.branchId ? b.branchId.toString() : unassignedKey;
      const entry = branchStatsMap.get(bKey);
      if (entry) {
        entry.batchCount += 1;
        entry.inventoryValue = Math.round((entry.inventoryValue + val) * 100) / 100;
      } else {
        const existingMain = branchStatsMap.get(unassignedKey) || { name: 'Main Kitchen (Default)', code: 'MAIN', batchCount: 0, inventoryValue: 0 };
        existingMain.batchCount += 1;
        existingMain.inventoryValue = Math.round((existingMain.inventoryValue + val) * 100) / 100;
        branchStatsMap.set(unassignedKey, existingMain);
      }
    }

    res.json({
      success: true,
      period: {
        startDate,
        endDate,
      },
      data: {
        financialSummary: {
          currency: req.organization?.currency || 'USD',
          totalInventoryValue,
          totalWasteCost,
        },
        wasteByReason: wasteSummary.map((w) => ({
          reason: w._id,
          totalQuantity: Math.round(w.totalQuantity * 100) / 100,
          totalCost: Math.round((w.totalCost || 0) * 100) / 100,
          eventCount: w.eventCount,
        })),
        topWastedIngredients: topWastedIngredients.map((i) => ({
          ingredientId: i._id,
          name: i.ingredient?.name || 'Unknown',
          category: i.ingredient?.category || 'General',
          totalQuantity: Math.round(i.totalQuantity * 100) / 100,
          totalCost: Math.round((i.totalCost || 0) * 100) / 100,
          unit: i.unit,
          count: i.count,
        })),
        repeatedWasteIngredients,
        purchaseAnalysis: purchaseAgg.map((p) => ({
          supplier: p._id || 'Unspecified Supplier',
          deliveriesCount: p.deliveriesCount,
          totalReceivedUnits: Math.round(p.totalReceivedUnits * 100) / 100,
          totalPurchaseCost: Math.round((p.totalPurchaseCost || 0) * 100) / 100,
        })),
        usageTrends: usageTrendsAgg.map((u) => ({
          ingredientId: u._id,
          name: u.ingredient?.name || 'Unknown',
          totalUsed: Math.round(u.totalUsed * 100) / 100,
          usageCount: u.usageCount,
          unit: u.unit,
        })),
        branchComparison: Array.from(branchStatsMap.values()),
        movementsByType: movementsSummary.map((m) => ({
          type: m._id,
          count: m.count,
          totalQuantity: Math.round(m.totalQuantity * 100) / 100,
        })),
        inventoryByCategory: inventoryByCategory.map((c) => ({
          category: c._id,
          batchCount: c.batchCount,
          totalUnits: Math.round(c.totalUnits * 100) / 100,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

// 2. Export Inventory CSV
reportsRouter.get('/export/inventory.csv', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const batches = await InventoryBatchModel.find({ organizationId: orgId })
      .populate('ingredientId', 'name category baseUnit supplier')
      .sort({ receivedAt: -1 })
      .lean()
      .exec();

    const headers = [
      'Batch Lot #,Ingredient,Category,Supplier,Delivery Ref,Available Stock,Received Stock,Unit,Unit Cost,Estimated Value,Location,Received Date,Recorded Date,Date Label Type,Status,Notes',
    ];

    const rows = batches.map((b) => {
      const ing = b.ingredientId as any;
      const recDate = b.operatorRecordedDate
        ? new Date(b.operatorRecordedDate).toISOString().slice(0, 10)
        : '';
      const unitCost = b.unitCost ?? 0;
      const estValue = Math.round(b.currentQuantity * unitCost * 100) / 100;
      return `"${b.batchNumber}","${ing?.name || ''}","${ing?.category || ''}","${b.supplier || ing?.supplier || ''}","${b.deliveryReference || ''}",${b.currentQuantity},${b.receivedQuantity},"${b.unit}",${unitCost},${estValue},"${b.location}","${new Date(b.receivedAt).toISOString().slice(0, 10)}","${recDate}","${b.dateLabelType}","${b.status}","${(b.notes || '').replace(/"/g, '""')}"`;
    });

    const csvData = [headers, ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="freshloop_inventory.csv"');
    res.status(200).send(csvData);
  } catch (error) {
    next(error);
  }
});

// 3. Supported Future POS Providers Specification
reportsRouter.get('/pos-providers', (_req: Request, res: Response) => {
  res.json({
    success: true,
    notice: 'POS integrations are architecture-ready only. No live POS credentials are connected in MVP.',
    data: SUPPORTED_POS_PROVIDERS,
  });
});

// 4. Monthly Business Performance & Financial Intelligence
const monthlyQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  branchId: z.string().optional(),
});

async function resolveBranchName(orgId: mongoose.Types.ObjectId, branchId?: string): Promise<string | undefined> {
  if (!branchId) return undefined;
  if (!mongoose.Types.ObjectId.isValid(branchId)) {
    throw new BadRequestError('Invalid branchId');
  }
  const branch = await BranchModel.findOne({ _id: branchId, organizationId: orgId }).select('name').lean().exec();
  if (!branch) {
    throw new NotFoundError('Branch not found in this organization');
  }
  return branch.name;
}

reportsRouter.get(
  '/monthly',
  requirePermission('reports:view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = monthlyQuerySchema.parse(req.query);
      const orgId = req.organization!._id;
      const branchName = await resolveBranchName(orgId, q.branchId);
      const report = await generateMonthlyBusinessReport(orgId, q.month, q.branchId);
      res.json({
        success: true,
        data: {
          ...report,
          organizationName: req.organization!.name,
          branchName: branchName || 'All Branches',
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

const createExpenseSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  branchId: z.string().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(2).max(200),
  amount: z.number().min(0),
});

reportsRouter.post(
  '/monthly/expenses',
  requirePermission('reports:view'),
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = createExpenseSchema.parse(req.body);
      const orgId = req.organization!._id;
      if (body.branchId) {
        await resolveBranchName(orgId, body.branchId);
      }
      const created = await OperatingExpenseModel.create({
        organizationId: orgId,
        branchId: body.branchId && mongoose.Types.ObjectId.isValid(body.branchId) ? body.branchId : null,
        month: body.month,
        category: body.category,
        description: body.description,
        amount: body.amount,
        recordedBy: req.user!._id,
      });
      res.status(201).json({
        success: true,
        data: {
          id: created._id.toString(),
          month: created.month,
          category: created.category,
          description: created.description,
          amount: created.amount,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

reportsRouter.delete(
  '/monthly/expenses/:id',
  requirePermission('reports:view'),
  requireRole(['owner', 'admin', 'manager']),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.organization!._id;
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        throw new BadRequestError('Invalid expense ID');
      }
      const deleted = await OperatingExpenseModel.findOneAndDelete({
        _id: req.params.id,
        organizationId: orgId,
      }).exec();
      if (!deleted) {
        throw new NotFoundError('Operating expense entry not found');
      }
      res.json({ success: true, message: 'Operating expense deleted' });
    } catch (error) {
      next(error);
    }
  }
);

reportsRouter.get(
  '/monthly/pdf',
  requirePermission('reports:export'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = monthlyQuerySchema.parse(req.query);
      const orgId = req.organization!._id;
      const branchName = (await resolveBranchName(orgId, q.branchId)) || 'All Branches';
      const report = await generateMonthlyBusinessReport(orgId, q.month, q.branchId);
      const inr = (n: number | null) =>
        n === null ? 'Unavailable' : `INR ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
      const fmtPct = (p: number | null) => (p === null ? 'No prior baseline' : `${p > 0 ? '+' : ''}${p}% vs ${report.previousMonth}`);

      const generatedAtIst = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

      const lines: PdfLine[] = [
        { text: 'FreshLoop - Monthly Business Performance & Financial Intelligence', size: 15, bold: true, spacingAfter: 4 },
        { text: `Organisation: ${req.organization!.name} | Branch: ${branchName}`, size: 10, bold: true },
        { text: `Reporting Month: ${report.month} (${report.current.startDateStr} to ${report.current.endDateStr}) | Generated: ${generatedAtIst} IST`, size: 9, spacingAfter: 8 },

        { text: '1. Executive & Financial Overview', size: 12, bold: true, spacingAfter: 3 },
        { text: `Total Recorded Revenue: ${inr(report.current.revenue.totalRecordedRevenue)} (${fmtPct(report.comparison.revenueChangePct)})` },
        { text: `  - Itemized Sales Records: ${inr(report.current.revenue.salesRecordsRevenue)} | Day Close Fallback: ${inr(report.current.revenue.dayCloseFallbackRevenue)}` },
        { text: `Food Purchasing Spend (Confirmed): ${inr(report.current.purchasing.totalPurchasingSpend)} (${report.current.purchasing.purchaseCount} invoices, ${fmtPct(report.comparison.purchasingChangePct)})` },
        { text: `Logged Operating Expenses: ${inr(report.current.operatingExpenses.totalOperatingExpenses)} (${report.current.operatingExpenses.entryCount} entries)` },
        { text: `Total Recorded Expenses: ${inr(report.current.expensesSummary.totalRecordedExpenses)} (${fmtPct(report.comparison.expensesChangePct)})` },
        { text: `${report.accountingNotes.operatingResultLabel}: ${inr(report.current.expensesSummary.estimatedOperatingResult)}`, bold: true, spacingAfter: 6 },

        { text: '2. Purchasing & Supplier Spending', size: 12, bold: true, spacingAfter: 3 },
        ...(report.current.purchasing.supplierBreakdown.length > 0
          ? report.current.purchasing.supplierBreakdown.slice(0, 8).map((s) => ({
              text: `* ${s.supplierName}: ${inr(s.totalSpend)} (${s.invoiceCount} invoice(s))`,
            }))
          : [{ text: '* No confirmed supplier purchases recorded for this month.' }]),
        { text: '', spacingAfter: 4 },

        { text: '3. Food Waste & Inventory Valuation', size: 12, bold: true, spacingAfter: 3 },
        { text: `Recorded Waste Cost: ${inr(report.current.waste.totalWasteCost)} (${report.current.waste.wasteEventCount} events, ${fmtPct(report.comparison.wasteCostChangePct)})` },
        { text: `Current Active Inventory Valuation: ${inr(report.inventoryValuation.currentActiveInventoryValue)} across ${report.inventoryValuation.activeBatchCount} active batch(es)` },
        { text: `Low-Stock Ingredients: ${report.inventoryValuation.lowStockCount}` },
        ...(report.current.waste.topIngredients.slice(0, 5).map((w) => ({
          text: `* Top Waste: ${w.ingredientName} - ${w.totalQuantity} ${w.unit} (${inr(w.totalCost)})`,
        }))),
        { text: '', spacingAfter: 4 },

        { text: '4. Sustainability & Community Food Recovery', size: 12, bold: true, spacingAfter: 3 },
        { text: `Surplus Published: ${report.current.recovery.surplusPublishedQuantity} units across ${report.current.recovery.surplusListingsCount} listing(s)` },
        { text: `Verified Food Collected by NGOs: ${report.current.recovery.totalCollectedQuantity} units (${report.current.recovery.collectionsCompletedCount} collection(s), ${fmtPct(report.comparison.recoveryChangePct)})`, spacingAfter: 6 },

        { text: '5. AI-Supported Operational Recommendations', size: 12, bold: true, spacingAfter: 3 },
        ...report.insights.map((ins) => ({
          text: `* [${ins.dataPeriod}] ${ins.title}: ${ins.explanation} Recommendation: ${ins.recommendation}`,
        })),
        { text: '', spacingAfter: 4 },

        { text: '6. Data Quality & Accounting Disclaimers', size: 11, bold: true, spacingAfter: 2 },
        { text: `* ${report.accountingNotes.noDoubleCountingPolicy}`, size: 9 },
        { text: `* ${report.accountingNotes.revenueSourcePolicy}`, size: 9 },
        ...(report.dataQuality.missingInformation.length > 0
          ? report.dataQuality.missingInformation.map((m) => ({ text: `* Data Note: ${m}`, size: 9 }))
          : [{ text: '* All core revenue, purchasing, and operating expense categories have recorded entries for this month.', size: 9 }]),
      ];

      const pdfBuffer = buildPdfBuffer(lines);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="freshloop-monthly-report-${report.month}.pdf"`);
      res.status(200).send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  }
);
