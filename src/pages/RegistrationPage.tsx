import React, { useCallback, useRef, useState } from 'react';
import { ArrowUpRight, Building2 } from 'lucide-react';
import { PaymentStatus } from '../components/PaymentStatus';
import { RegistrationForm } from '../components/RegistrationForm';
import { INTEREST_OPTIONS, REGISTRATION_CURRENCY, REGISTRATION_FEE_INR } from '../constants/interests';
import { openRazorpayCheckout, verifyRazorpayPayment } from '../services/paymentService';
import {
  ApiRequestError,
  createRegistrationOrder,
  recordPaymentAttemptOutcome,
  retryRegistrationOrder,
} from '../services/registrationService';
import type {
  CreateOrderData,
  PaymentFlowStage,
  RazorpayFailedResponse,
  RazorpaySuccessResponse,
  RegistrationFieldErrors,
  RegistrationFormData,
  VerifiedRegistration,
} from '../types/registration';
import { generateIdempotencyKey } from '../utils/validation';

const HERO_IMAGE_PATH = '/src/assets/images/hero_advisory_studio_1795714872854.jpg';

const INITIAL_FORM_DATA: RegistrationFormData = {
  firstName: '',
  lastName: '',
  email: '',
  mobileNumber: '',
  address: '',
  interestedIn: '',
};

const PROCESS_STEPS = [
  {
    number: '01',
    title: 'Submit your profile',
    description:
      'Enter your contact details, address, and program track. Your record is validated and saved before payment begins.',
  },
  {
    number: '02',
    title: 'Complete ₹499 checkout via Razorpay',
    description:
      'Pay via UPI, debit/credit cards, netbanking, or wallets inside the official Razorpay Standard Checkout window.',
  },
  {
    number: '03',
    title: 'Receive verified confirmation',
    description:
      'Our server verifies the cryptographic Razorpay signature before confirming your registration and issuing a receipt.',
  },
];

export const RegistrationPage: React.FC = () => {
  const [formData, setFormData] = useState<RegistrationFormData>(INITIAL_FORM_DATA);
  const [stage, setStage] = useState<PaymentFlowStage>('form');
  const [orderData, setOrderData] = useState<CreateOrderData | null>(null);
  const [verifiedRegistration, setVerifiedRegistration] = useState<VerifiedRegistration | null>(
    null
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<RegistrationFieldErrors | undefined>(
    undefined
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const submittingLockRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const registrationSectionRef = useRef<HTMLDivElement | null>(null);

  const scrollToRegistration = useCallback(() => {
    registrationSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSelectProgram = useCallback(
    (programValue: string) => {
      setFormData((prev) => ({ ...prev, interestedIn: programValue }));
      if (stage === 'cancelled' || stage === 'failed' || stage === 'success') {
        setStage('form');
        setServerError(null);
        setStatusMessage(null);
      }
      scrollToRegistration();
    },
    [stage, scrollToRegistration]
  );

  const launchRazorpayCheckout = useCallback(async (activeOrder: CreateOrderData) => {
    setStage('checkout-open');
    setStatusMessage(null);

    const handlePaymentSuccess = async (rzpResponse: RazorpaySuccessResponse) => {
      setStage('verifying-payment');
      try {
        const verification = await verifyRazorpayPayment({
          registrationId: activeOrder.registrationId,
          razorpay_order_id: rzpResponse.razorpay_order_id,
          razorpay_payment_id: rzpResponse.razorpay_payment_id,
          razorpay_signature: rzpResponse.razorpay_signature,
          registrationToken: activeOrder.registrationToken,
        });

        setVerifiedRegistration(verification.data);
        setStage('success');
        setStatusMessage(null);
      } catch (error) {
        const message =
          error instanceof ApiRequestError
            ? error.message
            : 'Payment signature could not be verified. Please contact support with your Order ID or retry.';
        setStatusMessage(message);
        setStage('failed');
      } finally {
        submittingLockRef.current = false;
        setIsRetrying(false);
      }
    };

    const handlePaymentDismiss = async () => {
      await recordPaymentAttemptOutcome({
        registrationId: activeOrder.registrationId,
        registrationToken: activeOrder.registrationToken,
        razorpayOrderId: activeOrder.orderId,
        reason: 'cancelled',
        note: 'User closed Razorpay Checkout modal before completing payment',
      });

      setStatusMessage(
        'Payment was cancelled. You can try again below without re-entering your registration details.'
      );
      setStage('cancelled');
      submittingLockRef.current = false;
      setIsRetrying(false);
    };

    const handlePaymentFailure = async (failureResponse: RazorpayFailedResponse) => {
      const failureDescription =
        failureResponse?.error?.description ||
        failureResponse?.error?.reason ||
        'Your bank or payment provider declined the transaction.';

      await recordPaymentAttemptOutcome({
        registrationId: activeOrder.registrationId,
        registrationToken: activeOrder.registrationToken,
        razorpayOrderId: failureResponse?.error?.metadata?.order_id || activeOrder.orderId,
        razorpayPaymentId: failureResponse?.error?.metadata?.payment_id,
        reason: 'failed',
        note: failureDescription,
      });

      setStatusMessage(
        `${failureDescription} Your registration remains saved — click Retry Payment to try another payment method.`
      );
      setStage('failed');
      submittingLockRef.current = false;
      setIsRetrying(false);
    };

    try {
      await openRazorpayCheckout(activeOrder, {
        onSuccess: handlePaymentSuccess,
        onDismiss: handlePaymentDismiss,
        onFailure: handlePaymentFailure,
      });
    } catch (checkoutError) {
      const message =
        checkoutError instanceof Error
          ? checkoutError.message
          : 'Unable to open Razorpay Checkout modal. Please check your connection and retry.';
      setStatusMessage(message);
      setStage('failed');
      submittingLockRef.current = false;
      setIsRetrying(false);
    }
  }, []);

  const handleRegistrationSubmit = useCallback(
    async (sanitizedData: RegistrationFormData) => {
      if (submittingLockRef.current) {
        return;
      }

      submittingLockRef.current = true;
      setServerError(null);
      setServerFieldErrors(undefined);
      setStatusMessage(null);
      setStage('creating-order');

      try {
        const createdOrder = await createRegistrationOrder(
          sanitizedData,
          idempotencyKeyRef.current
        );
        setOrderData(createdOrder);
        await launchRazorpayCheckout(createdOrder);
      } catch (error) {
        submittingLockRef.current = false;
        setStage('form');

        if (error instanceof ApiRequestError) {
          setServerError(error.message);
          if (error.fieldErrors) {
            setServerFieldErrors(error.fieldErrors);
          }
          // If backend already saved the registration before a gateway hiccup, preserve ID/token for retry
          if (
            error.code === 'RAZORPAY_ORDER_FAILED' &&
            typeof error.meta?.registrationId === 'string' &&
            typeof error.meta?.registrationToken === 'string'
          ) {
            setOrderData({
              registrationId: error.meta.registrationId,
              registrationToken: error.meta.registrationToken,
              orderId: '',
              amount: REGISTRATION_FEE_INR * 100,
              amountInr: REGISTRATION_FEE_INR,
              currency: 'INR',
              keyId: import.meta.env.VITE_RAZORPAY_KEY_ID || '',
              receipt: null,
              paymentStatus: 'pending',
              customer: {
                name: `${sanitizedData.firstName} ${sanitizedData.lastName}`.trim(),
                firstName: sanitizedData.firstName,
                lastName: sanitizedData.lastName,
                email: sanitizedData.email,
                mobileNumber: sanitizedData.mobileNumber,
                interestedIn: sanitizedData.interestedIn,
              },
            });
          }
        } else {
          setServerError('Something went wrong while submitting your registration. Please try again.');
        }
      }
    },
    [launchRazorpayCheckout]
  );

  const handleRetryPayment = useCallback(async () => {
    if (submittingLockRef.current || !orderData) {
      return;
    }

    submittingLockRef.current = true;
    setIsRetrying(true);
    setStatusMessage(null);

    try {
      // If the user simply closed the modal and still has an active pending order, reuse it;
      // if payment failed or no order ID exists yet, ask backend for a fresh order linked to the SAME registration.
      let nextOrder = orderData;
      if (stage === 'failed' || !orderData.orderId) {
        nextOrder = await retryRegistrationOrder(
          orderData.registrationId,
          orderData.registrationToken
        );
        setOrderData(nextOrder);
      }

      await launchRazorpayCheckout(nextOrder);
    } catch (error) {
      submittingLockRef.current = false;
      setIsRetrying(false);
      const message =
        error instanceof ApiRequestError
          ? error.message
          : 'Unable to initialize payment retry right now. Please try again in a moment.';
      setStatusMessage(message);
      setStage('failed');
    }
  }, [orderData, stage, launchRazorpayCheckout]);

  const handleEditDetails = useCallback(() => {
    setStage('form');
    setServerError(null);
    setStatusMessage(null);
  }, []);

  const handleStartNewRegistration = useCallback(() => {
    setFormData(INITIAL_FORM_DATA);
    setOrderData(null);
    setVerifiedRegistration(null);
    setServerError(null);
    setServerFieldErrors(undefined);
    setStatusMessage(null);
    idempotencyKeyRef.current = generateIdempotencyKey();
    setStage('form');
  }, []);

  const handleFormDataChange = useCallback((nextData: RegistrationFormData) => {
    setFormData(nextData);
    // If key identity fields change while editing on the form, generate a fresh idempotency key
    // while backend deduplication still prevents unnecessary duplicate records.
    setServerFieldErrors(undefined);
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#overview"
            className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            Meridian
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#overview"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950"
            >
              Overview
            </a>
            <a
              href="#programs"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950"
            >
              Programs
            </a>
            <a
              href="#register"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950"
            >
              Registration
            </a>
            <a
              href="#process"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950"
            >
              How It Works
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={scrollToRegistration}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/40 focus-visible:ring-offset-2"
            >
              Register Now
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero & Focal Registration Workspace */}
        <section id="overview" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Proposition, Visual Context & Process */}
            <div className="space-y-8 lg:col-span-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <span>Priority Advisory Intake</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    ₹{REGISTRATION_FEE_INR} {REGISTRATION_CURRENCY} Fixed Fee
                  </span>
                </div>

                <h1
                  className="font-display font-bold tracking-tight text-slate-950 text-balance"
                  style={{
                    fontSize: 'clamp(2.25rem, 3.6vw, 3.125rem)',
                    lineHeight: 1.12,
                  }}
                >
                  Reserve your advisory consultation slot
                </h1>

                <p className="max-w-lg text-[15px] leading-relaxed text-slate-600 sm:text-base">
                  Submit your project profile and complete the one-time{' '}
                  <span className="font-mono font-medium tabular-nums text-slate-900">
                    ₹{REGISTRATION_FEE_INR}
                  </span>{' '}
                  registration fee via Razorpay. You receive a dedicated 45-minute partner review
                  and a written scoping roadmap credited in full toward any engagement.
                </p>
              </div>

              {/* Editorial Studio Photo with Mandatory Fallback */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {!heroImageFailed ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Meridian Advisory partner consultation room in natural daylight"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageFailed(true)}
                    className="aspect-[16/9] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500">
                    <Building2 className="h-8 w-8" aria-hidden="true" />
                    <span className="text-xs font-medium">Meridian Advisory Studio</span>
                  </div>
                )}
              </div>

              {/* Numbered Process Steps */}
              <div id="process" className="border-t border-slate-200 pt-6">
                <h2 className="text-sm font-semibold text-slate-900">
                  Registration &amp; Verification Process
                </h2>
                <ol className="mt-4 divide-y divide-slate-200">
                  {PROCESS_STEPS.map((step) => (
                    <li key={step.number} className="flex gap-4 py-3.5 first:pt-0 last:pb-0">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#1E40AF] pt-0.5">
                        {step.number}.
                      </span>
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                        <p className="text-xs leading-relaxed text-slate-600">{step.description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Right Column: Dominant Focal Anchor — Registration Form & Payment States */}
            <div
              id="register"
              ref={registrationSectionRef}
              className="scroll-mt-24 lg:col-span-7"
            >
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
                {stage === 'form' ? (
                  <RegistrationForm
                    formData={formData}
                    onChange={handleFormDataChange}
                    onSubmit={handleRegistrationSubmit}
                    isSubmitting={false}
                    serverError={serverError}
                    serverFieldErrors={serverFieldErrors}
                    onDismissError={() => setServerError(null)}
                  />
                ) : (
                  <PaymentStatus
                    stage={stage}
                    orderData={orderData}
                    verifiedRegistration={verifiedRegistration}
                    statusMessage={statusMessage}
                    isRetrying={isRetrying}
                    onRetryPayment={handleRetryPayment}
                    onEditDetails={handleEditDetails}
                    onStartNewRegistration={handleStartNewRegistration}
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Programs Section — Interactive Track Selection */}
        <section
          id="programs"
          className="border-t border-slate-200 bg-white py-14 sm:py-16"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl text-balance">
                Available Advisory Tracks
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                Select any track below to pre-fill your registration form. Every track includes
                direct senior review and a documented action plan for a flat{' '}
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  ₹{REGISTRATION_FEE_INR}
                </span>{' '}
                registration fee.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
              {INTEREST_OPTIONS.map((program) => {
                const isSelected = formData.interestedIn === program.value;

                return (
                  <div
                    key={program.id}
                    className="flex flex-col justify-between border-t border-slate-200 pt-6"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="text-base font-semibold text-slate-900">
                          <span className="mr-2 font-mono text-sm font-medium tabular-nums text-[#1E40AF]">
                            {program.index}.
                          </span>
                          {program.value}
                        </h3>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {program.summary}
                      </p>
                      <p className="mt-3 text-xs text-slate-500">
                        Deliverable: {program.deliverable}
                      </p>
                    </div>

                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => handleSelectProgram(program.value)}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]/30 focus-visible:ring-offset-2 rounded ${
                          isSelected
                            ? 'text-emerald-700'
                            : 'text-[#1E40AF] hover:text-[#1E3A8A]'
                        }`}
                      >
                        <span>
                          {isSelected ? 'Selected in Registration Form' : 'Select This Track'}
                        </span>
                        <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-[#F8FAFC] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-slate-900">Meridian</span>
            <span aria-hidden="true">·</span>
            <span>Payments processed securely via Razorpay Standard Checkout</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#overview" className="transition-colors hover:text-slate-900">
              Overview
            </a>
            <a href="#programs" className="transition-colors hover:text-slate-900">
              Programs
            </a>
            <a href="#register" className="transition-colors hover:text-slate-900">
              Register
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
