// src/lib/api/subscriptionService.ts
import { getAuthToken } from "./authService";
import type {
  CreateCheckoutSessionPayload,
  CreateCheckoutSessionResponse,
  PaymentProvider,
  PaymentTransaction,
  SubscriptionDetails,
  VerifyPaymentPayload,
  VerifyPaymentResponse,
} from "./types";

const PENDING_CHECKOUT_STORAGE_KEY = "aega_pending_checkout";

function getApiBaseUrl(): string {
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");
  if (!base) {
    throw new Error("API base URL is not configured in environment variables");
  }
  return base;
}

/**
 * Resolves auth token from standard authService storage ("authToken"),
 * with fallback to legacy "token" keys if present.
 */
export function getSubscriptionAuthToken(): string | null {
  const primary = getAuthToken();
  if (primary) return primary;
  if (typeof window !== "undefined") {
    return localStorage.getItem("token") || sessionStorage.getItem("token");
  }
  return null;
}

export function getActivePaymentProvider(): PaymentProvider {
  const configured = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER?.toLowerCase();
  if (configured === "stripe") return "stripe";
  return "revolut";
}

export interface PendingCheckoutMeta {
  provider: PaymentProvider;
  orderId?: string;
  subscriptionId?: string;
  planName?: string;
  createdAt: number;
}

export function savePendingCheckout(meta: PendingCheckoutMeta): void {
  if (typeof window !== "undefined") {
    sessionStorage.setItem(PENDING_CHECKOUT_STORAGE_KEY, JSON.stringify(meta));
  }
}

export function getPendingCheckout(): PendingCheckoutMeta | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingCheckoutMeta;
  } catch {
    return null;
  }
}

export function clearPendingCheckout(): void {
  if (typeof window !== "undefined") {
    sessionStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
  }
}

async function authorizedFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const token = getSubscriptionAuthToken();
  if (!token) {
    throw new Error("Authentication required. Please sign in to continue.");
  }

  const base = getApiBaseUrl();
  const response = await fetch(`${base}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...((options.headers as Record<string, string>) || {}),
    },
  });

  const data = (await response.json().catch(() => null)) as T | null;
  return { ok: response.ok, status: response.status, data };
}

/**
 * Initiates a hosted checkout session (Revolut by default; Stripe retained as fallback).
 */
export async function createCheckoutSession(
  payload: CreateCheckoutSessionPayload
): Promise<CreateCheckoutSessionResponse> {
  const provider = payload.provider || getActivePaymentProvider();
  const endpoint =
    provider === "stripe"
      ? "/api/subscription/create-checkout-session"
      : "/api/subscription/revolut/create-checkout-session";

  const { ok, status, data } = await authorizedFetch<CreateCheckoutSessionResponse>(endpoint, {
    method: "POST",
    body: JSON.stringify({ ...payload, provider }),
  });

  if (!ok) {
    throw new Error(
      data?.error ||
        data?.message ||
        `Checkout creation failed (status ${status})`
    );
  }

  return data || {};
}

/**
 * Verifies a completed payment/subscription with the backend before UI activation.
 * Falls back to subscription-status check only if the dedicated verify endpoint is unavailable.
 */
export async function verifyCheckoutPayment(
  payload: VerifyPaymentPayload
): Promise<VerifyPaymentResponse> {
  const provider = payload.provider || getActivePaymentProvider();

  if (provider === "revolut") {
    const { ok, status, data } = await authorizedFetch<VerifyPaymentResponse>(
      "/api/subscription/revolut/verify-payment",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );

    if (ok && data) {
      return data;
    }

    if (status !== 404) {
      throw new Error(
        data?.error || data?.message || `Payment verification failed (status ${status})`
      );
    }
  }

  // Fallback verification via subscription-status (for Stripe or pre-migration backend)
  const sub = await fetchSubscriptionStatus();
  const isActive = sub?.status === "active";
  return {
    success: isActive,
    verified: isActive,
    status: sub?.status || "none",
    subscription: sub,
    message: isActive
      ? "Subscription verified as active."
      : "Payment has not been verified by the server yet.",
  };
}

/**
 * Fetches the authenticated account's current subscription status.
 */
export async function fetchSubscriptionStatus(): Promise<SubscriptionDetails | null> {
  const { ok, status, data } = await authorizedFetch<{
    subscription?: SubscriptionDetails | null;
    data?: SubscriptionDetails | null;
  }>("/api/subscription/subscription-status");

  if (!ok) {
    if (status === 404) return null;
    throw new Error(`Failed to fetch subscription status (status ${status})`);
  }

  return data?.subscription ?? data?.data ?? null;
}

/**
 * Fetches full payment/invoice history for the account.
 * Falls back to synthesizing a row from subscription-status if the history endpoint is not yet present.
 */
export async function fetchPaymentHistory(): Promise<{
  subscription: SubscriptionDetails | null;
  transactions: PaymentTransaction[];
}> {
  try {
    const [subRes, histRes] = await Promise.all([
      authorizedFetch<{ subscription?: SubscriptionDetails | null; data?: SubscriptionDetails | null }>(
        "/api/subscription/subscription-status"
      ),
      authorizedFetch<{
        transactions?: PaymentTransaction[];
        payments?: PaymentTransaction[];
        data?: PaymentTransaction[];
      }>("/api/subscription/payment-history").catch(() => ({
        ok: false,
        status: 404,
        data: null,
      })),
    ]);

    const subscription = subRes.ok
      ? subRes.data?.subscription ?? subRes.data?.data ?? null
      : null;

    if (histRes.ok && histRes.data) {
      const list =
        histRes.data.transactions ||
        histRes.data.payments ||
        histRes.data.data ||
        [];
      if (Array.isArray(list) && list.length > 0) {
        return { subscription, transactions: list };
      }
    }

    if (subscription && subscription.status !== "none") {
      return {
        subscription,
        transactions: [
          {
            _id: subscription._id,
            provider:
              subscription.provider ||
              (subscription.revolutSubscriptionId || subscription.revolutOrderId
                ? "revolut"
                : "stripe"),
            orderId: subscription.revolutOrderId || subscription.revolutSetupOrderId,
            revolutOrderId: subscription.revolutOrderId,
            revolutSubscriptionId: subscription.revolutSubscriptionId,
            stripeSubscriptionId: subscription.stripeSubscriptionId,
            planName: subscription.planName,
            category: subscription.category,
            officesCount: subscription.officesCount,
            billingCycle: subscription.billingCycle,
            amountPaidGbp: subscription.amountPaidGbp,
            amountMinor: subscription.amountMinor,
            currency: subscription.currency || "GBP",
            status: subscription.status,
            createdAt: subscription.createdAt,
          },
        ],
      };
    }

    return { subscription, transactions: [] };
  } catch (err) {
    console.error("Failed to fetch payment history:", err);
    return { subscription: null, transactions: [] };
  }
}

/**
 * Cancels an active subscription (supports both Revolut Subscriptions API and legacy Stripe).
 */
export async function cancelSubscription(
  subscription?: SubscriptionDetails | null
): Promise<{ message?: string; subscription?: SubscriptionDetails }> {
  const isRevolut =
    subscription?.provider === "revolut" ||
    Boolean(subscription?.revolutSubscriptionId);

  if (isRevolut) {
    const res = await authorizedFetch<{
      message?: string;
      error?: string;
      subscription?: SubscriptionDetails;
    }>("/api/subscription/revolut/cancel-subscription", {
      method: "POST",
      body: JSON.stringify({
        subscriptionId: subscription?.revolutSubscriptionId || subscription?._id,
      }),
    });

    if (res.ok) {
      return res.data || {};
    }

    if (res.status !== 404) {
      throw new Error(res.data?.error || res.data?.message || "Failed to cancel Revolut subscription.");
    }
  }

  const fallback = await authorizedFetch<{
    message?: string;
    error?: string;
    subscription?: SubscriptionDetails;
  }>("/api/subscription/cancel-subscription", {
    method: "POST",
    body: JSON.stringify({
      subscriptionId:
        subscription?.revolutSubscriptionId ||
        subscription?.stripeSubscriptionId ||
        subscription?._id,
    }),
  });

  if (!fallback.ok) {
    throw new Error(fallback.data?.error || fallback.data?.message || "Failed to cancel subscription.");
  }

  return fallback.data || {};
}

/**
 * Reactivates auto-renewal for legacy Stripe subscriptions that are scheduled to cancel at period end.
 */
export async function reactivateSubscription(): Promise<{
  message?: string;
  subscription?: SubscriptionDetails;
}> {
  const res = await authorizedFetch<{
    message?: string;
    error?: string;
    subscription?: SubscriptionDetails;
  }>("/api/subscription/reactivate-subscription", {
    method: "POST",
  });

  if (!res.ok) {
    throw new Error(res.data?.error || res.data?.message || "Failed to reactivate subscription.");
  }

  return res.data || {};
}
