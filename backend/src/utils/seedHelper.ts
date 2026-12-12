import mongoose from 'mongoose';
import { IngredientModel } from '../modules/ingredients/Ingredient.model.js';
import { InventoryBatchModel } from '../modules/batches/Batch.model.js';
import { StockMovementModel } from '../modules/stock-movements/StockMovement.model.js';
import { WasteEventModel } from '../modules/waste-events/WasteEvent.model.js';
import { InsightRunModel } from '../modules/insights/InsightRun.model.js';
import { BranchModel } from '../modules/branches/Branch.model.js';
import { SupplierModel } from '../modules/suppliers/Supplier.model.js';
import { RecipeModel } from '../modules/recipes/Recipe.model.js';
import { AuditEventModel } from '../modules/audit/AuditEvent.model.js';
import { PurchaseModel } from '../modules/purchases/Purchase.model.js';
import { ReceivingCheckModel } from '../modules/receiving/ReceivingCheck.model.js';
import { SpotCountModel } from '../modules/spot-counts/SpotCount.model.js';
import { DayCloseModel } from '../modules/day-closes/DayClose.model.js';
import { SalesRecordModel } from '../modules/sales/SalesRecord.model.js';
import { RecommendationModel } from '../modules/intelligence/Recommendation.model.js';
import { SurplusItemModel } from '../modules/surplus/SurplusItem.model.js';
import { CommunityPartnerModel } from '../modules/surplus/Partner.model.js';
import { LeftoverModel } from '../modules/surplus/Leftover.model.js';
import { UtilityLogModel } from '../modules/sustainability/UtilityLog.model.js';
import { EquipmentModel, TemperatureLogModel, HoldTimerModel, OilLogModel, ComplianceDocModel } from '../modules/safety/SafetyModels.js';

export async function seedOrganizationData(
  orgId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId
): Promise<{
  ingredientsCount: number;
  suppliersCount: number;
  batchesCount: number;
  movementsCount: number;
  wasteCount: number;
}> {
  // Deterministically clear prior records ONLY for this target orgId
  await Promise.all([
    InventoryBatchModel.deleteMany({ organizationId: orgId }),
    StockMovementModel.deleteMany({ organizationId: orgId }),
    WasteEventModel.deleteMany({ organizationId: orgId }),
    IngredientModel.deleteMany({ organizationId: orgId }),
    InsightRunModel.deleteMany({ organizationId: orgId }),
    BranchModel.deleteMany({ organizationId: orgId }),
    SupplierModel.deleteMany({ organizationId: orgId }),
    RecipeModel.deleteMany({ organizationId: orgId }),
    AuditEventModel.deleteMany({ organizationId: orgId }),
    PurchaseModel.deleteMany({ organizationId: orgId }),
    ReceivingCheckModel.deleteMany({ organizationId: orgId }),
    SpotCountModel.deleteMany({ organizationId: orgId }),
    DayCloseModel.deleteMany({ organizationId: orgId }),
    SalesRecordModel.deleteMany({ organizationId: orgId }),
    RecommendationModel.deleteMany({ organizationId: orgId }),
    SurplusItemModel.deleteMany({ organizationId: orgId }),
    CommunityPartnerModel.deleteMany({ organizationId: orgId }),
    LeftoverModel.deleteMany({ organizationId: orgId }),
    UtilityLogModel.deleteMany({ organizationId: orgId }),
    EquipmentModel.deleteMany({ organizationId: orgId }),
    TemperatureLogModel.deleteMany({ organizationId: orgId }),
    HoldTimerModel.deleteMany({ organizationId: orgId }),
    OilLogModel.deleteMany({ organizationId: orgId }),
    ComplianceDocModel.deleteMany({ organizationId: orgId }),
  ]);

  const now = Date.now();
  const day = 86400000;

  // 1. Branches
  const mainBranch = await BranchModel.create({
    organizationId: orgId,
    name: 'Green Valley Main Kitchen [Sample]',
    code: 'GVB-MAIN',
    address: '42 Garden Boulevard, Culinary District',
    phone: '+1-555-0100',
    isDefault: true,
    isActive: true,
    createdBy: userId,
  });

  const annexBranch = await BranchModel.create({
    organizationId: orgId,
    name: 'Bistro Pastry & Prep Annex [Sample]',
    code: 'GVB-PREP',
    address: '44 Garden Boulevard, Unit B',
    phone: '+1-555-0102',
    isDefault: false,
    isActive: true,
    createdBy: userId,
  });

  // 2. Five Fictional Suppliers
  const suppliersData = [
    { name: 'FreshFarm Produce [Sample]', contactName: 'Elena Rostova (Demo)', email: 'orders@freshfarm-demo.example', phone: '+1-555-0111', category: 'Produce', leadTimeDays: 1, notes: 'Tomatoes, Onions, Potatoes, Capsicum, Carrots, Lettuce, Garlic, Ginger, Green chillies, Coriander' },
    { name: 'Daily Dairy Supplies [Sample]', contactName: 'Marcus Vance (Demo)', email: 'dairy@dailydairy-demo.example', phone: '+1-555-0112', category: 'Dairy', leadTimeDays: 1, notes: 'Milk, Paneer, Cheese, Butter, Cream' },
    { name: 'Royal Grains Wholesale [Sample]', contactName: 'Vikram Patel (Demo)', email: 'grains@royalgrains-demo.example', phone: '+1-555-0113', category: 'Dry Goods & Grains', leadTimeDays: 2, notes: 'Rice, Wheat flour, Cooking oil' },
    { name: 'City Meat & Poultry [Sample]', contactName: 'Carlos Mendez (Demo)', email: 'orders@citymeat-demo.example', phone: '+1-555-0114', category: 'Meat & Poultry', leadTimeDays: 1, notes: 'Fresh Chicken, Farm Eggs' },
    { name: 'GreenBasket Distributors [Sample]', contactName: 'Claire Dubois (Demo)', email: 'dispatch@greenbasket-demo.example', phone: '+1-555-0115', category: 'General', leadTimeDays: 2, notes: 'Backup pantry & dry goods distribution' },
  ];
  for (const s of suppliersData) {
    await SupplierModel.create({ ...s, organizationId: orgId, isActive: true, createdBy: userId });
  }

  // 3. Twenty Realistic Ingredients
  const ingredientsSpec = [
    { name: 'Tomatoes [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Cooler Rack 1 (12-14°C)', defaultUnitCost: 2.4, minStockLevel: 20 },
    { name: 'Onions [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Dry ventilated rack', defaultUnitCost: 1.8, minStockLevel: 15 },
    { name: 'Potatoes [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Dark cool dry bin', defaultUnitCost: 1.5, minStockLevel: 15 },
    { name: 'Rice [Sample]', category: 'Dry Goods & Grains', baseUnit: 'kg', supplier: 'Royal Grains Wholesale [Sample]', storageNotes: 'Sealed grain silo', defaultUnitCost: 3.2, minStockLevel: 20 },
    { name: 'Milk [Sample]', category: 'Dairy', baseUnit: 'liters', supplier: 'Daily Dairy Supplies [Sample]', storageNotes: 'Dairy chiller 2-4°C', defaultUnitCost: 1.9, minStockLevel: 15 },
    { name: 'Paneer [Sample]', category: 'Dairy', baseUnit: 'kg', supplier: 'Daily Dairy Supplies [Sample]', storageNotes: 'Chilled dairy tray 2-4°C', defaultUnitCost: 8.5, minStockLevel: 5 },
    { name: 'Cheese [Sample]', category: 'Dairy', baseUnit: 'kg', supplier: 'Daily Dairy Supplies [Sample]', storageNotes: 'Chilled dairy shelf 3°C', defaultUnitCost: 11.0, minStockLevel: 5 },
    { name: 'Cooking oil [Sample]', category: 'Dry Goods & Grains', baseUnit: 'liters', supplier: 'Royal Grains Wholesale [Sample]', storageNotes: 'Pantry shelf 2', defaultUnitCost: 4.5, minStockLevel: 10 },
    { name: 'Wheat flour [Sample]', category: 'Dry Goods & Grains', baseUnit: 'kg', supplier: 'Royal Grains Wholesale [Sample]', storageNotes: 'Dry airtight container', defaultUnitCost: 1.6, minStockLevel: 12 },
    { name: 'Capsicum [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Crisper cooler 4-6°C', defaultUnitCost: 3.1, minStockLevel: 6 },
    { name: 'Carrots [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Crisper drawer 3°C', defaultUnitCost: 2.0, minStockLevel: 8 },
    { name: 'Lettuce [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Crisper drawer 2-4°C', defaultUnitCost: 4.2, minStockLevel: 8 },
    { name: 'Chicken [Sample]', category: 'Meat & Poultry', baseUnit: 'kg', supplier: 'City Meat & Poultry [Sample]', storageNotes: 'Meat chiller 0-2°C', defaultUnitCost: 7.8, minStockLevel: 8 },
    { name: 'Eggs [Sample]', category: 'Dairy', baseUnit: 'count', supplier: 'City Meat & Poultry [Sample]', storageNotes: 'Egg rack cooler 4°C', defaultUnitCost: 0.28, minStockLevel: 60 },
    { name: 'Butter [Sample]', category: 'Dairy', baseUnit: 'kg', supplier: 'Daily Dairy Supplies [Sample]', storageNotes: 'Walk-in cooler 2-4°C', defaultUnitCost: 9.5, minStockLevel: 5 },
    { name: 'Cream [Sample]', category: 'Dairy', baseUnit: 'liters', supplier: 'Daily Dairy Supplies [Sample]', storageNotes: 'Dairy chiller 2-4°C', defaultUnitCost: 4.8, minStockLevel: 5 },
    { name: 'Garlic [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Dry ventilated basket', defaultUnitCost: 5.5, minStockLevel: 3 },
    { name: 'Ginger [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Dry cool rack', defaultUnitCost: 4.9, minStockLevel: 3 },
    { name: 'Green chillies [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Crisper cooler 4°C', defaultUnitCost: 3.8, minStockLevel: 2 },
    { name: 'Coriander [Sample]', category: 'Produce', baseUnit: 'kg', supplier: 'FreshFarm Produce [Sample]', storageNotes: 'Herb crisper 2-4°C', defaultUnitCost: 6.0, minStockLevel: 3 },
  ];

  const ings: Record<string, any> = {};
  for (const spec of ingredientsSpec) {
    const doc = await IngredientModel.create({ ...spec, organizationId: orgId, createdBy: userId });
    ings[spec.name.replace(' [Sample]', '')] = doc;
  }

  // Helper to create a fully reconciled batch + movements + waste events atomically
  let batchesCount = 0;
  let movementsCount = 0;
  let wasteCount = 0;

  async function buildReconciledBatch(opts: {
    ingName: string;
    batchNumber: string;
    branchId: mongoose.Types.ObjectId;
    location: string;
    deliveryRef: string;
    receivedQty: number;
    receivedDaysAgo: number;
    recordedDaysOffset: number;
    dateLabelType: 'Use By' | 'Best Before' | 'Received Date' | 'Custom Review Date';
    notes: string;
    uses?: Array<{ qty: number; daysAgo: number; reason: string }>;
    adjusts?: Array<{ delta: number; daysAgo: number; reason: string }>;
    wastes?: Array<{ qty: number; daysAgo: number; reason: 'Spoilage' | 'Preparation Waste' | 'Plate Waste' | 'Overproduction' | 'Damage / Spill' | 'Quality Review' | 'Other'; notes: string }>;
    transferOut?: { qty: number; toBranchId: mongoose.Types.ObjectId; daysAgo: number; reason: string };
  }) {
    const ing = ings[opts.ingName];
    const totalUsed = (opts.uses || []).reduce((s, u) => s + u.qty, 0);
    const totalAdj = (opts.adjusts || []).reduce((s, a) => s + a.delta, 0);
    const totalWasted = (opts.wastes || []).reduce((s, w) => s + w.qty, 0);
    const totalTransferred = opts.transferOut ? opts.transferOut.qty : 0;

    const currentQty = Math.round((opts.receivedQty - totalUsed + totalAdj - totalWasted - totalTransferred) * 100) / 100;
    const status = currentQty <= 0 ? 'depleted' : 'active';

    const batch = await InventoryBatchModel.create({
      organizationId: orgId,
      branchId: opts.branchId,
      ingredientId: ing._id,
      batchNumber: opts.batchNumber,
      receivedQuantity: opts.receivedQty,
      currentQuantity: Math.max(0, currentQty),
      unit: ing.baseUnit,
      location: opts.location,
      supplier: ing.supplier,
      deliveryReference: opts.deliveryRef,
      unitCost: ing.defaultUnitCost,
      receivedAt: new Date(now - opts.receivedDaysAgo * day),
      operatorRecordedDate: new Date(now + opts.recordedDaysOffset * day),
      dateLabelType: opts.dateLabelType,
      notes: opts.notes,
      status,
      createdBy: userId,
    });
    batchesCount++;

    // Initial receive movement
    await StockMovementModel.create({
      organizationId: orgId,
      branchId: opts.branchId,
      batchId: batch._id,
      ingredientId: ing._id,
      type: 'receive',
      quantity: opts.receivedQty,
      unit: ing.baseUnit,
      actorId: userId,
      occurredAt: new Date(now - opts.receivedDaysAgo * day),
      reason: `Stock Receiving (${ing.supplier}) [Sample]`,
      reference: opts.deliveryRef,
      source: 'manual',
    });
    movementsCount++;

    for (const u of opts.uses || []) {
      await StockMovementModel.create({
        organizationId: orgId,
        branchId: opts.branchId,
        batchId: batch._id,
        ingredientId: ing._id,
        type: 'use',
        quantity: u.qty,
        unit: ing.baseUnit,
        actorId: userId,
        occurredAt: new Date(now - u.daysAgo * day),
        reason: `${u.reason} [Sample]`,
        reference: opts.batchNumber,
        source: 'manual',
      });
      movementsCount++;
    }

    for (const a of opts.adjusts || []) {
      await StockMovementModel.create({
        organizationId: orgId,
        branchId: opts.branchId,
        batchId: batch._id,
        ingredientId: ing._id,
        type: 'adjust',
        quantity: Math.abs(a.delta),
        unit: ing.baseUnit,
        actorId: userId,
        occurredAt: new Date(now - a.daysAgo * day),
        reason: `[Physical Recount ${a.delta >= 0 ? '+' : ''}${a.delta}] ${a.reason} [Sample]`,
        reference: opts.batchNumber,
        source: 'manual',
      });
      movementsCount++;
    }

    for (const w of opts.wastes || []) {
      await StockMovementModel.create({
        organizationId: orgId,
        branchId: opts.branchId,
        batchId: batch._id,
        ingredientId: ing._id,
        type: 'waste',
        quantity: w.qty,
        unit: ing.baseUnit,
        actorId: userId,
        occurredAt: new Date(now - w.daysAgo * day),
        reason: `[WASTE: ${w.reason}] ${w.notes}`,
        reference: opts.batchNumber,
        source: 'manual',
      });
      movementsCount++;

      await WasteEventModel.create({
        organizationId: orgId,
        batchId: batch._id,
        ingredientId: ing._id,
        quantity: w.qty,
        unit: ing.baseUnit,
        unitCost: ing.defaultUnitCost,
        estimatedCost: Math.round(w.qty * ing.defaultUnitCost * 100) / 100,
        reason: w.reason,
        notes: w.notes,
        recordedAt: new Date(now - w.daysAgo * day),
        actorId: userId,
      });
      wasteCount++;
    }

    if (opts.transferOut) {
      await StockMovementModel.create({
        organizationId: orgId,
        branchId: opts.branchId,
        toBranchId: opts.transferOut.toBranchId,
        batchId: batch._id,
        ingredientId: ing._id,
        type: 'transfer',
        quantity: opts.transferOut.qty,
        unit: ing.baseUnit,
        actorId: userId,
        occurredAt: new Date(now - opts.transferOut.daysAgo * day),
        reason: `[TRANSFER OUT] ${opts.transferOut.reason} [Sample]`,
        reference: opts.batchNumber,
        source: 'manual',
      });
      movementsCount++;
    }

    return batch;
  }

  // 4. Create 26 Interconnected Batches (21 Active + 5 Depleted) across all 20 Ingredients
  // 1. Tomatoes (Active: 18 kg < 20 min -> Low Stock + Multi-day usage + Spoilage waste)
  await buildReconciledBatch({
    ingName: 'Tomatoes', batchNumber: 'GVB-TOM-201', branchId: mainBranch._id, location: 'Produce Cooler Rack 1',
    deliveryRef: 'INV-FF-901', receivedQty: 25, receivedDaysAgo: 5, recordedDaysOffset: 2, dateLabelType: 'Best Before',
    notes: 'Vine-ripened Roma tomatoes [Sample]',
    uses: [
      { qty: 1.2, daysAgo: 4, reason: 'Marinara Sauce Prep' },
      { qty: 1.3, daysAgo: 3, reason: 'Lunch Salad Line' },
      { qty: 1.0, daysAgo: 2, reason: 'Dinner Service' },
      { qty: 1.5, daysAgo: 1, reason: 'Soup & Salsa Prep' },
    ],
    wastes: [{ qty: 2.0, daysAgo: 1, reason: 'Spoilage', notes: 'Crushed & overripe tomatoes sorted out [Sample]' }],
  });

  // 2. Tomatoes (Depleted prior lot -> 0 kg)
  await buildReconciledBatch({
    ingName: 'Tomatoes', batchNumber: 'GVB-TOM-190', branchId: mainBranch._id, location: 'Produce Cooler Rack 1',
    deliveryRef: 'INV-FF-875', receivedQty: 10, receivedDaysAgo: 12, recordedDaysOffset: -3, dateLabelType: 'Best Before',
    notes: 'Prior week opening stock lot (depleted) [Sample]',
    uses: [{ qty: 9.0, daysAgo: 9, reason: 'Opening Week Prep' }],
    wastes: [{ qty: 1.0, daysAgo: 8, reason: 'Spoilage', notes: 'End-of-lot soft tomatoes [Sample]' }],
  });

  // 3. Onions (Active: 25 kg)
  await buildReconciledBatch({
    ingName: 'Onions', batchNumber: 'GVB-ONI-202', branchId: mainBranch._id, location: 'Dry Vegetable Rack',
    deliveryRef: 'INV-FF-901', receivedQty: 30, receivedDaysAgo: 6, recordedDaysOffset: 16, dateLabelType: 'Best Before',
    notes: 'Red & yellow cooking onions [Sample]',
    uses: [{ qty: 3.0, daysAgo: 4, reason: 'Caramelized Onion Base' }, { qty: 1.5, daysAgo: 1, reason: 'Line Prep' }],
    wastes: [{ qty: 0.5, daysAgo: 2, reason: 'Preparation Waste', notes: 'Outer skin & root trimmings [Sample]' }],
  });

  // 4. Potatoes (Active: 30 kg)
  await buildReconciledBatch({
    ingName: 'Potatoes', batchNumber: 'GVB-POT-203', branchId: mainBranch._id, location: 'Dry Vegetable Bin',
    deliveryRef: 'INV-FF-902', receivedQty: 35, receivedDaysAgo: 5, recordedDaysOffset: 20, dateLabelType: 'Best Before',
    notes: 'Russet & Yukon gold potatoes [Sample]',
    uses: [{ qty: 4.0, daysAgo: 2, reason: 'Fries & Mash Prep' }],
    wastes: [{ qty: 1.0, daysAgo: 1, reason: 'Damage / Spill', notes: 'Sprouted & bruised potatoes discarded [Sample]' }],
  });

  // 5. Rice (Active: 45 kg)
  await buildReconciledBatch({
    ingName: 'Rice', batchNumber: 'GVB-RIC-204', branchId: mainBranch._id, location: 'Dry Store Silo A',
    deliveryRef: 'PO-RG-410', receivedQty: 55, receivedDaysAgo: 10, recordedDaysOffset: 120, dateLabelType: 'Best Before',
    notes: 'Aged Basmati & Arborio rice [Sample]',
    uses: [
      { qty: 2.5, daysAgo: 6, reason: 'Risotto & Bowls' },
      { qty: 3.0, daysAgo: 3, reason: 'Lunch Rice Service' },
      { qty: 3.0, daysAgo: 1, reason: 'Dinner Service' },
    ],
    wastes: [{ qty: 1.5, daysAgo: 1, reason: 'Overproduction', notes: 'Over-preparation from lunch buffet [Sample]' }],
  });

  // 6. Milk (Active: 12 L < 15 min -> Low Stock + Approaching Expiry +1 day)
  await buildReconciledBatch({
    ingName: 'Milk', batchNumber: 'GVB-MLK-205', branchId: mainBranch._id, location: 'Dairy Chiller 1',
    deliveryRef: 'DLV-DD-501', receivedQty: 20, receivedDaysAgo: 4, recordedDaysOffset: 1, dateLabelType: 'Use By',
    notes: 'Whole milk 3.5% (approaching recorded date & low stock) [Sample]',
    uses: [
      { qty: 2.0, daysAgo: 3, reason: 'Coffee Bar & Chai' },
      { qty: 2.5, daysAgo: 2, reason: 'Pastry & Sauces' },
      { qty: 2.5, daysAgo: 1, reason: 'Espresso Service' },
    ],
    wastes: [{ qty: 1.0, daysAgo: 1, reason: 'Quality Review', notes: 'Expired carton discarded per SOP [Sample]' }],
  });

  // 7. Milk (Depleted lot -> 0 L)
  await buildReconciledBatch({
    ingName: 'Milk', batchNumber: 'GVB-MLK-188', branchId: mainBranch._id, location: 'Dairy Chiller 1',
    deliveryRef: 'DLV-DD-480', receivedQty: 12, receivedDaysAgo: 10, recordedDaysOffset: -2, dateLabelType: 'Use By',
    notes: 'Previous dairy delivery (depleted) [Sample]',
    uses: [{ qty: 11.5, daysAgo: 7, reason: 'Beverage Station' }],
    wastes: [{ qty: 0.5, daysAgo: 6, reason: 'Damage / Spill', notes: 'Broken jug during morning restock [Sample]' }],
  });

  // 8. Paneer (Active: 8 kg, includes consumption spike)
  await buildReconciledBatch({
    ingName: 'Paneer', batchNumber: 'GVB-PAN-206', branchId: mainBranch._id, location: 'Dairy Chiller 2',
    deliveryRef: 'DLV-DD-505', receivedQty: 16, receivedDaysAgo: 14, recordedDaysOffset: 2, dateLabelType: 'Use By',
    notes: 'Fresh cottage cheese blocks [Sample]',
    uses: [
      { qty: 1.0, daysAgo: 12, reason: 'Grill Prep Baseline' },
      { qty: 1.0, daysAgo: 9, reason: 'Grill Prep Baseline' },
      { qty: 2.5, daysAgo: 3, reason: 'Weekend Special Surge' },
      { qty: 3.0, daysAgo: 1, reason: 'Catering Order Surge' },
    ],
    wastes: [{ qty: 0.5, daysAgo: 1, reason: 'Preparation Waste', notes: 'Preparation mistake during grill marination [Sample]' }],
  });

  // 9. Cheese (Active: 6 kg)
  await buildReconciledBatch({
    ingName: 'Cheese', batchNumber: 'GVB-CHE-207', branchId: mainBranch._id, location: 'Dairy Chiller 2',
    deliveryRef: 'DLV-DD-508', receivedQty: 9, receivedDaysAgo: 5, recordedDaysOffset: 12, dateLabelType: 'Best Before',
    notes: 'Cheddar & Mozzarella blend [Sample]',
    uses: [{ qty: 2.5, daysAgo: 2, reason: 'Pizza & Panini Station' }],
    wastes: [{ qty: 0.5, daysAgo: 1, reason: 'Plate Waste', notes: 'Unserved catering platter trim [Sample]' }],
  });

  // 10. Cooking oil (Active: 15 L)
  await buildReconciledBatch({
    ingName: 'Cooking oil', batchNumber: 'GVB-OIL-208', branchId: mainBranch._id, location: 'Pantry Shelf 2',
    deliveryRef: 'PO-RG-415', receivedQty: 20, receivedDaysAgo: 9, recordedDaysOffset: 150, dateLabelType: 'Best Before',
    notes: 'Refined sunflower & olive oil tins [Sample]',
    uses: [{ qty: 5.0, daysAgo: 4, reason: 'Fryer & Sauté Line' }],
  });

  // 11. Wheat flour (Active: 20 kg -> transferred 5 kg to Pastry Annex + physical adjustment)
  await buildReconciledBatch({
    ingName: 'Wheat flour', batchNumber: 'GVB-FLR-209', branchId: mainBranch._id, location: 'Dry Store Bin B',
    deliveryRef: 'PO-RG-418', receivedQty: 30, receivedDaysAgo: 7, recordedDaysOffset: 60, dateLabelType: 'Best Before',
    notes: 'All-purpose & whole wheat flour [Sample]',
    uses: [{ qty: 4.0, daysAgo: 3, reason: 'Flatbread & Roux Prep' }],
    adjusts: [{ delta: -1.0, daysAgo: 2, reason: 'Physical bag weight recount' }],
    transferOut: { qty: 5.0, toBranchId: annexBranch._id, daysAgo: 2, reason: 'Transferred to Pastry Annex' },
  });

  // 12. Wheat flour destination batch in Pastry Annex (Active: 5 kg)
  await buildReconciledBatch({
    ingName: 'Wheat flour', batchNumber: 'GVB-FLR-209-TR', branchId: annexBranch._id, location: 'Pastry Dry Rack',
    deliveryRef: 'XFER-GVB-209', receivedQty: 5, receivedDaysAgo: 2, recordedDaysOffset: 60, dateLabelType: 'Best Before',
    notes: 'Transferred from Main Kitchen [Sample]',
  });

  // 13. Capsicum (Active: 10 kg)
  await buildReconciledBatch({
    ingName: 'Capsicum', batchNumber: 'GVB-CAP-210', branchId: mainBranch._id, location: 'Produce Cooler Rack 2',
    deliveryRef: 'INV-FF-905', receivedQty: 12, receivedDaysAgo: 3, recordedDaysOffset: 4, dateLabelType: 'Best Before',
    notes: 'Green, red & yellow bell peppers [Sample]',
    uses: [{ qty: 1.5, daysAgo: 1, reason: 'Stir-Fry & Fajita Prep' }],
    wastes: [{ qty: 0.5, daysAgo: 1, reason: 'Preparation Waste', notes: 'Seed core & stem trimmings [Sample]' }],
  });

  // 14. Carrots (Active: 11 kg)
  await buildReconciledBatch({
    ingName: 'Carrots', batchNumber: 'GVB-CAR-211', branchId: mainBranch._id, location: 'Produce Cooler Rack 2',
    deliveryRef: 'INV-FF-906', receivedQty: 15, receivedDaysAgo: 4, recordedDaysOffset: 10, dateLabelType: 'Best Before',
    notes: 'Organic orange carrots [Sample]',
    uses: [{ qty: 3.5, daysAgo: 2, reason: 'Mirepoix & Soup Base' }],
    wastes: [{ qty: 0.5, daysAgo: 1, reason: 'Preparation Waste', notes: 'Peel & tip trim [Sample]' }],
  });

  // 15. Lettuce (Active: 5 kg < 8 min -> Low Stock + Due Today!)
  await buildReconciledBatch({
    ingName: 'Lettuce', batchNumber: 'GVB-LET-212', branchId: mainBranch._id, location: 'Crisper Drawer 1',
    deliveryRef: 'INV-FF-908', receivedQty: 8, receivedDaysAgo: 4, recordedDaysOffset: 0, dateLabelType: 'Best Before',
    notes: 'Hydroponic iceberg & romaine (Low Stock, Due Today) [Sample]',
    uses: [
      { qty: 0.6, daysAgo: 3, reason: 'Salad Bowls' },
      { qty: 0.7, daysAgo: 2, reason: 'Burgers & Wraps' },
      { qty: 0.7, daysAgo: 1, reason: 'Caesar Salad Line' },
    ],
    wastes: [{ qty: 1.0, daysAgo: 1, reason: 'Spoilage', notes: 'Wilting outer leaves discarded [Sample]' }],
  });

  // 16. Chicken (Active: 12 kg)
  await buildReconciledBatch({
    ingName: 'Chicken', batchNumber: 'GVB-CHK-213', branchId: mainBranch._id, location: 'Meat Chiller Bin A',
    deliveryRef: 'INV-CM-701', receivedQty: 18, receivedDaysAgo: 2, recordedDaysOffset: 2, dateLabelType: 'Use By',
    notes: 'Boneless chicken breast fillets [Sample]',
    uses: [{ qty: 5.0, daysAgo: 1, reason: 'Grill & Curry Service' }],
    wastes: [{ qty: 1.0, daysAgo: 1, reason: 'Quality Review', notes: 'Trimmed excess fat & off-cuts [Sample]' }],
  });

  // 17. Chicken (Depleted prior lot -> 0 kg)
  await buildReconciledBatch({
    ingName: 'Chicken', batchNumber: 'GVB-CHK-195', branchId: mainBranch._id, location: 'Meat Chiller Bin A',
    deliveryRef: 'INV-CM-680', receivedQty: 12, receivedDaysAgo: 7, recordedDaysOffset: -1, dateLabelType: 'Use By',
    notes: 'Prior week poultry lot (depleted) [Sample]',
    uses: [{ qty: 12.0, daysAgo: 4, reason: 'Weekend Grill Service' }],
  });

  // 18. Eggs (Active: 120 count)
  await buildReconciledBatch({
    ingName: 'Eggs', batchNumber: 'GVB-EGG-214', branchId: annexBranch._id, location: 'Pastry Cooler Shelf 1',
    deliveryRef: 'INV-CM-704', receivedQty: 180, receivedDaysAgo: 3, recordedDaysOffset: 9, dateLabelType: 'Best Before',
    notes: 'Free-range farm eggs (6 trays x 30) [Sample]',
    uses: [{ qty: 54, daysAgo: 1, reason: 'Breakfast & Bakery Prep' }],
    wastes: [{ qty: 6, daysAgo: 1, reason: 'Damage / Spill', notes: 'Cracked eggs in transport tray [Sample]' }],
  });

  // 19. Butter (Active: 7 kg)
  await buildReconciledBatch({
    ingName: 'Butter', batchNumber: 'GVB-BUT-215', branchId: annexBranch._id, location: 'Pastry Cooler Shelf 2',
    deliveryRef: 'DLV-DD-510', receivedQty: 10, receivedDaysAgo: 6, recordedDaysOffset: 25, dateLabelType: 'Best Before',
    notes: 'Unsalted cultured pastry butter [Sample]',
    uses: [{ qty: 3.0, daysAgo: 2, reason: 'Croissants & Sauces' }],
  });

  // 20. Cream (Active: 6 L)
  await buildReconciledBatch({
    ingName: 'Cream', batchNumber: 'GVB-CRM-216', branchId: mainBranch._id, location: 'Dairy Chiller 1',
    deliveryRef: 'DLV-DD-511', receivedQty: 10, receivedDaysAgo: 3, recordedDaysOffset: 3, dateLabelType: 'Use By',
    notes: 'Heavy whipping & cooking cream [Sample]',
    uses: [{ qty: 3.5, daysAgo: 1, reason: 'Makhani Gravy & Pasta' }],
    wastes: [{ qty: 0.5, daysAgo: 1, reason: 'Overproduction', notes: 'Leftover whipped cream batch [Sample]' }],
  });

  // 21. Garlic (Active: 4.5 kg)
  await buildReconciledBatch({
    ingName: 'Garlic', batchNumber: 'GVB-GAR-217', branchId: mainBranch._id, location: 'Dry Spice & Aromatic Rack',
    deliveryRef: 'INV-FF-910', receivedQty: 6, receivedDaysAgo: 5, recordedDaysOffset: 30, dateLabelType: 'Best Before',
    notes: 'Peeled & whole garlic bulbs [Sample]',
    uses: [{ qty: 1.5, daysAgo: 2, reason: 'Ginger-Garlic Paste Prep' }],
  });

  // 22. Ginger (Active: 4.0 kg)
  await buildReconciledBatch({
    ingName: 'Ginger', batchNumber: 'GVB-GIN-218', branchId: mainBranch._id, location: 'Dry Spice & Aromatic Rack',
    deliveryRef: 'INV-FF-910', receivedQty: 5, receivedDaysAgo: 5, recordedDaysOffset: 18, dateLabelType: 'Best Before',
    notes: 'Fresh whole ginger root [Sample]',
    uses: [{ qty: 1.0, daysAgo: 2, reason: 'Ginger-Garlic Paste & Tea' }],
  });

  // 23. Green chillies (Active: 2.5 kg)
  await buildReconciledBatch({
    ingName: 'Green chillies', batchNumber: 'GVB-CHL-219', branchId: mainBranch._id, location: 'Crisper Cooler 2',
    deliveryRef: 'INV-FF-912', receivedQty: 3.5, receivedDaysAgo: 3, recordedDaysOffset: 4, dateLabelType: 'Best Before',
    notes: 'Fresh spicy green chillies [Sample]',
    uses: [{ qty: 1.0, daysAgo: 1, reason: 'Curry & Chutney Prep' }],
  });

  // 24. Coriander (Active: 2.0 kg < 3 min -> Low Stock + Overdue review -1 day!)
  await buildReconciledBatch({
    ingName: 'Coriander', batchNumber: 'GVB-COR-220', branchId: mainBranch._id, location: 'Herb Crisper',
    deliveryRef: 'INV-FF-914', receivedQty: 4.0, receivedDaysAgo: 4, recordedDaysOffset: -1, dateLabelType: 'Use By',
    notes: 'Fresh cilantro bunches (Low Stock & Overdue Review) [Sample]',
    uses: [{ qty: 1.5, daysAgo: 2, reason: 'Garnish & Mint-Coriander Chutney' }],
    wastes: [{ qty: 0.5, daysAgo: 1, reason: 'Spoilage', notes: 'Yellowed stems discarded [Sample]' }],
  });

  // 25. Lettuce (Depleted prior lot -> 0 kg)
  await buildReconciledBatch({
    ingName: 'Lettuce', batchNumber: 'GVB-LET-192', branchId: mainBranch._id, location: 'Crisper Drawer 1',
    deliveryRef: 'INV-FF-880', receivedQty: 6, receivedDaysAgo: 9, recordedDaysOffset: -3, dateLabelType: 'Best Before',
    notes: 'Prior salad lot (depleted) [Sample]',
    uses: [{ qty: 6.0, daysAgo: 6, reason: 'Lunch Salad Service' }],
  });

  // 26. Paneer (Depleted prior lot -> 0 kg)
  await buildReconciledBatch({
    ingName: 'Paneer', batchNumber: 'GVB-PAN-185', branchId: mainBranch._id, location: 'Dairy Chiller 2',
    deliveryRef: 'DLV-DD-470', receivedQty: 8, receivedDaysAgo: 18, recordedDaysOffset: -7, dateLabelType: 'Use By',
    notes: 'Prior paneer batch (depleted) [Sample]',
    uses: [{ qty: 8.0, daysAgo: 15, reason: 'Dinner Service' }],
  });

  // 5. Sample Recipe Mapping
  await RecipeModel.create({
    organizationId: orgId,
    name: 'Signature Paneer & Tomato Masala Bowl [Sample]',
    category: 'Main Course',
    posMenuItemId: 'POS-GVB-101',
    notes: 'Flagship Green Valley Bistro dish',
    ingredients: [
      { ingredientId: ings['Paneer']._id, quantityPerServing: 0.15, unit: 'kg' },
      { ingredientId: ings['Tomatoes']._id, quantityPerServing: 0.12, unit: 'kg' },
      { ingredientId: ings['Rice']._id, quantityPerServing: 0.18, unit: 'kg' },
      { ingredientId: ings['Cream']._id, quantityPerServing: 0.03, unit: 'liters' },
    ],
    isActive: true,
    createdBy: userId,
  });

  // 6. Audit Events for recent deliveries and stock adjustments
  await AuditEventModel.create({
    organizationId: orgId,
    actorId: userId,
    action: 'BATCH_RECEIVED',
    entityType: 'InventoryBatch',
    metadata: { ingredientName: 'Chicken [Sample]', batchNumber: 'GVB-CHK-213', quantity: 18, unit: 'kg', note: 'Recent delivery received' },
  });

  await AuditEventModel.create({
    organizationId: orgId,
    actorId: userId,
    action: 'STOCK_ADJUSTED',
    entityType: 'InventoryBatch',
    metadata: { ingredientName: 'Wheat flour [Sample]', batchNumber: 'GVB-FLR-209', adjustment: -1.0, unit: 'kg', note: 'Physical stock count completed' },
  });

  // 7. Pre-computed Advisory Insights
  await InsightRunModel.create({
    organizationId: orgId,
    requestedBy: userId,
    inputWindow: {
      startDate: new Date(now - 30 * day),
      endDate: new Date(now),
      recordsAnalyzed: movementsCount + wasteCount + batchesCount,
    },
    modelVersion: 'freshloop-advisory-analytics-v1.2',
    createdAt: new Date(now),
    insights: [
      {
        id: 'gvb-ins-1',
        title: 'Tomatoes Show Highest Repeated Spoilage Waste',
        category: 'waste_pattern',
        summary: 'Tomatoes recorded 3.0 kg of Spoilage across 2 batches (2.0 kg active lot + 1.0 kg prior lot), and current balance (18 kg) is below your 20 kg reorder threshold.',
        evidence: [
          { label: 'Tomatoes Waste Logged', value: '3.0 kg ($7.20)', context: '2 separate spoilage incidents' },
          { label: 'Current On-Hand', value: '18 kg / 20 kg par', context: 'Supplier: FreshFarm Produce [Sample]' },
        ],
        limitations: [
          'Derived strictly from Green Valley Bistro sample database records.',
          'Advisory observation only; inspect produce cooler before reordering.',
        ],
        modelVersion: 'freshloop-advisory-analytics-v1.2',
        createdAt: new Date().toISOString(),
        humanReviewRequired: true,
      },
      {
        id: 'gvb-ins-2',
        title: 'Milk & Coriander Require Immediate Replenishment & Date Review',
        category: 'reminder_advisory',
        summary: 'Milk (12 L vs 15 L par) reaches its Use By date tomorrow, and Coriander (2.0 kg vs 3 kg par) passed its review date yesterday.',
        evidence: [
          { label: 'Low-Stock Items', value: '4 ingredients', context: 'Tomatoes, Milk, Lettuce, Coriander' },
          { label: 'Date Review Queue', value: '5 active batches', context: 'Coriander (Overdue), Lettuce (Today), Milk/Paneer/Chicken (Upcoming)' },
        ],
        limitations: [
          'Dates reflect operator-entered packaging labels only.',
          'FreshLoop never predicts food safety or alters expiry dates.',
        ],
        modelVersion: 'freshloop-advisory-analytics-v1.2',
        createdAt: new Date().toISOString(),
        humanReviewRequired: true,
      },
      {
        id: 'gvb-ins-3',
        title: 'Paneer Consumption Spiked 2.7x vs. Prior Baseline',
        category: 'stock_velocity',
        summary: 'Recent Paneer usage rose to 5.5 kg over the last 3 days compared to 2.0 kg in the earlier baseline period.',
        evidence: [
          { label: 'Consumption Spike', value: '2.7x baseline', context: 'Triggered Unusual Consumption Alert' },
          { label: 'Current Balance', value: '8 kg / 5 kg par', context: 'Review next Daily Dairy Supplies order' },
        ],
        limitations: [
          'Calculated from historical manual kitchen usage entries.',
          'Confirm upcoming catering bookings before increasing standing orders.',
        ],
        modelVersion: 'freshloop-advisory-analytics-v1.2',
        createdAt: new Date().toISOString(),
        humanReviewRequired: true,
      },
    ],
  });

  // 7. Planted Commercial Demo Scenarios (INR, Indian Restaurant Workflows)
  // Scenario 1: Tomato ~35% price increase across recent purchases at FreshFarm Produce [Sample]
  const tomatoRates = [42, 44, 43, 58];
  for (let i = 0; i < tomatoRates.length; i++) {
    const qty = 25;
    const rate = tomatoRates[i];
    await PurchaseModel.create({
      organizationId: orgId,
      branchId: mainBranch._id,
      supplierName: 'FreshFarm Produce [Sample]',
      invoiceNumber: `INV-FF-${1040 + i}`,
      invoiceDate: new Date(now - (4 - i) * 7 * day),
      lineItems: [
        {
          rawName: 'Tomatoes [Sample]',
          ingredientId: ings['Tomatoes']._id,
          quantity: qty,
          unit: 'kg',
          rate,
          amount: qty * rate,
          taxAmount: 0,
        },
      ],
      subtotal: qty * rate,
      taxTotal: 0,
      total: qty * rate,
      status: 'confirmed',
      createdBy: userId,
      confirmedBy: userId,
      confirmedAt: new Date(now - (4 - i) * 7 * day),
    });
  }

  // Scenario 3: Supplier repeatedly delivering less than billed quantity (Daily Dairy Supplies [Sample])
  await ReceivingCheckModel.create([
    {
      organizationId: orgId,
      branchId: mainBranch._id,
      supplierName: 'Daily Dairy Supplies [Sample]',
      invoiceNumber: 'INV-DD-201',
      checkedBy: userId,
      checkedAt: new Date(now - 9 * day),
      items: [
        {
          ingredientId: ings['Paneer']._id,
          itemName: 'Paneer [Sample]',
          billedQty: 20,
          receivedQty: 18,
          unit: 'kg',
          discrepancyQty: -2,
          damagedQty: 0,
        },
      ],
      hasDiscrepancy: true,
      resolutionStatus: 'credit_requested',
      resolutionNotes: '2 kg shortfall noted at receiving dock [Sample]',
    },
    {
      organizationId: orgId,
      branchId: mainBranch._id,
      supplierName: 'Daily Dairy Supplies [Sample]',
      invoiceNumber: 'INV-DD-208',
      checkedBy: userId,
      checkedAt: new Date(now - 3 * day),
      items: [
        {
          ingredientId: ings['Milk']._id,
          itemName: 'Milk [Sample]',
          billedQty: 30,
          receivedQty: 28,
          unit: 'liters',
          discrepancyQty: -2,
          damagedQty: 0,
        },
      ],
      hasDiscrepancy: true,
      resolutionStatus: 'open',
    },
  ]);

  // Scenario 4: Cooking-oil spot-counts showing repeated negative variance
  for (let s = 0; s < 2; s++) {
    await SpotCountModel.create({
      organizationId: orgId,
      branchId: mainBranch._id,
      title: `Evening Oil Spot-Count #${s + 1} [Sample]`,
      status: 'confirmed',
      createdBy: userId,
      confirmedBy: userId,
      confirmedAt: new Date(now - (8 - s * 4) * day),
      items: [
        {
          ingredientId: ings['Cooking oil']._id,
          ingredientName: 'Cooking oil [Sample]',
          unit: 'liters',
          expectedQty: 24,
          countedQty: 21.5,
          varianceQty: -2.5,
          reason: 'Frying station top-up / unrecorded usage [Sample]',
        },
      ],
    });
  }

  // Scenario 5: Cold-room reading exceeding user-configured limit on power-cut day
  const walkIn = await EquipmentModel.create({
    organizationId: orgId,
    branchId: mainBranch._id,
    name: 'Walk-In Cold Room [Sample]',
    equipmentType: 'cold_room',
    minTempC: 1,
    maxTempC: 4,
    createdBy: userId,
  });
  await TemperatureLogModel.create([
    {
      organizationId: orgId,
      equipmentId: walkIn._id,
      equipmentName: walkIn.name,
      tempC: 3.1,
      isBreach: false,
      recordedAt: new Date(now - 2 * day),
      notes: 'Normal morning check [Sample]',
      recordedBy: userId,
    },
    {
      organizationId: orgId,
      equipmentId: walkIn._id,
      equipmentName: walkIn.name,
      tempC: 7.4,
      isBreach: true,
      recordedAt: new Date(now - 1 * day),
      notes: 'Documented 2-hour BESCOM power cut before DG backup stabilized [Sample]',
      recordedBy: userId,
    },
  ]);

  // Scenario 6 & 7: Cooked-rice leftovers + Surplus handover to sample community partner
  const samplePartner = await CommunityPartnerModel.create({
    organizationId: orgId,
    name: 'Annapurna Seva Kitchen [Sample Partner]',
    type: 'Community Kitchen',
    contactName: 'Ramesh Rao (Sample)',
    area: 'Indiranagar, Bengaluru',
    verificationStatus: 'sample_demo',
    verificationNotes: 'Sample demo partner record for workflow demonstration only.',
    isSample: true,
    createdBy: userId,
  });

  await LeftoverModel.create({
    organizationId: orgId,
    branchId: mainBranch._id,
    itemName: 'Cooked Basmati Rice [Sample]',
    quantity: 3.5,
    unit: 'kg',
    preparedAt: new Date(now - 1 * day),
    storageInfo: 'Chilled GN pan, 3°C [Sample]',
    reviewStatus: 'routed_to_surplus',
    notes: 'Evening banquet surplus [Sample]',
    recordedBy: userId,
  });

  await SurplusItemModel.create({
    organizationId: orgId,
    branchId: mainBranch._id,
    itemName: 'Cooked Basmati Rice & Dal [Sample]',
    quantity: 5,
    unit: 'kg',
    source: 'Evening Service',
    storageInfo: 'Insulated food-grade cambro',
    disposition: 'community_redistribution',
    status: 'collected',
    partnerId: samplePartner._id,
    partnerName: samplePartner.name,
    reviewChecklist: { storageVerified: true, packagingIntact: true, operatorApproved: true },
    collectionDetails: 'Collected at 21:45 IST [Sample]',
    handoverNotes: 'Handed over by shift supervisor [Sample]',
    responsibleUserId: userId,
    auditHistory: [
      { status: 'listed', actorId: userId, at: new Date(now - 1 * day), note: 'Listed [Sample]' },
      { status: 'collected', actorId: userId, at: new Date(now - 1 * day), note: 'Collected [Sample]' },
    ],
  });

  // Scenario 9 & 10: Sales records & Day Closes (with intentional gap days)
  const salesRows: any[] = [];
  for (let d = 1; d <= 21; d++) {
    if (d === 5 || d === 13) continue; // Intentional missing days for data-gap demonstration
    const dateStr = new Date(now - d * day).toISOString().slice(0, 10);
    const isFestivalWeekend = d === 6 || d === 7;
    const qty = isFestivalWeekend ? 54 : 32 + (d % 5);
    salesRows.push({
      organizationId: orgId,
      branchId: mainBranch._id,
      saleDate: dateStr,
      dishName: 'Paneer Tikka Masala',
      quantitySold: qty,
      revenue: qty * 320,
      source: 'csv',
      createdBy: userId,
    });
    if (d <= 7) {
      await DayCloseModel.create({
        organizationId: orgId,
        branchId: mainBranch._id,
        closeDate: dateStr,
        salesTotal: qty * 320 + 18500,
        coversCount: 95 + (isFestivalWeekend ? 40 : 0),
        importantLeftovers: d <= 2 ? 'Cooked Basmati Rice ~3.5 kg [Sample]' : '',
        notes: isFestivalWeekend ? 'Configured festival weekend rush [Sample]' : 'Standard service',
        status: 'submitted',
        createdBy: userId,
        submittedBy: userId,
        submittedAt: new Date(now - d * day),
      });
    }
  }
  await SalesRecordModel.insertMany(salesRows);

  await UtilityLogModel.create({
    organizationId: orgId,
    branchId: mainBranch._id,
    logDate: new Date(now - 1 * day).toISOString().slice(0, 10),
    electricityKwh: 145,
    waterLiters: 1200,
    lpgKg: 18,
    coversServed: 112,
    notes: 'Sample daily utility reading',
    recordedBy: userId,
  });

  await ComplianceDocModel.create({
    organizationId: orgId,
    category: 'Licence',
    title: 'FSSAI State Licence [Sample Record]',
    expiryDate: new Date(now + 45 * day),
    notes: 'Sample record for compliance binder demonstration',
    uploadedBy: userId,
  });

  return {
    ingredientsCount: ingredientsSpec.length,
    suppliersCount: suppliersData.length,
    batchesCount,
    movementsCount,
    wasteCount,
  };
}
