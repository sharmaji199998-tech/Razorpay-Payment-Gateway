import React from 'react';
import { ArrowRight, Loader2, Lock } from 'lucide-react';
import { REGISTRATION_FEE_INR } from '../constants/interests';

export interface PaymentButtonProps {
  type?: 'submit' | 'button';
  label?: string;
  loadingLabel?: string;
  isLoading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  variant?: 'primary' | 'secondary';
  showSecurityIcon?: boolean;
}

export const PaymentButton: React.FC<PaymentButtonProps> = ({
  type = 'submit',
  label = `Submit & Pay ₹${REGISTRATION_FEE_INR}`,
  loadingLabel = 'Preparing Razorpay Checkout...',
  isLoading = false,
  disabled = false,
  onClick,
  variant = 'primary',
  showSecurityIcon = true,
}) => {
  const isDisabled = disabled || isLoading;

  const variantClasses =
    variant === 'primary'
      ? 'bg-[#1E40AF] text-white hover:bg-[#1E3A8A] focus-visible:ring-[#1E40AF]/40 disabled:bg-slate-400'
      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus-visible:ring-slate-400/40 disabled:bg-slate-100 disabled:text-slate-400';

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      aria-busy={isLoading}
      className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-lg px-5 py-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${variantClasses}`}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <>
          {showSecurityIcon && variant === 'primary' && (
            <Lock className="h-4 w-4 shrink-0 opacity-90" aria-hidden="true" />
          )}
          <span>{label}</span>
          {variant === 'primary' && (
            <ArrowRight className="h-4 w-4 shrink-0 opacity-90" aria-hidden="true" />
          )}
        </>
      )}
    </button>
  );
};
