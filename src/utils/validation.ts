import { INTEREST_OPTIONS } from '../constants/interests';
import type {
  RegistrationFieldErrors,
  RegistrationFieldName,
  RegistrationFormData,
} from '../types/registration';

const NAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{0,49}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

const VALID_INTEREST_VALUES = new Set(INTEREST_OPTIONS.map((item) => item.value));

export function sanitizeText(value: string, preserveNewlines = false): string {
  const withoutControl = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '');

  if (preserveNewlines) {
    return withoutControl.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  return withoutControl.replace(/\s+/g, ' ').trim();
}

export function normalizeIndianMobile(rawValue: string): string {
  let digits = rawValue.replace(/[\s()-]/g, '').trim();
  if (digits.startsWith('+91')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  return digits.replace(/\D/g, '');
}

export function sanitizeRegistrationForm(data: RegistrationFormData): RegistrationFormData {
  return {
    firstName: sanitizeText(data.firstName),
    lastName: sanitizeText(data.lastName),
    email: sanitizeText(data.email).toLowerCase(),
    mobileNumber: normalizeIndianMobile(data.mobileNumber),
    address: sanitizeText(data.address, true),
    interestedIn: sanitizeText(data.interestedIn),
  };
}

export function validateField(field: RegistrationFieldName, rawValue: string): string | undefined {
  switch (field) {
    case 'firstName': {
      const value = sanitizeText(rawValue);
      if (!value) return 'First name is required.';
      if (value.length < 2) return 'First name must be at least 2 characters.';
      if (value.length > 50) return 'First name cannot exceed 50 characters.';
      if (!NAME_REGEX.test(value)) return 'Use letters, spaces, hyphens, or periods only.';
      return undefined;
    }

    case 'lastName': {
      const value = sanitizeText(rawValue);
      if (!value) return 'Last name is required.';
      if (value.length > 50) return 'Last name cannot exceed 50 characters.';
      if (!NAME_REGEX.test(value)) return 'Use letters, spaces, hyphens, or periods only.';
      return undefined;
    }

    case 'email': {
      const value = sanitizeText(rawValue).toLowerCase();
      if (!value) return 'Email address is required.';
      if (value.length > 120 || !EMAIL_REGEX.test(value)) {
        return 'Enter a valid email address (e.g. name@company.com).';
      }
      return undefined;
    }

    case 'mobileNumber': {
      const digits = normalizeIndianMobile(rawValue);
      if (!digits) return 'Mobile number is required.';
      if (!INDIAN_MOBILE_REGEX.test(digits)) {
        return 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
      }
      return undefined;
    }

    case 'address': {
      const value = sanitizeText(rawValue, true);
      if (!value) return 'Full address is required.';
      if (value.length < 10) return 'Please enter your complete street address and city (min 10 characters).';
      if (value.length > 400) return 'Address cannot exceed 400 characters.';
      return undefined;
    }

    case 'interestedIn': {
      const value = sanitizeText(rawValue);
      if (!value) return 'Please select an area of interest.';
      if (!VALID_INTEREST_VALUES.has(value)) return 'Please choose one of the listed options.';
      return undefined;
    }

    default:
      return undefined;
  }
}

export function validateRegistrationForm(data: RegistrationFormData): {
  isValid: boolean;
  errors: RegistrationFieldErrors;
  sanitized: RegistrationFormData;
} {
  const sanitized = sanitizeRegistrationForm(data);
  const errors: RegistrationFieldErrors = {};

  (Object.keys(sanitized) as RegistrationFieldName[]).forEach((field) => {
    const error = validateField(field, sanitized[field]);
    if (error) {
      errors[field] = error;
    }
  });

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `reg_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 12);
  return `reg_${Date.now().toString(36)}_${randomPart}`;
}
