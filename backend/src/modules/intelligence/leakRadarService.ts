import mongoose from 'mongoose';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { SpotCountModel } from '../spot-counts/SpotCount.model.js';
import { ReceivingCheckModel } from '../receiving/ReceivingCheck.model.js';
import { SalesRecordModel } from '../sales/SalesRecord.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';

export const FORBIDDEN_ACCUSATORY_TERMS = [
  'theft',
  'steal',
  'stealing',
  'stolen',
  'fraud',
  'embezzle',
  'dishonest',
  'culprit',
  'guilty',
  'sabotage',
  'thief',
] as const;

export function containsAccusatoryLanguage(text: string): boolean {
  const lower = (text || '').toLowerCase();
  return FORBIDDEN_ACCUSATORY_TERMS.some((term) => new RegExp(`\\b${term}\\b`, 'i').test(lower));
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function mad(values: number[], med?: number): number {
  if (values.length === 0) return 0;
  const m = med ?? median(values);
  const deviations = values.map((v) => Math.abs(v - m));
  return median(deviations);
}

export interface PriceSpikeWarning {
  ingredientId: string;
  ingredientName: string;
  supplierName: string;
  currentPrice: number;
  previousMedianPrice: number;
  percentIncrease: number;
  sampleSize: number;
  confidence: 'high' | 'medium' | 'insufficient_data';
  evidenceRefs: Array<{ type: string; id: string; label: string }>;
  note: string;
}

export interface LeakRadarFinding {
  id: string;
  category:
    | 'price_increase'
    | 'repeated_waste'
    | 'stock_count_variance'
    | 'supplier_shortfall'
    | 'unusual_spending'
    | 'incomplete_mapping';
  title: string;
  certainty: 'confirmed' | 'estimated';
  confidence: 'high' | 'medium' | 'low';
  whatChanged: string;
  whyFlagged: string;
  evidence: Array<{ type: string; id?: string; label: string }>;
  possibleFactors: string[];
  whatRemainsUnexplained: string;
  nextStep: string;
  impactAmount?: number;
  link: string;
}

export async function computePriceSpikes(orgId: mongoose.Types.ObjectId): Promise<PriceSpikeWarning[]> {
  const [purchases, batches, ingredients] = await Promise.all([
    PurchaseModel.find({ organizationId: orgId, status: 'confirmed' }).sort({ invoiceDate: -1 }).lean().exec(),
    InventoryBatchModel.find({ organizationId: orgId, unitCost: { $gt: 0 } }).sort({ receivedAt: -1 }).lean().exec(),
    IngredientModel.find({ organizationId: orgId, archivedAt: null }).lean().exec(),
  ]);

  const ingNameMap = new Map(ingredients.map((i) => [i._id.toString(), i.name]));

  // Collect comparable price points per ingredientId
  const priceHistory = new Map<
    string,
    Array<{ rate: number; date: Date; supplier: string; refType: string; refId: string; label: string }>
  >();

  for (const p of purchases) {
    for (const line of p.lineItems || []) {
      if (!line.ingredientId || line.rate <= 0) continue;
      const key = line.ingredientId.toString();
      if (!priceHistory.has(key)) priceHistory.set(key, []);
      priceHistory.get(key)!.push({
        rate: line.rate,
        date: new Date(p.invoiceDate),
        supplier: p.supplierName,
        refType: 'Purchase',
        refId: p._id.toString(),
        label: `Invoice ${p.invoiceNumber} (${p.supplierName})`,
      });
    }
  }

  for (const b of batches) {
    if (!b.ingredientId || !b.unitCost || b.unitCost <= 0) continue;
    const key = b.ingredientId.toString();
    if (!priceHistory.has(key)) priceHistory.set(key, []);
    // Avoid double-counting if batch came from a confirmed purchase already in priceHistory
    const existing = priceHistory.get(key)!;
    const alreadyHasRef = b.deliveryReference && existing.some((e) => e.label.includes(b.deliveryReference!));
    if (!alreadyHasRef) {
      existing.push({
        rate: b.unitCost,
        date: new Date(b.receivedAt),
        supplier: b.supplier || 'Recorded Supplier',
        refType: 'InventoryBatch',
        refId: b._id.toString(),
        label: `Batch ${b.batchNumber} (${b.supplier || 'Supplier'})`,
      });
    }
  }

  const warnings: PriceSpikeWarning[] = [];

  for (const [ingId, entries] of priceHistory.entries()) {
    entries.sort((a, b) => b.date.getTime() - a.date.getTime());
    if (entries.length < 3) continue; // Require at least 3 comparable receipts

    const latest = entries[0];
    const historicalRates = entries.slice(1).map((e) => e.rate);
    const prevMedian = median(historicalRates);
    if (prevMedian <= 0) continue;

    const pctDiff = ((latest.rate - prevMedian) / prevMedian) * 100;
    if (pctDiff >= 15) {
      warnings.push({
        ingredientId: ingId,
        ingredientName: ingNameMap.get(ingId) || 'Ingredient',
        supplierName: latest.supplier,
        currentPrice: Math.round(latest.rate * 100) / 100,
        previousMedianPrice: Math.round(prevMedian * 100) / 100,
        percentIncrease: Math.round(pctDiff * 10) / 10,
        sampleSize: entries.length,
        confidence: entries.length >= 5 ? 'high' : 'medium',
        evidenceRefs: entries.slice(0, 4).map((e) => ({
          type: e.refType,
          id: e.refId,
          label: `${e.label}: ${e.rate}`,
        })),
        note: 'Based solely on this kitchen’s recorded purchase receipts (not market-wide pricing).',
      });
    }
  }

  return warnings.sort((a, b) => b.percentIncrease - a.percentIncrease);
}

export async function computeLeakRadar(orgId: mongoose.Types.ObjectId) {
  const now = Date.now();
  const last14d = new Date(now - 14 * 86400000);
  const prev56d = new Date(now - 70 * 86400000);

  const [priceSpikes, wasteEvents, spotCounts, receivingChecks, purchases, salesRecords, ingredients] =
    await Promise.all([
      computePriceSpikes(orgId),
      WasteEventModel.find({ organizationId: orgId, recordedAt: { $gte: prev56d } })
        .populate('ingredientId', 'name baseUnit')
        .lean()
        .exec(),
      SpotCountModel.find({ organizationId: orgId, status: 'confirmed', confirmedAt: { $gte: prev56d } })
        .lean()
        .exec(),
      ReceivingCheckModel.find({ organizationId: orgId, checkedAt: { $gte: prev56d } })
        .lean()
        .exec(),
      PurchaseModel.find({ organizationId: orgId, status: 'confirmed', invoiceDate: { $gte: prev56d } })
        .lean()
        .exec(),
      SalesRecordModel.find({ organizationId: orgId }).limit(100).lean().exec(),
      IngredientModel.find({ organizationId: orgId, archivedAt: null }).lean().exec(),
    ]);

  const findings: LeakRadarFinding[] = [];
  const missingData: string[] = [];

  if (purchases.length < 3) missingData.push('At least 3 confirmed purchase invoices for spending/price baselines');
  if (spotCounts.length < 2) missingData.push('At least 2 confirmed spot-counts to detect recurring count variances');
  if (salesRecords.length === 0) missingData.push('Sales records for recipe-to-ingredient usage coverage');

  // 1. Price-spike findings (Estimated)
  for (const spike of priceSpikes.slice(0, 3)) {
    findings.push({
      id: `price-spike-${spike.ingredientId}`,
      category: 'price_increase',
      title: `${spike.ingredientName} purchase rate rose ${spike.percentIncrease}%`,
      certainty: 'estimated',
      confidence: spike.confidence === 'insufficient_data' ? 'low' : spike.confidence,
      whatChanged: `Latest unit rate is ${spike.currentPrice} compared to a prior median of ${spike.previousMedianPrice} across ${spike.sampleSize} receipts.`,
      whyFlagged: `Exceeds 15% threshold above historical median at ${spike.supplierName}.`,
      evidence: spike.evidenceRefs,
      possibleFactors: [
        'Seasonal supply shift or grade change',
        'Supplier rate revision without prior notice',
        'Pack-size or unit conversion difference on invoice',
      ],
      whatRemainsUnexplained: 'Whether alternate suppliers offer lower rates for the same grade.',
      nextStep: 'Review recent invoices and compare quotes with a secondary supplier.',
      link: '/app/purchases',
    });
  }

  // 2. Confirmed Receiving Shortfalls
  const discrepancyChecks = receivingChecks.filter((c) => c.hasDiscrepancy);
  if (discrepancyChecks.length > 0) {
    const bySupplier = new Map<string, typeof discrepancyChecks>();
    for (const c of discrepancyChecks) {
      const key = c.supplierName;
      if (!bySupplier.has(key)) bySupplier.set(key, []);
      bySupplier.get(key)!.push(c);
    }

    for (const [supplierName, list] of bySupplier.entries()) {
      const totalShortfallUnits = list.reduce(
        (sum, c) =>
          sum +
          (c.items || []).reduce((s: number, i: any) => s + (i.discrepancyQty < 0 ? Math.abs(i.discrepancyQty) : 0), 0),
        0
      );
      findings.push({
        id: `shortfall-${supplierName.replace(/\s+/g, '-').toLowerCase()}`,
        category: 'supplier_shortfall',
        title: `Receiving discrepancies recorded for ${supplierName}`,
        certainty: 'confirmed',
        confidence: list.length >= 2 ? 'high' : 'medium',
        whatChanged: `${list.length} delivery check(s) recorded quantity shortfalls totaling ${Math.round(totalShortfallUnits * 100) / 100} units.`,
        whyFlagged: 'Billed invoice quantities exceeded physically received quantities.',
        evidence: list.slice(0, 4).map((c) => ({
          type: 'ReceivingCheck',
          id: c._id.toString(),
          label: `${c.invoiceNumber || 'Delivery'} (${c.resolutionStatus})`,
        })),
        possibleFactors: [
          'Partial dispatch or weighing difference at supplier dock',
          'Damaged cartons removed during delivery check',
        ],
        whatRemainsUnexplained: 'Whether supplier credit notes have been settled for open discrepancies.',
        nextStep: 'Open Receiving Checks to request or settle supplier credits.',
        link: '/app/receiving',
      });
    }
  }

  // 3. Repeated Negative Spot-Count Variance (Confirmed adjustments)
  const negVarianceByIng = new Map<string, { name: string; unit: string; count: number; totalVar: number; refs: any[] }>();
  for (const sc of spotCounts) {
    for (const item of sc.items || []) {
      if (item.varianceQty !== null && item.varianceQty < 0) {
        const key = item.ingredientId.toString();
        if (!negVarianceByIng.has(key)) {
          negVarianceByIng.set(key, { name: item.ingredientName, unit: item.unit, count: 0, totalVar: 0, refs: [] });
        }
        const entry = negVarianceByIng.get(key)!;
        entry.count++;
        entry.totalVar += Math.abs(item.varianceQty);
        entry.refs.push({ type: 'SpotCount', id: sc._id.toString(), label: `${sc.title}: ${item.varianceQty} ${item.unit}` });
      }
    }
  }

  for (const [ingId, info] of negVarianceByIng.entries()) {
    if (info.count >= 2) {
      findings.push({
        id: `spot-var-${ingId}`,
        category: 'stock_count_variance',
        title: `Repeated negative spot-count variance for ${info.name}`,
        certainty: 'confirmed',
        confidence: info.count >= 3 ? 'high' : 'medium',
        whatChanged: `${info.count} spot-counts showed less stock on hand than expected (total ${Math.round(info.totalVar * 100) / 100} ${info.unit}).`,
        whyFlagged: 'Recurring negative stock-count variance detected across physical audits.',
        evidence: info.refs.slice(0, 4),
        possibleFactors: [
          'Unrecorded kitchen usage or portioning differences',
          'Measurement or unit conversion differences',
          'Unlogged spoilage or receiving discrepancies',
        ],
        whatRemainsUnexplained: 'Exact share between unrecorded prep usage and portioning variance.',
        nextStep: 'Review portioning scoops/ladles and verify recent receiving checks.',
        link: '/app/spot-counts',
      });
    }
  }

  // 4. Repeated Waste Concentration (Confirmed waste)
  const recentWaste = wasteEvents.filter((w) => new Date(w.recordedAt) >= last14d);
  const wasteByIng = new Map<string, { name: string; count: number; cost: number; qty: number; unit: string; refs: any[] }>();
  for (const w of recentWaste) {
    const ing = w.ingredientId as any;
    const key = ing?._id?.toString() || String(w.ingredientId);
    if (!wasteByIng.has(key)) {
      wasteByIng.set(key, { name: ing?.name || 'Ingredient', count: 0, cost: 0, qty: 0, unit: w.unit, refs: [] });
    }
    const e = wasteByIng.get(key)!;
    e.count++;
    e.cost += w.estimatedCost || 0;
    e.qty += w.quantity;
    e.refs.push({ type: 'WasteEvent', id: w._id.toString(), label: `${w.quantity} ${w.unit} (${w.reason})` });
  }

  for (const [ingId, info] of wasteByIng.entries()) {
    if (info.count >= 2 || info.cost >= 300) {
      findings.push({
        id: `waste-conc-${ingId}`,
        category: 'repeated_waste',
        title: `Waste concentration on ${info.name}`,
        certainty: 'confirmed',
        confidence: info.count >= 3 ? 'high' : 'medium',
        whatChanged: `${info.count} waste event(s) in the last 14 days totaling ${Math.round(info.qty * 100) / 100} ${info.unit}.`,
        whyFlagged: 'Repeated waste concentration detected in recent kitchen logs.',
        evidence: info.refs.slice(0, 4),
        possibleFactors: [
          'Batch prep quantities exceeding weekday demand',
          'Storage temperature or container rotation gaps',
        ],
        whatRemainsUnexplained: 'Whether prep batch sizes can be split into two smaller runs.',
        nextStep: 'Check Prep Planner and reduce opening prep batch size for this item.',
        impactAmount: Math.round(info.cost * 100) / 100,
        link: '/app/waste',
      });
    }
  }

  const confirmedSummary = {
    recordedWasteCost14d: Math.round(recentWaste.reduce((s, w) => s + (w.estimatedCost || 0), 0) * 100) / 100,
    discrepancyEventsCount: discrepancyChecks.length,
    spotCountAdjustmentsCount: Array.from(negVarianceByIng.values()).reduce((s, v) => s + v.count, 0),
  };

  return {
    findings,
    confirmedSummary,
    missingData,
    coverage: {
      ingredientsCount: ingredients.length,
      confirmedPurchasesCount: purchases.length,
      spotCountsCount: spotCounts.length,
      receivingChecksCount: receivingChecks.length,
      salesRecordsCount: salesRecords.length,
    },
    generatedAt: new Date().toISOString(),
  };
}
