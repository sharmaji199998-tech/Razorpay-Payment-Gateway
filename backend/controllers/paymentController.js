const mongoose = require('mongoose');
const Registration = require('../models/Registration');
const env = require('../config/env');
const { AppError } = require('../middleware/errorHandler');
const {
  createAccessTokenPair,
  verifyAccessToken,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
} = require('../services/paymentService');

const DUPLICATE_REUSE_WINDOW_MS = 30 * 60 * 1000; // 30 minutes

function buildOrderResponse(registration, registrationToken) {
  return {
    success: true,
    data: {
      registrationId: String(registration._id),
      orderId: registration.razorpayOrderId,
      amount: env.registrationFeePaise,
      amountInr: env.registrationFeeInr,
      currency: env.paymentCurrency,
      keyId: env.razorpayKeyId,
      receipt: registration.receipt,
      paymentStatus: registration.paymentStatus,
      registrationToken,
      customer: {
        name: `${registration.firstName} ${registration.lastName}`.trim(),
        firstName: registration.firstName,
        lastName: registration.lastName,
        email: registration.email,
        mobileNumber: registration.mobileNumber,
        interestedIn: registration.interestedIn,
      },
    },
  };
}

function buildPublicRegistrationSummary(registration) {
  return {
    registrationId: String(registration._id),
    firstName: registration.firstName,
    lastName: registration.lastName,
    fullName: `${registration.firstName} ${registration.lastName}`.trim(),
    email: registration.email,
    mobileNumber: registration.mobileNumber,
    address: registration.address,
    interestedIn: registration.interestedIn,
    amount: registration.amount,
    amountInPaise: registration.amountInPaise,
    currency: registration.currency,
    receipt: registration.receipt,
    razorpayOrderId: registration.razorpayOrderId,
    razorpayPaymentId: registration.razorpayPaymentId,
    paymentStatus: registration.paymentStatus,
    paidAt: registration.paidAt,
    createdAt: registration.createdAt,
    updatedAt: registration.updatedAt,
  };
}

/**
 * POST /api/payment/create-order
 * Validates input, persists (or reuses recent unpaid) registration in MongoDB,
 * creates a fixed ₹499 INR (49900 paise) Razorpay order, and returns checkout details.
 */
async function createOrder(req, res, next) {
  try {
    const {
      firstName,
      lastName,
      email,
      mobileNumber,
      address,
      interestedIn,
      idempotencyKey,
    } = req.validatedRegistration;

    let registration = null;

    // 1. Idempotent lookup by client-provided idempotency key (prevents double-submit duplicates)
    if (idempotencyKey) {
      registration = await Registration.findOne({ idempotencyKey }).select('+accessTokenHash');
      if (registration && registration.paymentStatus === 'paid') {
        return next(
          new AppError(
            'This registration has already been paid.',
            409,
            'ALREADY_PAID',
            {
              registrationId: String(registration._id),
              razorpayPaymentId: registration.razorpayPaymentId,
            }
          )
        );
      }
    }

    // 2. Reuse recent unpaid registration for the same email + mobile + interest to prevent duplicates
    if (!registration) {
      const windowStart = new Date(Date.now() - DUPLICATE_REUSE_WINDOW_MS);
      registration = await Registration.findOne({
        email,
        mobileNumber,
        interestedIn,
        paymentStatus: { $in: ['pending', 'failed'] },
        createdAt: { $gte: windowStart },
      })
        .sort({ createdAt: -1 })
        .select('+accessTokenHash');
    }

    const { token: registrationToken, hash: accessTokenHash } = createAccessTokenPair();

    if (registration) {
      // Update latest contact details while preserving the existing record and payment history
      registration.firstName = firstName;
      registration.lastName = lastName;
      registration.address = address;
      registration.amount = env.registrationFeeInr;
      registration.amountInPaise = env.registrationFeePaise;
      registration.currency = env.paymentCurrency;
      registration.accessTokenHash = accessTokenHash;
      if (idempotencyKey && !registration.idempotencyKey) {
        registration.idempotencyKey = idempotencyKey;
      }

      // Reuse existing pending Razorpay order if present; create a fresh order if missing or previously failed
      if (!registration.razorpayOrderId || registration.paymentStatus === 'failed') {
        let razorpayOrderData;
        try {
          razorpayOrderData = await createRazorpayOrder(registration);
        } catch (rzpError) {
          console.error('[Razorpay] Order creation failed:', rzpError.error?.description || rzpError.message);
          await registration.save();
          return next(
            new AppError(
              'Unable to initialize payment gateway right now. Your registration details are saved—please try again.',
              502,
              'RAZORPAY_ORDER_FAILED'
            )
          );
        }

        registration.razorpayOrderId = razorpayOrderData.order.id;
        registration.receipt = razorpayOrderData.receipt;
        registration.paymentStatus = 'pending';
        registration.paymentHistory.push({
          event: 'order_retried',
          orderId: razorpayOrderData.order.id,
          status: 'pending',
          note: 'Fresh Razorpay order created for existing unpaid registration',
          timestamp: new Date(),
        });
      }

      await registration.save();
      return res.status(200).json(buildOrderResponse(registration, registrationToken));
    }

    // 3. Save new registration in MongoDB BEFORE creating the Razorpay order
    const newRegistration = new Registration({
      firstName,
      lastName,
      email,
      mobileNumber,
      address,
      interestedIn,
      amount: env.registrationFeeInr,
      amountInPaise: env.registrationFeePaise,
      currency: env.paymentCurrency,
      paymentStatus: 'pending',
      idempotencyKey: idempotencyKey || undefined,
      accessTokenHash,
    });

    await newRegistration.save();

    // 4. Create Razorpay order for strictly 49900 paise (₹499 INR)
    let razorpayOrderData;
    try {
      razorpayOrderData = await createRazorpayOrder(newRegistration);
    } catch (rzpError) {
      console.error('[Razorpay] Order creation failed:', rzpError.error?.description || rzpError.message);
      return next(
        new AppError(
          'Your registration was saved, but we could not connect to Razorpay. Please retry payment.',
          502,
          'RAZORPAY_ORDER_FAILED',
          {
            registrationId: String(newRegistration._id),
            registrationToken,
          }
        )
      );
    }

    // 5. Persist Razorpay order ID and receipt atomically on the registration record
    const updatedRegistration = await Registration.findByIdAndUpdate(
      newRegistration._id,
      {
        $set: {
          razorpayOrderId: razorpayOrderData.order.id,
          receipt: razorpayOrderData.receipt,
          paymentStatus: 'pending',
        },
        $push: {
          paymentHistory: {
            event: 'order_created',
            orderId: razorpayOrderData.order.id,
            status: 'pending',
            note: 'Initial Razorpay order created for ₹499 INR',
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    return res.status(201).json(buildOrderResponse(updatedRegistration, registrationToken));
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/payment/verify
 * Verifies Razorpay HMAC-SHA256 signature on the server using timing-safe comparison,
 * validates order ownership, and atomically marks the registration as paid.
 */
async function verifyPayment(req, res, next) {
  try {
    const {
      registrationId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      registrationToken,
    } = req.validatedVerification;

    const registration = await Registration.findById(registrationId).select('+accessTokenHash');

    if (!registration) {
      return next(new AppError('Registration record not found.', 404, 'REGISTRATION_NOT_FOUND'));
    }

    if (!verifyAccessToken(registrationToken, registration.accessTokenHash)) {
      return next(
        new AppError('Unauthorized payment verification request.', 403, 'FORBIDDEN')
      );
    }

    // Ensure the submitted Razorpay order ID matches the order stored on this registration
    if (!registration.razorpayOrderId || registration.razorpayOrderId !== razorpayOrderId) {
      return next(
        new AppError(
          'Payment order does not match this registration record.',
          400,
          'ORDER_MISMATCH'
        )
      );
    }

    // Prevent duplicate verification: return idempotently if already verified with the same payment ID
    if (registration.paymentStatus === 'paid') {
      if (registration.razorpayPaymentId === razorpayPaymentId) {
        return res.status(200).json({
          success: true,
          alreadyVerified: true,
          message: 'Payment has already been verified.',
          data: buildPublicRegistrationSummary(registration),
        });
      }
      return next(
        new AppError(
          'This registration has already been paid with another transaction.',
          409,
          'ALREADY_PAID'
        )
      );
    }

    // Verify HMAC-SHA256 signature server-side with timing-safe comparison
    const isSignatureValid = verifyPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isSignatureValid) {
      await Registration.updateOne(
        { _id: registration._id, paymentStatus: { $ne: 'paid' } },
        {
          $push: {
            paymentHistory: {
              event: 'verification_failed',
              orderId: razorpayOrderId,
              paymentId: razorpayPaymentId,
              status: registration.paymentStatus,
              note: 'HMAC-SHA256 signature verification failed',
              timestamp: new Date(),
            },
          },
        }
      );

      return next(
        new AppError(
          'Payment signature verification failed. Payment was not confirmed.',
          400,
          'INVALID_SIGNATURE'
        )
      );
    }

    // Atomically mark registration as paid only if not already paid
    const confirmedRegistration = await Registration.findOneAndUpdate(
      {
        _id: registration._id,
        razorpayOrderId,
        paymentStatus: { $ne: 'paid' },
      },
      {
        $set: {
          paymentStatus: 'paid',
          razorpayPaymentId,
          paidAt: new Date(),
        },
        $push: {
          paymentHistory: {
            event: 'payment_verified',
            orderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
            status: 'paid',
            note: 'Server-side HMAC-SHA256 payment signature verified',
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!confirmedRegistration) {
      const latest = await Registration.findById(registration._id);
      if (latest && latest.paymentStatus === 'paid' && latest.razorpayPaymentId === razorpayPaymentId) {
        return res.status(200).json({
          success: true,
          alreadyVerified: true,
          message: 'Payment verified successfully.',
          data: buildPublicRegistrationSummary(latest),
        });
      }
      return next(
        new AppError('Payment state changed during verification. Please refresh.', 409, 'CONFLICT')
      );
    }

    return res.status(200).json({
      success: true,
      alreadyVerified: false,
      message: 'Payment verified and registration confirmed.',
      data: buildPublicRegistrationSummary(confirmedRegistration),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/payment/retry-order
 * Generates a fresh Razorpay order for an existing unpaid/failed registration
 * without creating duplicate registration documents.
 */
async function retryOrder(req, res, next) {
  try {
    const { registrationId, registrationToken } = req.validatedRetry;

    const registration = await Registration.findById(registrationId).select('+accessTokenHash');

    if (!registration) {
      return next(new AppError('Registration record not found.', 404, 'REGISTRATION_NOT_FOUND'));
    }

    if (!verifyAccessToken(registrationToken, registration.accessTokenHash)) {
      return next(new AppError('Unauthorized payment retry request.', 403, 'FORBIDDEN'));
    }

    if (registration.paymentStatus === 'paid') {
      return next(
        new AppError(
          'This registration has already been paid.',
          409,
          'ALREADY_PAID',
          {
            registrationId: String(registration._id),
            razorpayPaymentId: registration.razorpayPaymentId,
          }
        )
      );
    }

    let razorpayOrderData;
    try {
      razorpayOrderData = await createRazorpayOrder(registration);
    } catch (rzpError) {
      console.error('[Razorpay] Retry order creation failed:', rzpError.error?.description || rzpError.message);
      return next(
        new AppError(
          'Unable to create a new Razorpay order right now. Please try again shortly.',
          502,
          'RAZORPAY_ORDER_FAILED'
        )
      );
    }

    const updated = await Registration.findOneAndUpdate(
      { _id: registration._id, paymentStatus: { $ne: 'paid' } },
      {
        $set: {
          razorpayOrderId: razorpayOrderData.order.id,
          receipt: razorpayOrderData.receipt,
          paymentStatus: 'pending',
          amount: env.registrationFeeInr,
          amountInPaise: env.registrationFeePaise,
          currency: env.paymentCurrency,
        },
        $push: {
          paymentHistory: {
            event: 'order_retried',
            orderId: razorpayOrderData.order.id,
            status: 'pending',
            note: 'User initiated payment retry on existing registration',
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      return next(
        new AppError('This registration has already been paid.', 409, 'ALREADY_PAID')
      );
    }

    return res.status(200).json(buildOrderResponse(updated, registrationToken));
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/payment/record-failure
 * Records a checkout failure or user modal cancellation while preserving the registration record.
 */
async function recordPaymentEvent(req, res, next) {
  try {
    const {
      registrationId,
      registrationToken,
      reason,
      razorpayOrderId,
      razorpayPaymentId,
      note,
    } = req.validatedEvent;

    const registration = await Registration.findById(registrationId).select('+accessTokenHash');

    if (!registration) {
      return next(new AppError('Registration record not found.', 404, 'REGISTRATION_NOT_FOUND'));
    }

    if (!verifyAccessToken(registrationToken, registration.accessTokenHash)) {
      return next(new AppError('Unauthorized request.', 403, 'FORBIDDEN'));
    }

    if (registration.paymentStatus === 'paid') {
      return res.status(200).json({
        success: true,
        message: 'Registration is already paid.',
        data: buildPublicRegistrationSummary(registration),
      });
    }

    if (registration.razorpayOrderId && registration.razorpayOrderId !== razorpayOrderId) {
      return next(new AppError('Order ID does not match registration.', 400, 'ORDER_MISMATCH'));
    }

    const nextStatus = reason === 'failed' ? 'failed' : 'pending';
    const historyEvent = reason === 'failed' ? 'payment_failed' : 'payment_cancelled';

    const updated = await Registration.findOneAndUpdate(
      { _id: registration._id, paymentStatus: { $ne: 'paid' } },
      {
        $set: {
          paymentStatus: nextStatus,
        },
        $push: {
          paymentHistory: {
            event: historyEvent,
            orderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
            status: nextStatus,
            note:
              note ||
              (reason === 'failed'
                ? 'Razorpay reported payment failure'
                : 'Customer closed Razorpay Checkout modal'),
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      message:
        reason === 'failed'
          ? 'Payment failure recorded. Registration preserved for retry.'
          : 'Payment cancellation recorded. Registration preserved for retry.',
      data: buildPublicRegistrationSummary(updated || registration),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/payment/registration/:registrationId
 * Retrieves current verified status of a registration for the authenticated token holder.
 */
async function getRegistrationStatus(req, res, next) {
  try {
    const { registrationId } = req.params;
    const registrationToken = req.get('X-Registration-Token');

    if (!registrationId || !mongoose.Types.ObjectId.isValid(registrationId)) {
      return next(new AppError('Valid registration ID is required.', 400, 'VALIDATION_ERROR'));
    }

    const registration = await Registration.findById(registrationId).select('+accessTokenHash');
    if (!registration) {
      return next(new AppError('Registration not found.', 404, 'REGISTRATION_NOT_FOUND'));
    }

    if (!verifyAccessToken(registrationToken, registration.accessTokenHash)) {
      return next(new AppError('Unauthorized request.', 403, 'FORBIDDEN'));
    }

    return res.status(200).json({
      success: true,
      data: buildPublicRegistrationSummary(registration),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/payment/webhook
 * Reconciles asynchronous Razorpay webhook events using the raw request body
 * and the separate RAZORPAY_WEBHOOK_SECRET.
 */
async function handleWebhook(req, res, next) {
  try {
    const signature = req.get('x-razorpay-signature');
    const rawBody = req.body;

    if (!env.razorpayWebhookSecret) {
      return next(
        new AppError('Webhook secret is not configured on the server.', 503, 'WEBHOOK_NOT_CONFIGURED')
      );
    }

    if (!verifyWebhookSignature(rawBody, signature)) {
      return next(new AppError('Invalid webhook signature.', 400, 'INVALID_WEBHOOK_SIGNATURE'));
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return next(new AppError('Malformed webhook JSON payload.', 400, 'INVALID_JSON'));
    }

    const eventType = payload?.event;
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;

    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id || null;

    if (!orderId) {
      return res.status(200).json({ success: true, ignored: true });
    }

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const amountMatches =
        (paymentEntity && paymentEntity.amount === env.registrationFeePaise && paymentEntity.currency === env.paymentCurrency) ||
        (orderEntity && orderEntity.amount === env.registrationFeePaise && orderEntity.currency === env.paymentCurrency);

      if (!amountMatches) {
        console.warn(`[Webhook] Amount/currency mismatch ignored for order ${orderId}`);
        return res.status(200).json({ success: true, ignored: true });
      }

      await Registration.findOneAndUpdate(
        {
          razorpayOrderId: orderId,
          paymentStatus: { $ne: 'paid' },
        },
        {
          $set: {
            paymentStatus: 'paid',
            ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
            paidAt: new Date(),
          },
          $push: {
            paymentHistory: {
              event: 'webhook_captured',
              orderId,
              paymentId,
              status: 'paid',
              note: `Reconciled via Razorpay webhook (${eventType})`,
              timestamp: new Date(),
            },
          },
        }
      );
    } else if (eventType === 'payment.failed') {
      const failureReason =
        paymentEntity?.error_description || paymentEntity?.error_reason || 'Payment failed at gateway';

      await Registration.findOneAndUpdate(
        {
          razorpayOrderId: orderId,
          paymentStatus: { $ne: 'paid' },
        },
        {
          $set: {
            paymentStatus: 'failed',
          },
          $push: {
            paymentHistory: {
              event: 'webhook_failed',
              orderId,
              paymentId,
              status: 'failed',
              note: String(failureReason).slice(0, 250),
              timestamp: new Date(),
            },
          },
        }
      );
    }

    return res.status(200).json({ success: true, received: true });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createOrder,
  verifyPayment,
  retryOrder,
  recordPaymentEvent,
  getRegistrationStatus,
  handleWebhook,
};
