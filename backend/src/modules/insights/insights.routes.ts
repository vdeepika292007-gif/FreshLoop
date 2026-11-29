import { Router, Request, Response, NextFunction } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { InsightRunModel } from './InsightRun.model.js';
import { WasteEventModel } from '../waste-events/WasteEvent.model.js';
import { StockMovementModel } from '../stock-movements/StockMovement.model.js';
import { InventoryBatchModel } from '../batches/Batch.model.js';
import { IngredientModel } from '../ingredients/Ingredient.model.js';
import { env } from '../../config/env.js';
import { requireAuth, requireOrgMember } from '../../middleware/auth.js';
import { logAuditEvent } from '../audit/AuditEvent.model.js';

export const insightsRouter = Router();

insightsRouter.use(requireAuth, requireOrgMember);

const generateQuerySchema = z.object({
  days: z.coerce.number().min(3).max(180).default(30),
});

// 1. Generate Advisory AI Insights (Calls internal Flask service)
insightsRouter.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = generateQuerySchema.parse(req.body);
    const orgId = req.organization!._id;

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - q.days);

    // 1. Fetch waste records in window
    const wasteEvents = await WasteEventModel.find({
      organizationId: orgId,
      recordedAt: { $gte: startDate, $lte: endDate },
    })
      .populate('ingredientId', 'name category')
      .lean()
      .exec();

    // 2. Fetch stock movements in window
    const movements = await StockMovementModel.find({
      organizationId: orgId,
      occurredAt: { $gte: startDate, $lte: endDate },
    })
      .select('type ingredientId quantity unit occurredAt')
      .lean()
      .exec();

    // 3. Fetch upcoming/overdue batches
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const batches = await InventoryBatchModel.find({
      organizationId: orgId,
      status: 'active',
      operatorRecordedDate: { $ne: null },
    })
      .populate('ingredientId', 'name')
      .lean()
      .exec();

    const upcomingBatches = batches.map((b) => {
      const ing = b.ingredientId as any;
      const d = new Date(b.operatorRecordedDate!);
      d.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      const urgency = diffDays < 0 ? 'overdue' : diffDays === 0 ? 'due_today' : 'upcoming';
      return {
        batchId: b._id.toString(),
        ingredientName: ing?.name || 'Unknown',
        currentQuantity: b.currentQuantity,
        unit: b.unit,
        daysRemaining: diffDays,
        urgency,
      };
    });

    // 4. Construct minimized payload for Flask AI service
    const payload = {
      organizationId: orgId.toString(),
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      wasteRecords: wasteEvents.map((w) => {
        const ing = w.ingredientId as any;
        return {
          ingredientId: ing?._id?.toString() || 'unknown',
          ingredientName: ing?.name || 'Unknown',
          category: ing?.category || 'General',
          reason: w.reason,
          quantity: w.quantity,
          unit: w.unit,
          recordedAt: w.recordedAt.toISOString(),
        };
      }),
      movementRecords: movements.map((m) => ({
        type: m.type,
        ingredientId: m.ingredientId.toString(),
        quantity: m.quantity,
        unit: m.unit,
        occurredAt: m.occurredAt.toISOString(),
      })),
      upcomingBatches,
    };

    let aiResult: any;

    try {
      // Call private internal Flask microservice
      const flaskRes = await axios.post(
        `${env.AI_SERVICE_URL}/api/v1/insights/generate`,
        payload,
        {
          headers: {
            'X-Internal-Service-Key': env.AI_SERVICE_SECRET,
            'Content-Type': 'application/json',
          },
          timeout: env.AI_SERVICE_TIMEOUT_MS,
        }
      );
      aiResult = flaskRes.data;
    } catch (flaskErr: any) {
      console.warn('[AI Service] Internal Flask service unreachable or timed out:', flaskErr.message);

      // Graceful degraded mode when Flask is starting or offline
      aiResult = {
        success: true,
        modelVersion: 'freshloop-fallback-heuristics-v1.0',
        insights: [
          {
            id: `fb-${Date.now()}`,
            title: 'Operational Status Summary',
            category: 'general',
            summary: `Analyzed ${wasteEvents.length} waste event(s) and ${movements.length} movement(s). Internal AI analytics service is currently compiling updated batch clusters.`,
            evidence: [
              { label: 'Logged Waste Events', value: wasteEvents.length, context: `Past ${q.days} days` },
              { label: 'Total Ledger Movements', value: movements.length, context: 'Active movement records' },
            ],
            dataWindow: {
              startDate: startDate.toISOString(),
              endDate: endDate.toISOString(),
              recordsAnalyzed: wasteEvents.length + movements.length,
            },
            limitations: [
              'Advisory overview generated via fallback heuristic processor',
              'Physical food review decisions remain with certified kitchen operators',
            ],
            modelVersion: 'freshloop-fallback-heuristics-v1.0',
            createdAt: new Date().toISOString(),
            humanReviewRequired: true,
          },
        ],
        foodSafetySafequard:
          'Mandatory Notice: Advisory only. Never replaces qualified operator review.',
      };
    }

    // Save run in MongoDB
    const insightRun = await InsightRunModel.create({
      organizationId: orgId,
      requestedBy: req.user!._id,
      inputWindow: {
        startDate,
        endDate,
        recordsAnalyzed: wasteEvents.length + movements.length,
      },
      insights: aiResult.insights || [],
      modelVersion: aiResult.modelVersion || 'unknown',
    });

    await logAuditEvent({
      organizationId: orgId,
      actorId: req.user!._id,
      action: 'AI_INSIGHTS_GENERATED',
      entityType: 'InsightRun',
      entityId: insightRun._id.toString(),
      metadata: {
        insightsCount: aiResult.insights?.length || 0,
        modelVersion: aiResult.modelVersion,
      },
    });

    res.json({
      success: true,
      runId: insightRun._id,
      modelVersion: aiResult.modelVersion,
      dataWindow: insightRun.inputWindow,
      insights: aiResult.insights,
      foodSafetyNotice:
        'Advisory notice: Observations are derived strictly from logged historical quantities. FreshLoop never makes food-safety determinations or alters recorded dates.',
    });
  } catch (error) {
    next(error);
  }
});

// 2. Get Past Insight Runs
insightsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organization!._id;
    const runs = await InsightRunModel.find({ organizationId: orgId })
      .populate('requestedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
      .exec();

    res.json({
      success: true,
      data: runs.map((r) => {
        const u = r.requestedBy as any;
        return {
          id: r._id,
          createdAt: r.createdAt,
          requestedByName: u?.name || 'Staff User',
          recordsAnalyzed: r.inputWindow?.recordsAnalyzed || 0,
          insightsCount: r.insights?.length || 0,
          insights: r.insights,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
});

// 3. Conversational AI Assistant Q&A (Authorized org data only)
insightsRouter.post('/ask', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { question } = z
      .object({ question: z.string().min(2, 'Please enter a question').max(500).trim() })
      .parse(req.body);
    const orgId = req.organization!._id;
    const currency = req.organization?.currency || 'USD';
    const reminderLeadDays = req.organization?.settings?.reminderLeadDays || 3;

    const sixtyDaysAgo = new Date(Date.now() - 60 * 86400000);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [wasteEvents, movements, activeBatches, trackedIngredients] = await Promise.all([
      WasteEventModel.find({ organizationId: orgId, recordedAt: { $gte: sixtyDaysAgo } })
        .populate('ingredientId', 'name category')
        .lean()
        .exec(),
      StockMovementModel.find({ organizationId: orgId, occurredAt: { $gte: sixtyDaysAgo } })
        .select('type ingredientId quantity unit occurredAt')
        .lean()
        .exec(),
      InventoryBatchModel.find({ organizationId: orgId, status: 'active' })
        .populate('ingredientId', 'name')
        .lean()
        .exec(),
      IngredientModel.find({ organizationId: orgId, archivedAt: null, minStockLevel: { $gt: 0 } })
        .lean()
        .exec(),
    ]);

    const stockByIng = new Map<string, number>();
    const upcomingBatches: any[] = [];
    for (const b of activeBatches) {
      const ing = b.ingredientId as any;
      if (ing?._id) {
        const k = ing._id.toString();
        stockByIng.set(k, (stockByIng.get(k) || 0) + (b.currentQuantity || 0));
      }
      if (b.operatorRecordedDate) {
        const d = new Date(b.operatorRecordedDate);
        d.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((d.getTime() - today.getTime()) / 86400000);
        if (diffDays <= reminderLeadDays) {
          upcomingBatches.push({
            batchId: b._id.toString(),
            ingredientName: ing?.name || 'Unknown',
            daysRemaining: diffDays,
          });
        }
      }
    }

    const lowStockItems = trackedIngredients
      .map((ing) => {
        const onHand = Math.round((stockByIng.get(ing._id.toString()) || 0) * 100) / 100;
        return {
          ingredientId: ing._id.toString(),
          name: ing.name,
          unit: ing.baseUnit,
          supplier: ing.supplier || '',
          currentOnHand: onHand,
          minStockLevel: ing.minStockLevel || 0,
        };
      })
      .filter((i) => i.currentOnHand <= i.minStockLevel);

    const payload = {
      organizationId: orgId.toString(),
      currency,
      question,
      wasteRecords: wasteEvents.map((w) => {
        const ing = w.ingredientId as any;
        return {
          ingredientId: ing?._id?.toString() || 'unknown',
          ingredientName: ing?.name || 'Unknown',
          reason: w.reason,
          quantity: w.quantity,
          unit: w.unit,
          estimatedCost: w.estimatedCost || 0,
          recordedAt: w.recordedAt.toISOString(),
        };
      }),
      movementRecords: movements.map((m) => ({
        type: m.type,
        ingredientId: m.ingredientId.toString(),
        quantity: m.quantity,
        unit: m.unit,
        occurredAt: m.occurredAt.toISOString(),
      })),
      lowStockItems,
      upcomingBatches,
    };

    let answerData: any;
    try {
      const flaskRes = await axios.post(`${env.AI_SERVICE_URL}/api/v1/insights/ask`, payload, {
        headers: { 'X-Internal-Service-Key': env.AI_SERVICE_SECRET, 'Content-Type': 'application/json' },
        timeout: env.AI_SERVICE_TIMEOUT_MS,
      });
      answerData = flaskRes.data.data;
    } catch {
      // Graceful Node fallback if Flask AI service is offline
      const totalWasteCost = Math.round(wasteEvents.reduce((s, w) => s + (w.estimatedCost || 0), 0) * 100) / 100;
      answerData = {
        question,
        answer: `In the last 60 days, your organization recorded ${movements.length} stock movement(s), ${wasteEvents.length} waste event(s) (${totalWasteCost} ${currency} total estimated waste cost), and currently has ${lowStockItems.length} low-stock ingredient(s). (Generated via Node fallback while Flask AI service is offline.)`,
        evidence: [
          { label: 'Low-Stock Items', value: lowStockItems.length, context: 'At or below par level' },
          { label: 'Recorded Waste Events (60d)', value: wasteEvents.length, context: `${totalWasteCost} ${currency}` },
        ],
        limitations: ['Flask AI service unreachable; summary computed from live MongoDB records.'],
        modelVersion: 'node-fallback-v1.0',
        answeredAt: new Date().toISOString(),
        humanReviewRequired: true,
      };
    }

    await logAuditEvent({
      organizationId: orgId,
      actorId: req.user!._id,
      action: 'AI_ASSISTANT_QUERIED',
      entityType: 'Organization',
      entityId: orgId.toString(),
      metadata: { question },
    });

    res.json({ success: true, data: answerData });
  } catch (error) {
    next(error);
  }
});

// 4. Demand Forecasting (Historical usage analysis with uncertainty & insufficient-data guard)
insightsRouter.post('/forecast', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { horizonDays } = z
      .object({ horizonDays: z.coerce.number().min(1).max(30).default(7) })
      .parse(req.body || {});
    const orgId = req.organization!._id;
    const sixtyDaysAgo = new Date(Date.now() - 60 * 86400000);

    const [ingredients, activeBatches, movements] = await Promise.all([
      IngredientModel.find({ organizationId: orgId, archivedAt: null }).lean().exec(),
      InventoryBatchModel.find({ organizationId: orgId, status: 'active' })
        .select('ingredientId currentQuantity')
        .lean()
        .exec(),
      StockMovementModel.find({ organizationId: orgId, type: 'use', occurredAt: { $gte: sixtyDaysAgo } })
        .select('type ingredientId quantity unit occurredAt')
        .lean()
        .exec(),
    ]);

    const stockByIng = new Map<string, number>();
    for (const b of activeBatches) {
      const k = b.ingredientId.toString();
      stockByIng.set(k, (stockByIng.get(k) || 0) + (b.currentQuantity || 0));
    }

    const payload = {
      organizationId: orgId.toString(),
      horizonDays,
      ingredients: ingredients.map((ing) => ({
        id: ing._id.toString(),
        name: ing.name,
        baseUnit: ing.baseUnit,
        currentStock: stockByIng.get(ing._id.toString()) || 0,
      })),
      movementRecords: movements.map((m) => ({
        type: m.type,
        ingredientId: m.ingredientId.toString(),
        quantity: m.quantity,
        unit: m.unit,
        occurredAt: m.occurredAt.toISOString(),
      })),
    };

    let forecastData: any;
    try {
      const flaskRes = await axios.post(`${env.AI_SERVICE_URL}/api/v1/insights/forecast`, payload, {
        headers: { 'X-Internal-Service-Key': env.AI_SERVICE_SECRET, 'Content-Type': 'application/json' },
        timeout: env.AI_SERVICE_TIMEOUT_MS,
      });
      forecastData = flaskRes.data.data;
    } catch {
      // Honest Node fallback preserving insufficient-data guard
      forecastData = {
        horizonDays,
        forecasts: payload.ingredients.map((ing) => {
          const uses = payload.movementRecords.filter((m) => m.ingredientId === ing.id);
          const days = new Set(uses.map((u) => u.occurredAt.slice(0, 10))).size;
          if (uses.length < 3 || days < 3) {
            return {
              ingredientId: ing.id,
              ingredientName: ing.name,
              unit: ing.baseUnit,
              currentOnHand: Math.round(ing.currentStock * 100) / 100,
              status: 'insufficient_data',
              dataPointsUsed: uses.length,
              daysCovered: days,
              projectedDemand: null,
              lowEstimate: null,
              highEstimate: null,
              dailyAvgUsage: null,
              explanation: `Insufficient consumption history (${uses.length} usage record(s) across ${days} day(s)). At least 3 usage records across 3+ days are required.`,
            };
          }
          const total = uses.reduce((s, u) => s + u.quantity, 0);
          const avg = total / days;
          const proj = avg * horizonDays;
          return {
            ingredientId: ing.id,
            ingredientName: ing.name,
            unit: ing.baseUnit,
            currentOnHand: Math.round(ing.currentStock * 100) / 100,
            status: 'forecast_ready',
            dataPointsUsed: uses.length,
            daysCovered: days,
            dailyAvgUsage: Math.round(avg * 100) / 100,
            projectedDemand: Math.round(proj * 100) / 100,
            lowEstimate: Math.round(proj * 0.8 * 100) / 100,
            highEstimate: Math.round(proj * 1.2 * 100) / 100,
            explanation: `Estimated from ${uses.length} usage records over ${days} active days (Node fallback).`,
          };
        }),
        limitations: ['Flask AI service offline; basic daily-average fallback used. Manager review required.'],
        modelVersion: 'node-fallback-v1.0',
        generatedAt: new Date().toISOString(),
      };
    }

    res.json({ success: true, data: forecastData });
  } catch (error) {
    next(error);
  }
});
