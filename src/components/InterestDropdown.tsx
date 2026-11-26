import React from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';
import { INTEREST_OPTIONS } from '../constants/interests';

export interface InterestDropdownProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  error?: string;
}

export const InterestDropdown: React.FC<InterestDropdownProps> = ({
  id = 'interestedIn',
  value,
  onChange,
  onBlur,
  disabled = false,
  error,
}) => {
  const errorId = `${id}-error`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        Interested In
        <span className="ml-0.5 text-red-600" aria-hidden="true">
          *
        </span>
      </label>

      <div className="relative">
        <select
          id={id}
          name="interestedIn"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          required
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`min-h-[44px] w-full appearance-none rounded-lg border bg-white py-2.5 pl-3.5 pr-10 text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
            value ? 'text-slate-900' : 'text-slate-400'
          } ${
            error
              ? 'border-red-500 focus-visible:border-red-600 focus-visible:ring-red-500/25'
              : 'border-slate-300 hover:border-slate-400 focus-visible:border-[#1E40AF] focus-visible:ring-[#1E40AF]/25'
          }`}
        >
          <option value="" disabled>
            Select your area of interest
          </option>
          {INTEREST_OPTIONS.map((option) => (
            <option key={option.id} value={option.value} className="text-slate-900">
              {option.value}
            </option>
          ))}
        </select>

        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
        />
      </div>

      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};
