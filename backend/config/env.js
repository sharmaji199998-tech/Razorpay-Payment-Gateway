const dotenv = require('dotenv');

dotenv.config();

const REGISTRATION_FEE_INR = 499;
const REGISTRATION_FEE_PAISE = 49900;
const PAYMENT_CURRENCY = 'INR';

function parseAllowedOrigins(rawValue) {
  const fallback = ['http://localhost:3000', 'http://localhost:5173'];
  if (!rawValue || typeof rawValue !== 'string') {
    return fallback;
  }

  const parsed = rawValue
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return parsed.length > 0 ? parsed : fallback;
}

function validateEnv() {
  const required = [
    'MONGODB_URI',
    'RAZORPAY_KEY_ID',
    'RAZORPAY_KEY_SECRET',
  ];

  const missing = required.filter(
    (key) => !process.env[key] || !String(process.env[key]).trim()
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Copy backend/.env.example to backend/.env and configure valid values.'
    );
  }

  const keyId = String(process.env.RAZORPAY_KEY_ID).trim();
  if (!keyId.startsWith('rzp_test_') && !keyId.startsWith('rzp_live_')) {
    console.warn(
      '[Config Warning] RAZORPAY_KEY_ID does not start with rzp_test_ or rzp_live_. ' +
        'Verify that your Razorpay Key ID and Key Secret belong to the same account.'
    );
  }

  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    console.warn(
      '[Config Warning] RAZORPAY_WEBHOOK_SECRET is not set. ' +
        'Webhook signature verification will reject requests until configured.'
    );
  }
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI ? process.env.MONGODB_URI.trim() : '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ? process.env.RAZORPAY_KEY_ID.trim() : '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_SECRET.trim() : '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET
    ? process.env.RAZORPAY_WEBHOOK_SECRET.trim()
    : '',
  allowedOrigins: parseAllowedOrigins(process.env.FRONTEND_URL),
  registrationFeeInr: REGISTRATION_FEE_INR,
  registrationFeePaise: REGISTRATION_FEE_PAISE,
  paymentCurrency: PAYMENT_CURRENCY,
  validateEnv,
};

module.exports = env;
