import type {
  CreateOrderData,
  RazorpayCheckoutOptions,
  RazorpayFailedResponse,
  RazorpaySuccessResponse,
  VerifyPaymentPayload,
  VerifyPaymentResponse,
} from '../types/registration';
import { apiFetch } from './registrationService';

const RAZORPAY_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptLoadPromise: Promise<void> | null = null;

/**
 * Loads the official Razorpay Standard Checkout script if not already available on window.
 */
export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout can only run in a browser environment.'));
  }

  if (window.Razorpay) {
    return Promise.resolve();
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`
    );

    const handleReady = () => {
      if (window.Razorpay) {
        resolve();
      } else {
        scriptLoadPromise = null;
        reject(new Error('Razorpay Checkout SDK did not initialize properly.'));
      }
    };

    const handleError = () => {
      scriptLoadPromise = null;
      reject(
        new Error(
          'Unable to load Razorpay Checkout. Please check your internet connection or disable script blockers.'
        )
      );
    };

    if (existingScript) {
      if (window.Razorpay) {
        resolve();
        return;
      }
      existingScript.addEventListener('load', handleReady, { once: true });
      existingScript.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = handleReady;
    script.onerror = handleError;
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}

export interface OpenCheckoutCallbacks {
  onSuccess: (response: RazorpaySuccessResponse) => void;
  onDismiss: () => void;
  onFailure: (response: RazorpayFailedResponse) => void;
}

/**
 * Opens the official Razorpay Standard Checkout modal using server-created order data.
 * Prefills customer name, email, and mobile number from the submitted registration form.
 */
export async function openRazorpayCheckout(
  orderData: CreateOrderData,
  callbacks: OpenCheckoutCallbacks
): Promise<void> {
  await loadRazorpayCheckoutScript();

  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout is unavailable in this browser.');
  }

  const keyId = orderData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '';
  if (!keyId) {
    throw new Error(
      'Razorpay Key ID is not configured. Please check backend RAZORPAY_KEY_ID configuration.'
    );
  }

  let handledOutcome = false;

  const options: RazorpayCheckoutOptions = {
    key: keyId,
    amount: orderData.amount,
    currency: orderData.currency,
    name: 'Meridian Advisory',
    description: `Lead Registration — ${orderData.customer.interestedIn}`,
    order_id: orderData.orderId,
    prefill: {
      name: orderData.customer.name,
      email: orderData.customer.email,
      contact: `+91${orderData.customer.mobileNumber}`,
    },
    notes: {
      registration_id: orderData.registrationId,
      interested_in: orderData.customer.interestedIn,
    },
    theme: {
      color: '#1E40AF',
    },
    retry: {
      enabled: false,
    },
    modal: {
      escape: true,
      confirm_close: true,
      ondismiss: () => {
        if (!handledOutcome) {
          handledOutcome = true;
          callbacks.onDismiss();
        }
      },
    },
    handler: (response: RazorpaySuccessResponse) => {
      if (!handledOutcome) {
        handledOutcome = true;
        callbacks.onSuccess(response);
      }
    },
  };

  const razorpayInstance = new window.Razorpay(options);

  razorpayInstance.on('payment.failed', (failureResponse: RazorpayFailedResponse) => {
    if (!handledOutcome) {
      handledOutcome = true;
      callbacks.onFailure(failureResponse);
    }
  });

  razorpayInstance.open();
}

/**
 * Sends Razorpay Checkout payment credentials to the backend for server-side
 * HMAC-SHA256 signature verification and atomic MongoDB confirmation.
 */
export async function verifyRazorpayPayment(
  payload: VerifyPaymentPayload
): Promise<VerifyPaymentResponse> {
  return apiFetch<VerifyPaymentResponse>('/payment/verify', {
    method: 'POST',
    headers: {
      'X-Registration-Token': payload.registrationToken,
    },
    body: JSON.stringify({
      registrationId: payload.registrationId,
      razorpay_order_id: payload.razorpay_order_id,
      razorpay_payment_id: payload.razorpay_payment_id,
      razorpay_signature: payload.razorpay_signature,
    }),
  });
}
