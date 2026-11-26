const crypto = require('crypto');
const env = require('../config/env');
const { getRazorpayClient } = require('../config/razorpay');

/**
 * Generates a unique Razorpay receipt string (strictly <= 40 characters per Razorpay API limits).
 */
function generateReceipt(registrationId) {
  const shortId = String(registrationId).slice(-10);
  const timestamp = Date.now().toString(36);
  const entropy = crypto.randomBytes(3).toString('hex');
  return `reg_${shortId}_${timestamp}_${entropy}`.slice(0, 40);
}

/**
 * Generates an opaque per-registration access token and its SHA-256 hash.
 * Only the hash is persisted in MongoDB; the raw token is returned once to the initiating client.
 */
function createAccessTokenPair() {
  const token = crypto.randomBytes(32).toString('hex');
  const hash = hashAccessToken(token);
  return { token, hash };
}

function hashAccessToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function timingSafeHexEqual(hexA, hexB) {
  if (typeof hexA !== 'string' || typeof hexB !== 'string') {
    return false;
  }
  const normalizedA = hexA.trim().toLowerCase();
  const normalizedB = hexB.trim().toLowerCase();

  if (normalizedA.length !== normalizedB.length || normalizedA.length === 0) {
    return false;
  }

  try {
    const bufferA = Buffer.from(normalizedA, 'hex');
    const bufferB = Buffer.from(normalizedB, 'hex');
    if (bufferA.length !== bufferB.length || bufferA.length === 0) {
      return false;
    }
    return crypto.timingSafeEqual(bufferA, bufferB);
  } catch {
    return false;
  }
}

function verifyAccessToken(rawToken, storedHash) {
  if (!rawToken || !storedHash) {
    return false;
  }
  const computedHash = hashAccessToken(rawToken);
  return timingSafeHexEqual(computedHash, storedHash);
}

/**
 * Creates a Razorpay order for the strictly fixed server-side amount (₹499 INR = 49900 paise).
 */
async function createRazorpayOrder(registration) {
  const razorpay = getRazorpayClient();
  const receipt = generateReceipt(registration._id);

  const order = await razorpay.orders.create({
    amount: env.registrationFeePaise,
    currency: env.paymentCurrency,
    receipt,
    notes: {
      registrationId: String(registration._id),
      interestedIn: registration.interestedIn,
    },
  });

  if (!order || !order.id || order.amount !== env.registrationFeePaise || order.currency !== env.paymentCurrency) {
    throw new Error('Razorpay returned an unexpected order payload.');
  }

  return {
    order,
    receipt,
  };
}

/**
 * Verifies Razorpay Checkout payment signature using HMAC-SHA256 and timing-safe comparison.
 * Formula: HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  const payload = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(payload)
    .digest('hex');

  return timingSafeHexEqual(expectedSignature, signature);
}

/**
 * Verifies Razorpay webhook signature using the raw request body buffer and separate webhook secret.
 */
function verifyWebhookSignature(rawBodyBuffer, receivedSignature) {
  if (!env.razorpayWebhookSecret || !Buffer.isBuffer(rawBodyBuffer) || !receivedSignature) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(rawBodyBuffer)
    .digest('hex');

  return timingSafeHexEqual(expectedSignature, receivedSignature);
}

module.exports = {
  generateReceipt,
  createAccessTokenPair,
  verifyAccessToken,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
};
