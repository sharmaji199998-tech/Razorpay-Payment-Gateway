import React, { useState } from 'react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { REGISTRATION_CURRENCY, REGISTRATION_FEE_INR } from '../constants/interests';
import type {
  RegistrationFieldErrors,
  RegistrationFieldName,
  RegistrationFormData,
} from '../types/registration';
import { validateField, validateRegistrationForm } from '../utils/validation';
import { FormInput } from './FormInput';
import { InterestDropdown } from './InterestDropdown';
import { PaymentButton } from './PaymentButton';

export interface RegistrationFormProps {
  formData: RegistrationFormData;
  onChange: (nextData: RegistrationFormData) => void;
  onSubmit: (sanitizedData: RegistrationFormData) => Promise<void>;
  isSubmitting: boolean;
  serverError: string | null;
  serverFieldErrors?: RegistrationFieldErrors;
  onDismissError?: () => void;
}

export const RegistrationForm: React.FC<RegistrationFormProps> = ({
  formData,
  onChange,
  onSubmit,
  isSubmitting,
  serverError,
  serverFieldErrors,
  onDismissError,
}) => {
  const [touched, setTouched] = useState<Partial<Record<RegistrationFieldName, boolean>>>({});
  const [clientErrors, setClientErrors] = useState<RegistrationFieldErrors>({});

  const mergedErrors: RegistrationFieldErrors = {
    ...serverFieldErrors,
    ...clientErrors,
  };

  const handleFieldChange = (field: RegistrationFieldName, rawValue: string) => {
    const nextValue =
      field === 'mobileNumber'
        ? rawValue.replace(/[^\d+\s-]/g, '').slice(0, 14)
        : rawValue;

    const updatedData: RegistrationFormData = {
      ...formData,
      [field]: nextValue,
    };

    onChange(updatedData);

    if (serverError && onDismissError) {
      onDismissError();
    }

    if (touched[field] || clientErrors[field] || serverFieldErrors?.[field]) {
      const nextError = validateField(field, nextValue);
      setClientErrors((prev) => {
        const copy = { ...prev };
        if (nextError) {
          copy[field] = nextError;
        } else {
          delete copy[field];
        }
        return copy;
      });
    }
  };

  const handleFieldBlur = (field: RegistrationFieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const error = validateField(field, formData[field]);
    setClientErrors((prev) => {
      const copy = { ...prev };
      if (error) {
        copy[field] = error;
      } else {
        delete copy[field];
      }
      return copy;
    });
  };

  const handleFormSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const { isValid, errors, sanitized } = validateRegistrationForm(formData);
    setTouched({
      firstName: true,
      lastName: true,
      email: true,
      mobileNumber: true,
      address: true,
      interestedIn: true,
    });
    setClientErrors(errors);

    if (!isValid) {
      const firstInvalidField = Object.keys(errors)[0];
      if (firstInvalidField) {
        const el = document.getElementById(firstInvalidField);
        el?.focus();
      }
      return;
    }

    await onSubmit(sanitized);
  };

  return (
    <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Registration Details
          </h2>
          <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
            ₹{REGISTRATION_FEE_INR} {REGISTRATION_CURRENCY}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Complete all required fields below to open Razorpay Checkout.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/80 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <div className="flex-1 leading-relaxed">{serverError}</div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormInput
          id="firstName"
          name="firstName"
          label="First Name"
          value={formData.firstName}
          onChange={(val) => handleFieldChange('firstName', val)}
          onBlur={() => handleFieldBlur('firstName')}
          placeholder="Aarav"
          autoComplete="given-name"
          required
          disabled={isSubmitting}
          maxLength={50}
          error={mergedErrors.firstName}
        />

        <FormInput
          id="lastName"
          name="lastName"
          label="Last Name"
          value={formData.lastName}
          onChange={(val) => handleFieldChange('lastName', val)}
          onBlur={() => handleFieldBlur('lastName')}
          placeholder="Sharma"
          autoComplete="family-name"
          required
          disabled={isSubmitting}
          maxLength={50}
          error={mergedErrors.lastName}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormInput
          id="email"
          name="email"
          type="email"
          label="Email Address"
          value={formData.email}
          onChange={(val) => handleFieldChange('email', val)}
          onBlur={() => handleFieldBlur('email')}
          placeholder="aarav.sharma@company.in"
          autoComplete="email"
          required
          disabled={isSubmitting}
          maxLength={120}
          error={mergedErrors.email}
        />

        <FormInput
          id="mobileNumber"
          name="mobileNumber"
          type="tel"
          label="Mobile Number"
          prefix="+91"
          value={formData.mobileNumber}
          onChange={(val) => handleFieldChange('mobileNumber', val)}
          onBlur={() => handleFieldBlur('mobileNumber')}
          placeholder="9876543210"
          autoComplete="tel-national"
          inputMode="numeric"
          required
          disabled={isSubmitting}
          maxLength={14}
          helperText="10-digit Indian mobile number"
          error={mergedErrors.mobileNumber}
        />
      </div>

      <InterestDropdown
        id="interestedIn"
        value={formData.interestedIn}
        onChange={(val) => handleFieldChange('interestedIn', val)}
        onBlur={() => handleFieldBlur('interestedIn')}
        disabled={isSubmitting}
        error={mergedErrors.interestedIn}
      />

      <FormInput
        id="address"
        name="address"
        label="Full Address"
        multiline
        rows={3}
        value={formData.address}
        onChange={(val) => handleFieldChange('address', val)}
        onBlur={() => handleFieldBlur('address')}
        placeholder="Flat / Street, Area, City, State, PIN Code"
        autoComplete="street-address"
        required
        disabled={isSubmitting}
        maxLength={400}
        showCharCount
        error={mergedErrors.address}
      />

      <div className="border-t border-slate-200 pt-4">
        <div className="mb-4 flex items-center justify-between text-sm">
          <span className="text-slate-600">Fixed registration fee</span>
          <span className="font-mono text-base font-semibold tabular-nums text-slate-900">
            ₹{REGISTRATION_FEE_INR}.00 {REGISTRATION_CURRENCY}
          </span>
        </div>

        <PaymentButton
          type="submit"
          label={`Submit & Pay ₹${REGISTRATION_FEE_INR}`}
          loadingLabel="Saving Registration & Opening Checkout..."
          isLoading={isSubmitting}
        />

        <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span>Secured by Razorpay</span>
          <span aria-hidden="true">·</span>
          <span>UPI, Cards, Netbanking &amp; Wallets</span>
        </div>
      </div>
    </form>
  );
};
