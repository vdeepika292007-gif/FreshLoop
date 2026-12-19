import React from 'react';
import { Check, Clock, Radio } from 'lucide-react';
import { formatDateTime } from '../../lib/format';

export const COLLECTION_JOURNEY_STAGES = [
  'Food Published',
  'NGOs Notified',
  'Waiting for NGO Response',
  'NGO Requested Food',
  'Restaurant Approval',
  'Pickup Scheduled',
  'NGO Preparing for Pickup',
  'NGO En Route',
  'NGO Arrived',
  'Handover in Progress',
  'Collection Completed',
] as const;

export const COLLECTION_STAGE_INDEX: Record<string, number> = {
  published: 0,
  notified: 1,
  waiting: 2,
  requested: 3,
  under_review: 3,
  approved: 4,
  pickup_scheduled: 5,
  ngo_preparing: 6,
  en_route: 7,
  arrived: 8,
  handover_in_progress: 9,
  collected: 10,
  partially_collected: 10,
  completed: 10,
};

interface CollectionTimelineProps {
  currentStageIndex: number;
  stageTimestamps?: Record<number, string | undefined>;
  statusLabel?: string;
  timeZone?: string;
  compact?: boolean;
}

export const CollectionTimeline: React.FC<CollectionTimelineProps> = ({
  currentStageIndex,
  stageTimestamps = {},
  statusLabel,
  timeZone = 'Asia/Kolkata',
  compact = false,
}) => {
  const safeIndex = Math.max(0, Math.min(COLLECTION_JOURNEY_STAGES.length - 1, currentStageIndex));
  const progressPct = Math.round((safeIndex / (COLLECTION_JOURNEY_STAGES.length - 1)) * 100);
  const currentStageName = COLLECTION_JOURNEY_STAGES[safeIndex];

  return (
    <div className="space-y-3" data-testid="collection-timeline">
      {/* Active Stage Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-forest-50/70 border border-forest-200 rounded-lg px-3 py-2">
        <div className="flex items-center gap-2">
          <Radio className="w-3.5 h-3.5 text-forest-700 animate-pulse shrink-0" />
          <span className="font-semibold text-charcoal-900">
            Stage {safeIndex + 1} of {COLLECTION_JOURNEY_STAGES.length}: {currentStageName}
          </span>
        </div>
        {statusLabel && (
          <span className="text-[11px] font-semibold text-forest-800">{statusLabel}</span>
        )}
      </div>

      {/* Desktop / Tablet Connected Horizontal Timeline */}
      <div className="hidden lg:block pt-1 pb-2">
        <div className="relative">
          {/* Background connecting rail */}
          <div className="absolute top-3.5 left-4 right-4 h-1 bg-gray-200 rounded-full" aria-hidden="true" />
          {/* Completed connecting rail */}
          <div
            className="absolute top-3.5 left-4 h-1 bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `calc(${progressPct}% - 16px)` }}
            aria-hidden="true"
          />

          <div className="relative grid grid-cols-11 gap-1">
            {COLLECTION_JOURNEY_STAGES.map((label, idx) => {
              const isCompleted = idx < safeIndex || (safeIndex === COLLECTION_JOURNEY_STAGES.length - 1 && idx === safeIndex);
              const isCurrent = idx === safeIndex && safeIndex < COLLECTION_JOURNEY_STAGES.length - 1;
              const ts = stageTimestamps[idx];

              return (
                <div key={label} className="flex flex-col items-center text-center px-0.5">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center border-2 text-[11px] font-bold transition-colors z-10 ${
                      isCompleted
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-amber-500 border-amber-200 text-white ring-4 ring-amber-100'
                        : 'bg-white border-gray-300 text-gray-400'
                    }`}
                    title={`${idx + 1}. ${label}`}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </div>

                  <span
                    className={`mt-1.5 text-[10px] leading-tight line-clamp-2 ${
                      isCurrent
                        ? 'font-bold text-amber-900'
                        : isCompleted
                        ? 'font-semibold text-emerald-900'
                        : 'text-gray-400'
                    }`}
                    title={label}
                  >
                    {label}
                  </span>

                  {!compact && ts && (
                    <span className="mt-0.5 text-[9px] text-gray-500 truncate max-w-full">
                      {formatDateTime(ts, timeZone)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile / Narrow Screen Connected Vertical Timeline */}
      <div className="lg:hidden pl-2">
        <ol className="relative border-l-2 border-gray-200 space-y-2.5 ml-2">
          {COLLECTION_JOURNEY_STAGES.map((label, idx) => {
            const isCompleted = idx < safeIndex || (safeIndex === COLLECTION_JOURNEY_STAGES.length - 1 && idx === safeIndex);
            const isCurrent = idx === safeIndex && safeIndex < COLLECTION_JOURNEY_STAGES.length - 1;
            const ts = stageTimestamps[idx];

            return (
              <li key={label} className="ml-4 relative">
                <span
                  className={`absolute -left-[25px] top-0.5 w-4 h-4 rounded-full flex items-center justify-center border text-[9px] font-bold ${
                    isCompleted
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-amber-500 border-amber-300 text-white ring-2 ring-amber-100'
                      : 'bg-white border-gray-300 text-gray-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                </span>

                <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                  <span
                    className={
                      isCurrent
                        ? 'font-bold text-amber-900'
                        : isCompleted
                        ? 'font-medium text-emerald-900'
                        : 'text-gray-400'
                    }
                  >
                    {idx + 1}. {label}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      Current
                    </span>
                  )}
                  {ts && (
                    <span className="text-[10px] text-gray-500 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      {formatDateTime(ts, timeZone)}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
