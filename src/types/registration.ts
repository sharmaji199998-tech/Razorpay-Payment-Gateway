export interface RegistrationFormData {
  firstName: string;
  lastName: string;
  email: string;
  mobileNumber: string;
  address: string;
  interestedIn: string;
}

export type RegistrationFieldName = keyof RegistrationFormData;

export type RegistrationFieldErrors = Partial<Record<RegistrationFieldName, string>>;

export type PaymentStatusValue = 'pending' | 'paid' | 'failed';

export type PaymentFlowStage =
  | 'form'
  | 'creating-order'
  | 'checkout-open'
  | 'verifying-payment'
  | 'success'
  | 'cancelled'
  | 'failed';

export interface OrderCustomerDetails {
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  mobileNumber: string;
  interestedIn: string;
}

export interface CreateOrderData {
  registrationId: string;
  orderId: string;
  amount: number; // paise (49900)
  amountInr: number; // INR (499)
  currency: 'INR';
  keyId: string;
  receipt: string | null;
  paymentStatus: PaymentStatusValue;
  registrationToken: string;
  customer: OrderCustomerDetails;
}

export interface VerifiedRegistration {
  registrationId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  address: string;
  interestedIn: string;
  amount: number;
  amountInPaise: number;
  currency: string;
  receipt: string | null;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paymentStatus: PaymentStatusValue;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerifyPaymentPayload {
  registrationId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  registrationToken: string;
}

export interface VerifyPaymentResponse {
  success: boolean;
  alreadyVerified: boolean;
  message: string;
  data: VerifiedRegistration;
}

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailedResponse {
  error: {
    code: string;
    description: string;
    source: string;
    step: string;
    reason: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: {
    name: string;
    email: string;
    contact: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color: string;
  };
  retry?: {
    enabled: boolean;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    confirm_close?: boolean;
  };
  handler: (response: RazorpaySuccessResponse) => void;
}

export interface RazorpayInstance {
  open: () => void;
  close: () => void;
  on: (event: 'payment.failed', handler: (response: RazorpayFailedResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}
