import React, { forwardRef } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, className, id, rows = 3, ...props }, ref) => {
    const textareaId = id || props.name;
    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={textareaId} className="block text-xs font-semibold text-charcoal-700">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          className={twMerge(
            clsx(
              'w-full px-3 py-2 text-sm bg-white border rounded-md shadow-sm transition-colors',
              'focus:outline-none focus:ring-2 focus:ring-forest-500 focus:border-forest-500',
              'disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed',
              error ? 'border-red-500 focus:ring-red-400' : 'border-gray-300',
              className
            )
          )}
          {...props}
        />
        {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
        {!error && helperText && <p className="text-xs text-charcoal-500">{helperText}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
