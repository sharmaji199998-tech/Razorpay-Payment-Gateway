import type {
  CreateOrderData,
  RegistrationFieldErrors,
  RegistrationFormData,
  VerifiedRegistration,
} from '../types/registration';

const DEFAULT_TIMEOUT_MS = 20000;

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (configured && typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return '/api';
}

export class ApiRequestError extends Error {
  status: number;
  code: string;
  fieldErrors?: RegistrationFieldErrors;
  meta?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = 'REQUEST_FAILED',
    fieldErrors?: RegistrationFieldErrors,
    meta?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.meta = meta;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
      const message =
        payload?.message ||
        (response.status >= 500
          ? 'The payment server is currently unavailable. Please verify the backend service is running and configured.'
          : 'Unable to process your request. Please check your details and try again.');

      const fieldErrors =
        payload?.code === 'VALIDATION_ERROR' && payload?.errors && typeof payload.errors === 'object'
          ? (payload.errors as RegistrationFieldErrors)
          : undefined;

      throw new ApiRequestError(
        message,
        response.status,
        payload?.code || 'API_ERROR',
        fieldErrors,
        payload?.errors && !fieldErrors ? payload.errors : undefined
      );
    }

    if (!payload) {
      throw new ApiRequestError(
        'Received an unexpected response from the server.',
        response.status,
        'INVALID_RESPONSE'
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiRequestError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiRequestError(
        'The request timed out while contacting the server. Please check your connection and try again.',
        408,
        'TIMEOUT'
      );
    }

    throw new ApiRequestError(
      'Unable to reach the registration server. Please confirm the backend API is running and try again.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

interface CreateOrderApiResponse {
  success: boolean;
  data: CreateOrderData;
}

/**
 * Submits validated registration details to the backend, persists the lead in MongoDB,
 * and creates a server-enforced ₹499 INR Razorpay order.
 */
export async function createRegistrationOrder(
  formData: RegistrationFormData,
  idempotencyKey: string
): Promise<CreateOrderData> {
  const response = await apiFetch<CreateOrderApiResponse>('/payment/create-order', {
    method: 'POST',
    headers: {
      'X-Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(formData),
  });

  return response.data;
}

/**
 * Requests a fresh Razorpay order for an existing unpaid/failed registration
 * without creating duplicate database records.
 */
export async function retryRegistrationOrder(
  registrationId: string,
  registrationToken: string
): Promise<CreateOrderData> {
  const response = await apiFetch<CreateOrderApiResponse>('/payment/retry-order', {
    method: 'POST',
    headers: {
      'X-Registration-Token': registrationToken,
    },
    body: JSON.stringify({ registrationId }),
  });

  return response.data;
}

/**
 * Records a payment failure or modal dismissal on the backend while keeping
 * the registration record intact for subsequent retries.
 */
export async function recordPaymentAttemptOutcome(params: {
  registrationId: string;
  registrationToken: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  reason: 'failed' | 'cancelled';
  note?: string;
}): Promise<void> {
  try {
    await apiFetch('/payment/record-failure', {
      method: 'POST',
      headers: {
        'X-Registration-Token': params.registrationToken,
      },
      body: JSON.stringify({
        registrationId: params.registrationId,
        reason: params.reason,
        razorpay_order_id: params.razorpayOrderId,
        razorpay_payment_id: params.razorpayPaymentId,
        note: params.note,
      }),
    });
  } catch {
    // Non-blocking audit call; UI still reflects failure/cancellation accurately.
  }
}

export async function fetchRegistrationStatus(
  registrationId: string,
  registrationToken: string
): Promise<VerifiedRegistration> {
  const response = await apiFetch<{ success: boolean; data: VerifiedRegistration }>(
    `/payment/registration/${encodeURIComponent(registrationId)}`,
    {
      method: 'GET',
      headers: {
        'X-Registration-Token': registrationToken,
      },
    }
  );
  return response.data;
}
