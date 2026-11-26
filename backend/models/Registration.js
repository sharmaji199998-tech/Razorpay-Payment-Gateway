const mongoose = require('mongoose');
const env = require('../config/env');

const paymentHistorySchema = new mongoose.Schema(
  {
    event: {
      type: String,
      required: true,
      enum: [
        'order_created',
        'order_retried',
        'payment_verified',
        'verification_failed',
        'payment_failed',
        'payment_cancelled',
        'webhook_captured',
        'webhook_failed',
      ],
    },
    orderId: {
      type: String,
      trim: true,
      default: null,
    },
    paymentId: {
      type: String,
      trim: true,
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 250,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const registrationSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      minlength: [2, 'First name must be at least 2 characters'],
      maxlength: [50, 'First name cannot exceed 50 characters'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      minlength: [1, 'Last name is required'],
      maxlength: [50, 'Last name cannot exceed 50 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      trim: true,
      lowercase: true,
      maxlength: [120, 'Email address is too long'],
    },
    mobileNumber: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number'],
    },
    address: {
      type: String,
      required: [true, 'Full address is required'],
      trim: true,
      minlength: [10, 'Address must be at least 10 characters'],
      maxlength: [400, 'Address cannot exceed 400 characters'],
    },
    interestedIn: {
      type: String,
      required: [true, 'Area of interest is required'],
      trim: true,
      maxlength: [100, 'Area of interest is too long'],
    },

    // Fixed server-side registration amount (₹499 INR = 49900 paise)
    amount: {
      type: Number,
      required: true,
      default: env.registrationFeeInr,
      min: [env.registrationFeeInr, 'Invalid registration amount'],
      max: [env.registrationFeeInr, 'Invalid registration amount'],
    },
    amountInPaise: {
      type: Number,
      required: true,
      default: env.registrationFeePaise,
      min: [env.registrationFeePaise, 'Invalid registration amount in paise'],
      max: [env.registrationFeePaise, 'Invalid registration amount in paise'],
    },
    currency: {
      type: String,
      required: true,
      default: env.paymentCurrency,
      enum: [env.paymentCurrency],
    },

    receipt: {
      type: String,
      trim: true,
      default: null,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      default: null,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: null,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'pending',
    },
    paidAt: {
      type: Date,
      default: null,
    },

    // Idempotency & resource-ownership security fields
    idempotencyKey: {
      type: String,
      trim: true,
      default: undefined,
    },
    accessTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    paymentHistory: {
      type: [paymentHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Indexes for fast order/payment verification, webhook reconciliation, and retry deduplication
registrationSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
registrationSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
registrationSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
registrationSchema.index({ email: 1, mobileNumber: 1, paymentStatus: 1, createdAt: -1 });
registrationSchema.index({ paymentStatus: 1, createdAt: -1 });

const Registration = mongoose.model('Registration', registrationSchema);

module.exports = Registration;
