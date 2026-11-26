const express = require('express');
const paymentController = require('../controllers/paymentController');
const {
  orderCreationLimiter,
  paymentVerifyLimiter,
  webhookLimiter,
} = require('../middleware/rateLimiter');
const {
  validateCreateOrderInput,
  validateVerifyPaymentInput,
  validateRetryOrderInput,
  validatePaymentEventInput,
} = require('../middleware/validation');

const router = express.Router();

// Razorpay asynchronous webhook endpoint (expects raw Buffer body mounted in server.js)
router.post('/webhook', webhookLimiter, paymentController.handleWebhook);

// Registration + fixed ₹499 Razorpay order creation
router.post(
  '/create-order',
  orderCreationLimiter,
  validateCreateOrderInput,
  paymentController.createOrder
);

// Server-side HMAC-SHA256 payment signature verification
router.post(
  '/verify',
  paymentVerifyLimiter,
  validateVerifyPaymentInput,
  paymentController.verifyPayment
);

// Retry payment on an existing unpaid registration without duplicating records
router.post(
  '/retry-order',
  orderCreationLimiter,
  validateRetryOrderInput,
  paymentController.retryOrder
);

// Record checkout failure or modal cancellation while preserving registration
router.post(
  '/record-failure',
  paymentVerifyLimiter,
  validatePaymentEventInput,
  paymentController.recordPaymentEvent
);

// Fetch verified registration status for the owning token holder
router.get(
  '/registration/:registrationId',
  paymentVerifyLimiter,
  paymentController.getRegistrationStatus
);

module.exports = router;
