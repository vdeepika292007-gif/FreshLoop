import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { formatMovementSignedQuantity, getMovementSign } from '../lib/format';
import {
  CollectionTimeline,
  COLLECTION_STAGE_INDEX,
  COLLECTION_JOURNEY_STAGES,
} from '../components/community/CollectionTimeline';

describe('Phase 2 P0: Movement Signs & Collection Stage Synchronization', () => {
  it('displays positive and negative adjustments with accurate signs', () => {
    expect(getMovementSign({ type: 'receive', reason: 'New delivery' })).toBe('+');
    expect(formatMovementSignedQuantity({ type: 'receive', quantity: 9.01, unit: 'kg' })).toBe('+9.01 kg');

    expect(getMovementSign({ type: 'adjust', reason: '[INCREASE] Found extra stock' })).toBe('+');
    expect(
      formatMovementSignedQuantity({ type: 'adjust', quantity: 2.5, unit: 'kg', reason: '[INCREASE] Audit count' })
    ).toBe('+2.5 kg');

    expect(getMovementSign({ type: 'adjust', reason: 'Spot-count variance (+1.25 kg)' })).toBe('+');
    expect(getMovementSign({ type: 'adjust', reason: '[DECREASE] Damaged bags' })).toBe('-');
    expect(
      formatMovementSignedQuantity({ type: 'adjust', quantity: 1.5, unit: 'kg', reason: '[DECREASE] Damaged bags' })
    ).toBe('-1.5 kg');
    expect(getMovementSign({ type: 'adjust', reason: 'Spot-count variance (-0.75 kg)' })).toBe('-');
    expect(getMovementSign({ type: 'use', reason: 'Kitchen prep' })).toBe('-');
    expect(getMovementSign({ type: 'waste', reason: 'Spoilage' })).toBe('-');
  });

  it('aligns collection stages 1..11 and marks collected/completed at Stage 11', () => {
    expect(COLLECTION_JOURNEY_STAGES).toHaveLength(11);
    expect(COLLECTION_STAGE_INDEX.requested).toBe(3);
    expect(COLLECTION_STAGE_INDEX.arrived).toBe(8);
    expect(COLLECTION_STAGE_INDEX.handover_in_progress).toBe(9);
    expect(COLLECTION_STAGE_INDEX.collected).toBe(10);
    expect(COLLECTION_STAGE_INDEX.partially_collected).toBe(10);
    expect(COLLECTION_STAGE_INDEX.completed).toBe(10);

    render(<CollectionTimeline currentStageIndex={COLLECTION_STAGE_INDEX.collected} />);
    expect(screen.getByText(/Stage 11 of 11: Collection Completed/i)).toBeInTheDocument();
  });
});
