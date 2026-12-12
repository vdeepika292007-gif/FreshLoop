import mongoose from 'mongoose';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { PurchaseModel } from '../purchases/Purchase.model.js';
import { BranchModel } from '../branches/Branch.model.js';
import { containsAccusatoryLanguage } from './leakRadarService.js';

export type ConfidenceLevel = 'high' | 'moderate' | 'limited_data' | 'not_enough_data';

export interface SmartOpsResult {
  scope: {
    branchId: string | null;
    scopeLabel: string;
    note: string;
  };
  inventoryIntelligence: {
    lowStockPredictions: Array<{
      ingredientId: string;
      ingredientName: string;
      unit: string;
      currentOnHand: number;
      minStockLevel: number;
      avgDailyUsage: number | null;
      estimatedDaysRemaining: number | null;
      confidence: ConfidenceLevel;
      explanation: string;
      suggestedAction: string;
      link: string;
    }>;
    expiryRisks: Array<{
      batchId: string;
      batchNumber: string;
      ingredientName: string;
      quantity: number;
      unit: string;
      daysUntilDate: number;
      dateLabelType: string;
      location: string;
      confidence: ConfidenceLevel;
      suggestedAction: string;
      link: string;
    }>;
    unusualMovements: Array<{
      ingredientId: string;
      ingredientName: string;
      adjustmentCount30d: number;
      totalAdjustedQty: number;
      unit: string;
      confidence: ConfidenceLevel;
      explanation: string;
      suggestedAction: string;
      link: string;
    }>;
  };
  wasteIntelligence: {
    status: 'ready' | 'not_enough_data';
    confidence: ConfidenceLevel;
    current30dCost: number;
    prior30dCost: number | null;
    current30dEvents: number;
    projectedNext7dCost: number | null;
    topWastedIngredients: Array<{
      ingredientName: string;
      totalQuantity: number;
      unit: string;
      totalCost: number;
      topReason: string;
      eventCount: number;
    }>;
    whatPredicted: string;
    whyPredicted: string;
    limitations: string;
    suggestedAction: string;
  };
  purchaseRecommendations: Array<{
    ingredientId: string;
    ingredientName: string;
    action: 'replenish' | 'hold_reorder';
    currentOnHand: number;
    minStockLevel: number;
    unit: string;
    suggestedReviewQty: number | null;
    lastSupplierName?: string;
    confidence: ConfidenceLevel;
    basis: string;
    link: string;
  }>;
  surplusSuggestions: Array<{
    batchId: string;
    batchNumber: string;
    ingredientName: string;
    quantity: number;
    unit: string;
    daysUntilDate: number;
    confidence: ConfidenceLevel;
    explanation: string;
    safetyNotice: string;
    link: string;
  }>;
}

export async function computeSmartOpsIntelligence(
  orgId: mongoose.Types.ObjectId,
  branchId?: string | null
): Promise<SmartOpsResult> {
  let resolvedBranchId: mongoose.Types.ObjectId | null = null;
  let scopeLabel = 'All Branches (Organisation-Wide)';

  if (branchId && branchId !== 'all' && mongoose.Types.ObjectId.isValid(branchId)) {
    const branch = await BranchModel.findOne({ _id: branchId, organizationId: orgId }).select('name').lean().exec();
    if (branch) {
      resolvedBranchId = new mongoose.Types.ObjectId(branchId);
      scopeLabel = branch.name;
    }
  }

  const branchMatch = resolvedBranchId ? { branchId: resolvedBranchId } : {};
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 86400000);
  const fiveDaysFromNow = new Date(now.getTime() + 5 * 86400000);

  const [ingredients, activeBatches, movements30d, waste60d, recentPurchases] = await Promise.all([
    IngredientModel.find({ organizationId: orgId, archivedAt: null }).lean().exec(),
    InventoryBatchModel.find({ organizationId: orgId, ...branchMatch, status: 'active', currentQuantity: { $gt: 0 } })
      .sort({ operatorRecordedDate: 1, receivedAt: 1 })
      .lean()
      .exec(),
    StockMovementModel.find({ organizationId: orgId, ...branchMatch, occurredAt: { $gte: thirtyDaysAgo } }).lean().exec(),
    WasteEventModel.find({ organizationId: orgId, ...branchMatch, recordedAt: { $gte: sixtyDaysAgo } })
      .populate('ingredientId', 'name baseUnit')
      .lean()
      .exec(),
    PurchaseModel.find({ organizationId: orgId, ...branchMatch, status: 'confirmed' })
      .sort({ invoiceDate: -1 })
      .limit(50)
      .lean()
      .exec(),
  ]);

  const ingMap = new Map(ingredients.map((i) => [i._id.toString(), i]));

  // Aggregate on-hand stock per ingredient
  const onHandMap = new Map<string, number>();
  for (const b of activeBatches) {
    const k = b.ingredientId.toString();
    onHandMap.set(k, Math.round(((onHandMap.get(k) || 0) + b.currentQuantity) * 1000) / 1000);
  }

  // Usage & adjustment stats per ingredient over 30d
  const outboundStats = new Map<string, { qty: number; count: number }>();
  const adjustStats = new Map<string, { qty: number; count: number }>();
  for (const m of movements30d) {
    const k = m.ingredientId.toString();
    if (m.type === 'use' || m.type === 'waste') {
      const prev = outboundStats.get(k) || { qty: 0, count: 0 };
      outboundStats.set(k, { qty: prev.qty + m.quantity, count: prev.count + 1 });
    } else if (m.type === 'adjust') {
      const prev = adjustStats.get(k) || { qty: 0, count: 0 };
      adjustStats.set(k, { qty: prev.qty + m.quantity, count: prev.count + 1 });
    }
  }

  // Last known supplier per ingredient
  const lastSupplierMap = new Map<string, string>();
  for (const p of recentPurchases) {
    for (const line of p.lineItems || []) {
      if (line.ingredientId && !lastSupplierMap.has(line.ingredientId.toString())) {
        lastSupplierMap.set(line.ingredientId.toString(), p.supplierName);
      }
    }
  }

  // 1. Low-stock & run-out predictions
  const lowStockPredictions: SmartOpsResult['inventoryIntelligence']['lowStockPredictions'] = [];
  const purchaseRecommendations: SmartOpsResult['purchaseRecommendations'] = [];
  const expiringIngIds = new Set<string>();

  for (const b of activeBatches) {
    if (b.operatorRecordedDate && new Date(b.operatorRecordedDate) <= fiveDaysFromNow) {
      expiringIngIds.add(b.ingredientId.toString());
    }
  }

  for (const ing of ingredients) {
    const idStr = ing._id.toString();
    const onHand = onHandMap.get(idStr) || 0;
    const minLevel = ing.minStockLevel || 0;
    const usage = outboundStats.get(idStr);
    const hasUsageHistory = Boolean(usage && usage.count >= 3 && usage.qty > 0);
    const avgDailyUsage = hasUsageHistory ? Math.round((usage!.qty / 30) * 100) / 100 : null;
    const estDays = avgDailyUsage && avgDailyUsage > 0 ? Math.round((onHand / avgDailyUsage) * 10) / 10 : null;
    const confidence: ConfidenceLevel = hasUsageHistory ? (usage!.count >= 8 ? 'high' : 'moderate') : minLevel > 0 ? 'limited_data' : 'not_enough_data';

    if ((minLevel > 0 && onHand <= minLevel) || (estDays !== null && estDays <= 4)) {
      lowStockPredictions.push({
        ingredientId: idStr,
        ingredientName: ing.name,
        unit: ing.baseUnit,
        currentOnHand: onHand,
        minStockLevel: minLevel,
        avgDailyUsage,
        estimatedDaysRemaining: estDays,
        confidence,
        explanation:
          estDays !== null
            ? `On-hand (${onHand} ${ing.baseUnit}) may cover ~${estDays} days at recent usage (~${avgDailyUsage} ${ing.baseUnit}/day).`
            : `On-hand (${onHand} ${ing.baseUnit}) is at or below minimum stock (${minLevel} ${ing.baseUnit}).`,
        suggestedAction: 'Review stock and create a purchase draft if replenishment is needed.',
        link: '/app/purchases',
      });

      if (!expiringIngIds.has(idStr)) {
        const targetQty = Math.max(minLevel * 2 - onHand, minLevel || 5);
        purchaseRecommendations.push({
          ingredientId: idStr,
          ingredientName: ing.name,
          action: 'replenish',
          currentOnHand: onHand,
          minStockLevel: minLevel,
          unit: ing.baseUnit,
          suggestedReviewQty: Math.round(targetQty * 100) / 100,
          lastSupplierName: lastSupplierMap.get(idStr) || ing.supplier || undefined,
          confidence,
          basis: `Stock (${onHand} ${ing.baseUnit}) is below target buffer; review before placing order.`,
          link: '/app/purchases',
        });
      }
    } else if (minLevel > 0 && onHand >= minLevel * 4) {
      purchaseRecommendations.push({
        ingredientId: idStr,
        ingredientName: ing.name,
        action: 'hold_reorder',
        currentOnHand: onHand,
        minStockLevel: minLevel,
        unit: ing.baseUnit,
        suggestedReviewQty: 0,
        lastSupplierName: lastSupplierMap.get(idStr) || ing.supplier || undefined,
        confidence: 'moderate',
        basis: `Current stock (${onHand} ${ing.baseUnit}) is >= 4x minimum level (${minLevel} ${ing.baseUnit}); hold reordering to avoid overstock.`,
        link: '/app/batches',
      });
    }
  }

  // 2. FEFO Expiry Intelligence & Surplus Recovery Candidates
  const expiryRisks: SmartOpsResult['inventoryIntelligence']['expiryRisks'] = [];
  const surplusSuggestions: SmartOpsResult['surplusSuggestions'] = [];

  for (const b of activeBatches) {
    if (!b.operatorRecordedDate) continue;
    const ing = ingMap.get(b.ingredientId.toString());
    if (!ing) continue;
    const diffDays = Math.ceil((new Date(b.operatorRecordedDate).getTime() - now.getTime()) / 86400000);
    if (diffDays <= 5) {
      expiryRisks.push({
        batchId: b._id.toString(),
        batchNumber: b.batchNumber,
        ingredientName: ing.name,
        quantity: b.currentQuantity,
        unit: b.unit,
        daysUntilDate: diffDays,
        dateLabelType: b.dateLabelType || 'Internal Review Date',
        location: b.location || 'Storage',
        confidence: 'high',
        suggestedAction: diffDays <= 1 ? 'Prioritise FEFO usage immediately or review for recovery.' : 'Schedule FEFO usage in upcoming prep.',
        link: '/app/alerts',
      });
    }
    if (diffDays >= 0 && diffDays <= 2 && b.currentQuantity >= 2) {
      surplusSuggestions.push({
        batchId: b._id.toString(),
        batchNumber: b.batchNumber,
        ingredientName: ing.name,
        quantity: b.currentQuantity,
        unit: b.unit,
        daysUntilDate: diffDays,
        confidence: 'moderate',
        explanation: `${b.currentQuantity} ${b.unit} of ${ing.name} (${b.batchNumber}) is within ${diffDays} day(s) of its recorded date.`,
        safetyNotice: 'Operator must verify food safety and storage eligibility before publishing. FreshLoop never auto-publishes or auto-reserves surplus.',
        link: '/app/community',
      });
    }
  }

  // 3. Unusual Stock Movement Intelligence (Neutral non-accusatory language)
  const unusualMovements: SmartOpsResult['inventoryIntelligence']['unusualMovements'] = [];
  for (const [ingId, st] of adjustStats.entries()) {
    if (st.count >= 2) {
      const ing = ingMap.get(ingId);
      if (!ing) continue;
      const explanation = `${st.count} stock-count/manual adjustments totalling ${Math.round(st.qty * 100) / 100} ${ing.baseUnit} recorded in the last 30 days. Possible factors include measurement differences, unrecorded prep usage, or receiving variances.`;
      if (!containsAccusatoryLanguage(explanation)) {
        unusualMovements.push({
          ingredientId: ingId,
          ingredientName: ing.name,
          adjustmentCount30d: st.count,
          totalAdjustedQty: Math.round(st.qty * 100) / 100,
          unit: ing.baseUnit,
          confidence: st.count >= 4 ? 'high' : 'moderate',
          explanation,
          suggestedAction: 'Run a blind physical Count Stock check and compare with recent deliveries.',
          link: '/app/spot-counts',
        });
      }
    }
  }

  // 4. Food Waste Prediction & Intelligence
  const recentWaste = waste60d.filter((w) => new Date(w.recordedAt) >= thirtyDaysAgo);
  const priorWaste = waste60d.filter((w) => new Date(w.recordedAt) < thirtyDaysAgo);
  const current30dCost = Math.round(recentWaste.reduce((s, w) => s + (w.estimatedCost || 0), 0) * 100) / 100;
  const prior30dCost = priorWaste.length > 0 ? Math.round(priorWaste.reduce((s, w) => s + (w.estimatedCost || 0), 0) * 100) / 100 : null;

  const wasteByIng = new Map<string, { name: string; unit: string; qty: number; cost: number; count: number; reasons: Record<string, number> }>();
  for (const w of recentWaste) {
    const ingObj = w.ingredientId as any;
    const key = ingObj?._id?.toString() || 'unknown';
    const cur = wasteByIng.get(key) || {
      name: ingObj?.name || 'Unknown',
      unit: w.unit,
      qty: 0,
      cost: 0,
      count: 0,
      reasons: {} as Record<string, number>,
    };
    cur.qty += w.quantity;
    cur.cost += w.estimatedCost || 0;
    cur.count += 1;
    const reasonKey = String(w.reason || 'Other');
    cur.reasons[reasonKey] = (cur.reasons[reasonKey] || 0) + 1;
    wasteByIng.set(key, cur);
  }

  const topWastedIngredients = Array.from(wasteByIng.values())
    .sort((a, b) => b.cost - a.cost || b.qty - a.qty)
    .slice(0, 5)
    .map((x) => {
      const topReason = Object.entries(x.reasons).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Other';
      return {
        ingredientName: x.name,
        totalQuantity: Math.round(x.qty * 100) / 100,
        unit: x.unit,
        totalCost: Math.round(x.cost * 100) / 100,
        topReason,
        eventCount: x.count,
      };
    });

  const hasEnoughWasteHistory = recentWaste.length >= 4;
  const projectedNext7dCost = hasEnoughWasteHistory ? Math.round((current30dCost / 30) * 7 * 100) / 100 : null;
  const wasteConfidence: ConfidenceLevel =
    recentWaste.length >= 10 ? 'high' : recentWaste.length >= 4 ? 'moderate' : recentWaste.length > 0 ? 'limited_data' : 'not_enough_data';

  return {
    scope: {
      branchId: resolvedBranchId ? resolvedBranchId.toString() : null,
      scopeLabel,
      note: 'All calculations use recorded database history only. No automatic stock, purchase, or surplus actions are taken.',
    },
    inventoryIntelligence: {
      lowStockPredictions: lowStockPredictions.slice(0, 8),
      expiryRisks: expiryRisks.slice(0, 8),
      unusualMovements: unusualMovements.slice(0, 6),
    },
    wasteIntelligence: {
      status: hasEnoughWasteHistory ? 'ready' : 'not_enough_data',
      confidence: wasteConfidence,
      current30dCost,
      prior30dCost,
      current30dEvents: recentWaste.length,
      projectedNext7dCost,
      topWastedIngredients,
      whatPredicted: hasEnoughWasteHistory
        ? `If recent 30-day patterns continue, next 7 days of waste may average ~${projectedNext7dCost} in estimated cost.`
        : 'Not enough data yet to project weekly waste.',
      whyPredicted: hasEnoughWasteHistory
        ? `Based on ${recentWaste.length} waste event(s) over the past 30 days${topWastedIngredients[0] ? `, led by ${topWastedIngredients[0].ingredientName} (${topWastedIngredients[0].topReason})` : ''}.`
        : 'At least 4 recorded waste events over the last 30 days are needed for a baseline projection.',
      limitations: 'Simple historical run-rate estimate only; does not account for unrecorded prep changes or upcoming menu changes.',
      suggestedAction: topWastedIngredients[0]
        ? `Review storage and prep quantities for ${topWastedIngredients[0].ingredientName}.`
        : 'Continue logging waste events consistently to build a 30-day baseline.',
    },
    purchaseRecommendations: purchaseRecommendations.slice(0, 8),
    surplusSuggestions: surplusSuggestions.slice(0, 5),
  };
}
