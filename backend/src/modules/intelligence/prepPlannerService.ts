import mongoose from 'mongoose';
import { SalesRecordModel } from '../sales/SalesRecord.model.js';
import { DayCloseModel } from '../day-closes/DayClose.model.js';
import { median } from './leakRadarService.js';

export async function computePrepPlan(
  orgId: mongoose.Types.ObjectId,
  opts: { targetDate?: string; festivalMultiplier?: number; expectedCoversOverride?: number } = {}
) {
  const targetDateStr = opts.targetDate || new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const targetDay = new Date(`${targetDateStr}T00:00:00Z`).getUTCDay();
  const multiplier = Math.min(3, Math.max(0.5, opts.festivalMultiplier || 1));

  const [sales, dayCloses] = await Promise.all([
    SalesRecordModel.find({ organizationId: orgId }).sort({ saleDate: -1 }).limit(500).lean().exec(),
    DayCloseModel.find({ organizationId: orgId }).sort({ closeDate: -1 }).limit(60).lean().exec(),
  ]);

  const byDish = new Map<string, { all: number[]; sameWeekday: number[] }>();
  for (const s of sales) {
    const d = new Date(`${s.saleDate}T00:00:00Z`).getUTCDay();
    if (!byDish.has(s.dishName)) byDish.set(s.dishName, { all: [], sameWeekday: [] });
    const entry = byDish.get(s.dishName)!;
    entry.all.push(s.quantitySold);
    if (d === targetDay) entry.sameWeekday.push(s.quantitySold);
  }

  const dishes = Array.from(byDish.entries()).map(([dishName, data]) => {
    const sample = data.sameWeekday.length >= 2 ? data.sameWeekday : data.all;
    const base = median(sample);
    const expected = Math.round(base * multiplier);
    const low = Math.max(0, Math.round(expected * 0.8));
    const high = Math.round(expected * 1.2);
    return {
      dishName,
      lowEstimate: low,
      expectedEstimate: expected,
      highEstimate: high,
      sampleDays: sample.length,
      usedSameWeekday: data.sameWeekday.length >= 2,
      confidence: sample.length >= 4 ? 'high' : sample.length >= 2 ? 'medium' : 'low',
    };
  });

  const recentLeftoverNotes = dayCloses
    .filter((dc) => Boolean(dc.importantLeftovers))
    .slice(0, 3)
    .map((dc) => ({
      closeDate: dc.closeDate,
      note: dc.importantLeftovers,
    }));

  const coversValues = dayCloses.map((d) => d.coversCount).filter((c): c is number => typeof c === 'number' && c > 0);
  const expectedCovers = opts.expectedCoversOverride || (coversValues.length > 0 ? Math.round(median(coversValues) * multiplier) : null);

  return {
    targetDate: targetDateStr,
    festivalMultiplier: multiplier,
    expectedCovers,
    dishes,
    recentLeftoverNotes,
    dataCoverage: {
      salesDaysCount: new Set(sales.map((s) => s.saleDate)).size,
      dayClosesCount: dayCloses.length,
      hasEnoughHistory: sales.length >= 3,
    },
    disclaimer:
      'Estimates are statistical baselines from recorded history and do not guarantee demand. Food reuse decisions remain with qualified kitchen staff.',
  };
}
