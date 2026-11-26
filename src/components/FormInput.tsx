import React from 'react';
import { AlertCircle } from 'lucide-react';

export interface FormInputProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: 'text' | 'email' | 'tel';
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helperText?: string;
  prefix?: string;
  maxLength?: number;
  showCharCount?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}

export const FormInput: React.FC<FormInputProps> = ({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  type = 'text',
  multiline = false,
  rows = 3,
  placeholder,
  autoComplete,
  required = false,
  disabled = false,
  error,
  helperText,
  prefix,
  maxLength,
  showCharCount = false,
  inputMode,
}) => {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  const baseFieldClasses = `w-full rounded-lg border bg-white text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
    error
      ? 'border-red-500 focus-visible:border-red-600 focus-visible:ring-red-500/25'
      : 'border-slate-300 hover:border-slate-400 focus-visible:border-[#1E40AF] focus-visible:ring-[#1E40AF]/25'
  }`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-slate-800"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {showCharCount && typeof maxLength === 'number' && (
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {value.length}/{maxLength}
          </span>
        )}
      </div>

      {multiline ? (
        <textarea
          id={id}
          name={name}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${baseFieldClasses} min-h-[96px] resize-y px-3.5 py-2.5 leading-relaxed`}
        />
      ) : prefix ? (
        <div className="relative flex items-stretch">
          <span
            aria-hidden="true"
            className={`inline-flex items-center rounded-l-lg border border-r-0 bg-slate-50 px-3 font-mono text-sm font-medium text-slate-600 select-none ${
              error ? 'border-red-500' : 'border-slate-300'
            }`}
          >
            {prefix}
          </span>
          <input
            id={id}
            name={name}
            type={type}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            placeholder={placeholder}
            autoComplete={autoComplete}
            required={required}
            disabled={disabled}
            maxLength={maxLength}
            inputMode={inputMode}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={`${baseFieldClasses} min-h-[44px] rounded-l-none px-3.5 py-2.5 font-mono tabular-nums`}
          />
        </div>
      ) : (
        <input
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          maxLength={maxLength}
          inputMode={inputMode}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${baseFieldClasses} min-h-[44px] px-3.5 py-2.5`}
        />
      )}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-slate-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
};
