const mongoose = require('mongoose');
const { AppError } = require('./errorHandler');

const NAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{0,49}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,64}$/;
const RAZORPAY_ID_REGEX = /^[a-zA-Z0-9_]{6,64}$/;
const HEX_SIGNATURE_REGEX = /^[a-f0-9]{64}$/i;

// Easy-to-update list of allowed "Interested In" values (synchronized with frontend)
const ALLOWED_INTERESTS = [
  'Business Strategy & Growth Advisory',
  'Full-Stack Web & Product Engineering',
  'Performance Marketing & Lead Generation',
  'Cloud Architecture & DevOps',
  'Brand Identity & UI/UX Design',
  'Financial & Compliance Consulting',
];

function sanitizeString(value, { preserveNewlines = false } = {}) {
  if (typeof value !== 'string') {
    return null;
  }

  let cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '');

  if (preserveNewlines) {
    cleaned = cleaned.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  } else {
    cleaned = cleaned.replace(/\s+/g, ' ').trim();
  }

  return cleaned;
}

function normalizeIndianMobile(value) {
  if (typeof value !== 'string') {
    return null;
  }

  let digits = value.replace(/[\s()-]/g, '').trim();
  if (digits.startsWith('+91')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  return digits;
}

function validateCreateOrderInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const errors = {};

  const firstName = sanitizeString(body.firstName);
  const lastName = sanitizeString(body.lastName);
  const emailRaw = sanitizeString(body.email);
  const email = emailRaw ? emailRaw.toLowerCase() : null;
  const mobileNumber = normalizeIndianMobile(body.mobileNumber);
  const address = sanitizeString(body.address, { preserveNewlines: true });
  const interestedIn = sanitizeString(body.interestedIn);

  if (!firstName || firstName.length < 2 || firstName.length > 50 || !NAME_REGEX.test(firstName)) {
    errors.firstName = 'Enter a valid first name (2–50 letters).';
  }

  if (!lastName || lastName.length < 1 || lastName.length > 50 || !NAME_REGEX.test(lastName)) {
    errors.lastName = 'Enter a valid last name (1–50 letters).';
  }

  if (!email || email.length > 120 || !EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!mobileNumber || !INDIAN_MOBILE_REGEX.test(mobileNumber)) {
    errors.mobileNumber = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
  }

  if (!address || address.length < 10 || address.length > 400) {
    errors.address = 'Enter your full address (10–400 characters).';
  }

  if (!interestedIn || !ALLOWED_INTERESTS.includes(interestedIn)) {
    errors.interestedIn = 'Please select a valid area of interest from the list.';
  }

  const headerIdempotencyKey = req.get('X-Idempotency-Key');
  const rawIdempotencyKey = headerIdempotencyKey || body.idempotencyKey;
  let idempotencyKey = null;

  if (rawIdempotencyKey !== undefined && rawIdempotencyKey !== null && rawIdempotencyKey !== '') {
    const cleanedKey = sanitizeString(rawIdempotencyKey);
    if (!cleanedKey || !IDEMPOTENCY_KEY_REGEX.test(cleanedKey)) {
      errors.idempotencyKey = 'Invalid idempotency key format.';
    } else {
      idempotencyKey = cleanedKey;
    }
  }

  if (Object.keys(errors).length > 0) {
    return next(
      new AppError(
        'Please correct the highlighted registration fields.',
        400,
        'VALIDATION_ERROR',
        errors
      )
    );
  }

  // Strictly whitelist validated fields (never accept client-supplied amount or currency)
  req.validatedRegistration = {
    firstName,
    lastName,
    email,
    mobileNumber,
    address,
    interestedIn,
    idempotencyKey,
  };

  return next();
}

function validateVerifyPaymentInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const registrationId = sanitizeString(body.registrationId);
  const razorpayOrderId = sanitizeString(body.razorpay_order_id);
  const razorpayPaymentId = sanitizeString(body.razorpay_payment_id);
  const razorpaySignature = sanitizeString(body.razorpay_signature);
  const registrationToken = sanitizeString(req.get('X-Registration-Token') || body.registrationToken);

  const errors = {};

  if (!registrationId || !mongoose.Types.ObjectId.isValid(registrationId)) {
    errors.registrationId = 'Valid registration ID is required.';
  }
  if (!razorpayOrderId || !RAZORPAY_ID_REGEX.test(razorpayOrderId)) {
    errors.razorpay_order_id = 'Valid Razorpay order ID is required.';
  }
  if (!razorpayPaymentId || !RAZORPAY_ID_REGEX.test(razorpayPaymentId)) {
    errors.razorpay_payment_id = 'Valid Razorpay payment ID is required.';
  }
  if (!razorpaySignature || !HEX_SIGNATURE_REGEX.test(razorpaySignature)) {
    errors.razorpay_signature = 'Valid Razorpay signature is required.';
  }
  if (!registrationToken || registrationToken.length < 32) {
    errors.registrationToken = 'Missing or invalid registration access token.';
  }

  if (Object.keys(errors).length > 0) {
    return next(
      new AppError('Invalid payment verification payload.', 400, 'VALIDATION_ERROR', errors)
    );
  }

  req.validatedVerification = {
    registrationId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    registrationToken,
  };

  return next();
}

function validateRetryOrderInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const registrationId = sanitizeString(body.registrationId);
  const registrationToken = sanitizeString(req.get('X-Registration-Token') || body.registrationToken);

  if (!registrationId || !mongoose.Types.ObjectId.isValid(registrationId)) {
    return next(new AppError('Valid registration ID is required.', 400, 'VALIDATION_ERROR'));
  }
  if (!registrationToken || registrationToken.length < 32) {
    return next(
      new AppError('Missing or invalid registration access token.', 401, 'UNAUTHORIZED')
    );
  }

  req.validatedRetry = {
    registrationId,
    registrationToken,
  };

  return next();
}

function validatePaymentEventInput(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const registrationId = sanitizeString(body.registrationId);
  const registrationToken = sanitizeString(req.get('X-Registration-Token') || body.registrationToken);
  const reason = sanitizeString(body.reason);
  const razorpayOrderId = sanitizeString(body.razorpay_order_id);
  const razorpayPaymentId = body.razorpay_payment_id
    ? sanitizeString(body.razorpay_payment_id)
    : null;
  const note = body.note ? sanitizeString(body.note) : null;

  if (!registrationId || !mongoose.Types.ObjectId.isValid(registrationId)) {
    return next(new AppError('Valid registration ID is required.', 400, 'VALIDATION_ERROR'));
  }
  if (!registrationToken || registrationToken.length < 32) {
    return next(
      new AppError('Missing or invalid registration access token.', 401, 'UNAUTHORIZED')
    );
  }
  if (reason !== 'failed' && reason !== 'cancelled') {
    return next(new AppError('Reason must be either "failed" or "cancelled".', 400, 'VALIDATION_ERROR'));
  }
  if (!razorpayOrderId || !RAZORPAY_ID_REGEX.test(razorpayOrderId)) {
    return next(new AppError('Valid Razorpay order ID is required.', 400, 'VALIDATION_ERROR'));
  }

  req.validatedEvent = {
    registrationId,
    registrationToken,
    reason,
    razorpayOrderId,
    razorpayPaymentId: razorpayPaymentId && RAZORPAY_ID_REGEX.test(razorpayPaymentId) ? razorpayPaymentId : null,
    note: note ? note.slice(0, 250) : null,
  };

  return next();
}

module.exports = {
  ALLOWED_INTERESTS,
  validateCreateOrderInput,
  validateVerifyPaymentInput,
  validateRetryOrderInput,
  validatePaymentEventInput,
};
