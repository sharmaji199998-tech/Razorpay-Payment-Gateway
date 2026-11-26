import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { REGISTRATION_CURRENCY, REGISTRATION_FEE_INR } from '../constants/interests';
import type {
  CreateOrderData,
  PaymentFlowStage,
  VerifiedRegistration,
} from '../types/registration';
import { PaymentButton } from './PaymentButton';

export interface PaymentStatusProps {
  stage: Exclude<PaymentFlowStage, 'form'>;
  orderData: CreateOrderData | null;
  verifiedRegistration: VerifiedRegistration | null;
  statusMessage: string | null;
  isRetrying: boolean;
  onRetryPayment: () => Promise<void>;
  onEditDetails: () => void;
  onStartNewRegistration: () => void;
}

export const PaymentStatus: React.FC<PaymentStatusProps> = ({
  stage,
  orderData,
  verifiedRegistration,
  statusMessage,
  isRetrying,
  onRetryPayment,
  onEditDetails,
  onStartNewRegistration,
}) => {
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyTransactionId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  if (stage === 'creating-order' || stage === 'verifying-payment') {
    const title =
      stage === 'creating-order'
        ? 'Preparing your Razorpay order'
        : 'Verifying payment signature';
    const subtitle =
      stage === 'creating-order'
        ? 'Saving your registration details and generating a ₹499 INR order on the server.'
        : 'Confirming your transaction authenticity with our backend before issuing your receipt.';

    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center py-10 text-center">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[#1E40AF]">
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">{title}</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-600">{subtitle}</p>
        <p className="mt-6 text-xs text-slate-400">
          Please do not refresh or close this tab.
        </p>
      </div>
    );
  }

  if (stage === 'checkout-open') {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center py-10 text-center">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[#1E40AF]">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Razorpay Checkout is open
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-600">
          Complete your ₹{REGISTRATION_FEE_INR} {REGISTRATION_CURRENCY} payment inside the
          Razorpay payment window to confirm your registration.
        </p>
        {orderData && (
          <dl className="mt-6 w-full max-w-sm divide-y divide-slate-200 border-y border-slate-200 text-left text-xs">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500">Order ID</dt>
              <dd className="font-mono font-medium text-slate-800">{orderData.orderId}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500">Applicant</dt>
              <dd className="font-medium text-slate-800">{orderData.customer.name}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500">Amount</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                ₹{orderData.amountInr}.00 {orderData.currency}
              </dd>
            </div>
          </dl>
        )}
      </div>
    );
  }

  if (stage === 'success' && verifiedRegistration) {
    const formattedDate = verifiedRegistration.paidAt
      ? new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(verifiedRegistration.paidAt))
      : new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date());

    return (
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <div className="flex items-center gap-2.5 text-emerald-700">
            <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold">Payment Verified &amp; Confirmed</span>
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Registration Complete
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Thank you, {verifiedRegistration.firstName}. Your registration has been saved and
            your payment of{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              ₹{verifiedRegistration.amount}.00 {verifiedRegistration.currency}
            </span>{' '}
            is verified.
          </p>
        </div>

        <dl className="divide-y divide-slate-200 border-b border-slate-200 text-sm">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Transaction ID</dt>
            <dd className="flex items-center gap-2 font-mono text-xs font-medium text-slate-900 sm:text-sm">
              <span className="truncate">{verifiedRegistration.razorpayPaymentId}</span>
              <button
                type="button"
                onClick={() => handleCopyTransactionId(verifiedRegistration.razorpayPaymentId)}
                aria-label="Copy transaction ID"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/30"
              >
                {copiedId ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Razorpay Order ID</dt>
            <dd className="font-mono text-xs font-medium text-slate-800 sm:text-sm">
              {verifiedRegistration.razorpayOrderId}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Registration ID</dt>
            <dd className="font-mono text-xs font-medium text-slate-800 sm:text-sm">
              {verifiedRegistration.registrationId}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Amount Paid</dt>
            <dd className="font-mono font-semibold tabular-nums text-emerald-800">
              ₹{verifiedRegistration.amount}.00 {verifiedRegistration.currency}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="shrink-0 text-slate-500">Applicant</dt>
            <dd className="text-right font-medium text-slate-900">
              {verifiedRegistration.fullName}
              <span className="block text-xs font-normal text-slate-500">
                {verifiedRegistration.email} · +91 {verifiedRegistration.mobileNumber}
              </span>
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="shrink-0 text-slate-500">Interested In</dt>
            <dd className="text-right font-medium text-slate-900">
              {verifiedRegistration.interestedIn}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Confirmed On</dt>
            <dd className="font-mono text-xs tabular-nums text-slate-700">{formattedDate}</dd>
          </div>
        </dl>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/30"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Print Receipt</span>
          </button>

          <button
            type="button"
            onClick={onStartNewRegistration}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New Registration</span>
          </button>
        </div>
      </div>
    );
  }

  // Cancelled or Failed state — registration record is preserved; user can retry without duplicates
  const isCancelled = stage === 'cancelled';

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div
          className={`flex items-center gap-2.5 ${
            isCancelled ? 'text-amber-800' : 'text-red-700'
          }`}
        >
          {isCancelled ? (
            <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
          )}
          <span className="text-sm font-semibold">
            {isCancelled ? 'Payment Cancelled' : 'Payment Failed'}
          </span>
        </div>

        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {isCancelled
            ? 'Payment was cancelled. You can try again.'
            : 'We could not complete your payment.'}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {statusMessage ||
            (isCancelled
              ? 'Your registration details remain safely saved. Retry payment below to complete your ₹499 INR registration without re-entering your information.'
              : 'Your registration details have been preserved. You can retry payment immediately using a fresh Razorpay order.')}
        </p>
      </div>

      {orderData && (
        <dl className="divide-y divide-slate-200 border-b border-slate-200 text-sm">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Saved Registration ID</dt>
            <dd className="font-mono text-xs font-medium text-slate-800">
              {orderData.registrationId}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Applicant</dt>
            <dd className="font-medium text-slate-900">{orderData.customer.name}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Program</dt>
            <dd className="text-right font-medium text-slate-800">
              {orderData.customer.interestedIn}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Payment Status</dt>
            <dd
              className={`font-medium ${
                isCancelled ? 'text-amber-800' : 'text-red-700'
              }`}
            >
              {isCancelled ? 'Pending Payment' : 'Failed — Retry Available'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">Amount Due</dt>
            <dd className="font-mono font-semibold tabular-nums text-slate-900">
              ₹{orderData.amountInr}.00 {orderData.currency}
            </dd>
          </div>
        </dl>
      )}

      <div className="space-y-3">
        <PaymentButton
          type="button"
          label={`Retry Payment — ₹${REGISTRATION_FEE_INR}`}
          loadingLabel="Re-opening Razorpay Checkout..."
          isLoading={isRetrying}
          onClick={onRetryPayment}
        />

        <button
          type="button"
          onClick={onEditDetails}
          disabled={isRetrying}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Return to Registration Form
        </button>
      </div>
    </div>
  );
};
