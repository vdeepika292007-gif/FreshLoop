import React from 'react';
import { Check } from 'lucide-react';
import { clsx } from 'clsx';

export interface WorkflowStep {
  id: string;
  label: string;
  description?: string;
}

interface WorkflowStepperProps {
  steps: WorkflowStep[];
  currentStepIndex: number;
  onStepClick?: (index: number) => void;
}

export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  steps,
  currentStepIndex,
  onStepClick,
}) => {
  return (
    <nav aria-label="Workflow steps" className="w-full">
      <ol className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentStepIndex;
          const isCurrent = idx === currentStepIndex;
          const clickable = Boolean(onStepClick && idx <= currentStepIndex);

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStepClick?.(idx)}
                className={clsx(
                  'w-full text-left p-2.5 rounded-xl border transition-colors flex items-start gap-2.5',
                  isCurrent
                    ? 'bg-[#D9F99D]/50 border-forest-600 text-charcoal-900'
                    : isCompleted
                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900 hover:bg-emerald-50'
                    : 'bg-gray-50/70 border-gray-200 text-gray-500 cursor-default'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5',
                    isCurrent
                      ? 'bg-[#231113] text-[#F6EB4A]'
                      : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gray-200 text-gray-600'
                  )}
                >
                  {isCompleted ? <Check className="w-3 h-3" /> : idx + 1}
                </span>
                <span className="min-w-0">
                  <span className="text-xs font-bold block truncate">{step.label}</span>
                  {step.description && (
                    <span className="text-[10px] text-gray-500 block truncate">{step.description}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
