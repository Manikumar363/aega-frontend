"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  CreditCard,
  Calendar,
  ArrowUpRight,
  RefreshCw,
  Layers,
  AlertTriangle,
  History,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  cancelSubscription,
  fetchPaymentHistory,
  reactivateSubscription,
  verifyCheckoutPayment,
  type PaymentTransaction,
  type SubscriptionDetails,
} from "@/lib/api";

const getStatusBadgeClasses = (status: string) => {
  const s = status.toLowerCase();
  if (s === "active" || s === "completed" || s === "paid" || s === "authorised") {
    return "bg-emerald-500/20 text-emerald-400 border-emerald-500/40";
  }
  if (s === "overdue" || s === "failed" || s === "declined" || s === "past_due" || s === "unpaid") {
    return "bg-red-500/20 text-red-400 border-red-500/40";
  }
  if (s === "cancelled" || s === "canceled" || s === "finished") {
    return "bg-white/10 text-white/70 border-white/25";
  }
  return "bg-amber-500/20 text-amber-400 border-amber-500/40";
};

const RevenueManagementHome: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [subscription, setSubscription] = useState<SubscriptionDetails | null>(null);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState<boolean>(false);
  const [selectedTx, setSelectedTx] = useState<PaymentTransaction | null>(null);

  const loadBillingData = useCallback(async () => {
    setLoading(true);
    try {
      const { subscription: sub, transactions: txList } = await fetchPaymentHistory();
      setSubscription(sub);
      setTransactions(txList);
    } catch (err) {
      console.error("Failed to fetch subscription:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  const isRevolutSubscription = Boolean(
    subscription &&
      (subscription.provider === "revolut" ||
        subscription.revolutSubscriptionId ||
        subscription.revolutOrderId)
  );

  const isCancelledStatus = Boolean(
    subscription &&
      ["canceled", "cancelled", "finished"].includes(subscription.status.toLowerCase())
  );

  const handleCancelSubscription = async () => {
    if (!subscription) return;
    setActionLoading(true);
    try {
      const data = await cancelSubscription(subscription);
      toast.success(data.message || "Subscription cancelled successfully.");
      setShowCancelConfirm(false);
      await loadBillingData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to cancel subscription.";
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStripeAutoRenew = async () => {
    if (!subscription) return;
    setActionLoading(true);
    try {
      const data = subscription.cancelAtPeriodEnd
        ? await reactivateSubscription()
        : await cancelSubscription(subscription);
      toast.success(data.message || "Subscription updated successfully.");
      await loadBillingData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error updating subscription.";
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyPending = async () => {
    if (!subscription) return;
    setActionLoading(true);
    try {
      const res = await verifyCheckoutPayment({
        provider: isRevolutSubscription ? "revolut" : "stripe",
        orderId: subscription.revolutOrderId || subscription.revolutSetupOrderId,
        subscriptionId: subscription.revolutSubscriptionId || subscription._id,
      });
      if (res.verified || res.subscription?.status === "active") {
        toast.success("Payment verified and membership activated!");
      } else {
        toast(res.message || "Payment is still awaiting confirmation.");
      }
      await loadBillingData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to verify payment.";
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 bg-[#14113A] rounded w-1/3"></div>
        <div className="h-64 bg-[#14113A] rounded-lg"></div>
        <div className="h-48 bg-[#14113A] rounded-lg"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10 w-full max-w-full overflow-x-hidden text-white">
      {/* HEADER SECTION */}
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-white/10 pb-5">
        <div>
          <h1 className="text-white text-3xl font-bold tracking-tight">Subscription & Billing Revenue</h1>
          <p className="mt-1 text-white/70 text-sm">
            View complete transaction details, membership tier status, and Revolut billing schedule for this account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => void loadBillingData()}
            className="bg-[#1A163E] hover:bg-[#252055] text-white text-xs font-semibold px-4 py-2.5 rounded border border-white/20 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
          </button>
          <Link
            href="/agent/revenue/recent-transactions"
            className="bg-[#1A163E] hover:bg-[#252055] text-white text-xs font-semibold px-4 py-2.5 rounded border border-white/20 inline-flex items-center gap-2 transition-colors"
          >
            <History className="w-3.5 h-3.5" /> Full Payment History
          </Link>
          <Link
            href="/pricing"
            className="bg-[#F7941D] hover:bg-[#E38416] text-white text-xs font-bold uppercase px-5 py-2.5 rounded inline-flex items-center gap-2 border border-[#E28C28] transition-colors"
          >
            Manage / Change Plan <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ACTIVE SUBSCRIPTION OVERVIEW OR EMPTY STATE */}
      {!subscription || subscription.status === "none" ? (
        <section className="bg-[#14113A] border-2 border-dashed border-[#F7941D]/40 p-10 rounded-xl text-center space-y-6 shadow-xl">
          <div className="w-16 h-16 bg-[#F7941D]/10 text-[#F7941D] rounded-full flex items-center justify-center mx-auto text-3xl font-bold">
            <CreditCard className="w-8 h-8 text-[#F7941D]" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="text-2xl font-bold text-white">No Active Membership Subscription</h2>
            <p className="text-sm text-white/70">
              This account does not have an active AEGA membership plan yet. Subscribe via Revolut Checkout to unlock core recognition, compliance health checks, and CDP training.
            </p>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 bg-[#F7941D] hover:bg-[#e28518] text-white font-bold text-xs uppercase px-8 py-3.5 rounded shadow-lg transition-colors"
          >
            Explore Plans & Subscribe Now <ArrowUpRight className="w-4 h-4" />
          </Link>
        </section>
      ) : (
        <>
          {/* SUBSCRIPTION METRICS & STATUS BANNER */}
          <section className="bg-gradient-to-br from-[#0F0B2E] via-[#14113A] to-[#1A163E] border border-[#F7941D]/40 p-8 rounded-xl space-y-6 shadow-2xl relative">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/10">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="bg-[#F7941D] text-white font-black text-xs uppercase tracking-widest px-3 py-1 rounded">
                    {subscription.planName} TIER
                  </span>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded border uppercase tracking-wider ${getStatusBadgeClasses(
                      subscription.status
                    )}`}
                  >
                    ● {subscription.status.toUpperCase()}
                  </span>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-white/10 text-white/80 border border-white/15 uppercase tracking-wider">
                    {isRevolutSubscription ? "REVOLUT" : "STRIPE (LEGACY)"}
                  </span>
                </div>
                <h2 className="text-3xl font-extrabold text-white pt-2">
                  AEGA {subscription.planName} Membership ({subscription.category === "agent" ? "Agent" : "Educator"})
                </h2>
              </div>

              <div className="text-left lg:text-right">
                <span className="text-xs text-white/60 uppercase tracking-widest block font-semibold">Total Yearly Amount</span>
                <span className="text-4xl font-black text-[#F7941D]">
                  £{(subscription.amountPaidGbp || 0).toLocaleString()} <span className="text-xs text-white/60 font-normal">/ YEAR</span>
                </span>
              </div>
            </div>

            {/* DETAILS GRID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
              <div className="bg-[#0A0724] border border-white/10 p-4 rounded-lg space-y-1">
                <span className="text-xs text-white/60 block font-medium">Offices Covered</span>
                <span className="text-base font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#F7941D]" /> {subscription.officesCount} Registered {subscription.officesCount === 1 ? "Office" : "Offices"}
                </span>
              </div>

              <div className="bg-[#0A0724] border border-white/10 p-4 rounded-lg space-y-1">
                <span className="text-xs text-white/60 block font-medium">Special Modifiers</span>
                <span className="text-sm font-bold text-emerald-400 block">
                  {subscription.hasIcefDiscount ? "✓ 10% ICEF Discount Applied" : subscription.isStartup ? "✓ Start-Up First Year Rate" : "Standard Rate"}
                </span>
              </div>

              <div className="bg-[#0A0724] border border-white/10 p-4 rounded-lg space-y-1">
                <span className="text-xs text-white/60 block font-medium">
                  {subscription.nextBillingDate ? "Next Billing Date" : "Billing Period End"}
                </span>
                <span className="text-sm font-bold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#F7941D]" />
                  {subscription.nextBillingDate || subscription.currentPeriodEnd
                    ? new Date(subscription.nextBillingDate || subscription.currentPeriodEnd!).toLocaleDateString()
                    : "N/A"}
                </span>
              </div>

              <div className="bg-[#0A0724] border border-white/10 p-4 rounded-lg space-y-1">
                <span className="text-xs text-white/60 block font-medium">Renewal Status</span>
                <span
                  className={`text-sm font-bold block ${
                    isCancelledStatus || subscription.cancelAtPeriodEnd
                      ? "text-amber-400"
                      : subscription.status === "overdue"
                      ? "text-red-400"
                      : "text-emerald-400"
                  }`}
                >
                  {isCancelledStatus
                    ? "Cancelled (No future charges)"
                    : subscription.cancelAtPeriodEnd
                    ? "Cancels at period end"
                    : subscription.status === "pending"
                    ? "Awaiting initial verification"
                    : subscription.status === "overdue"
                    ? "Payment overdue — retry in progress"
                    : "Auto-renews yearly"}
                </span>
              </div>
            </div>

            {/* MANAGEMENT CONTROLS */}
            <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-xs text-white/70">
                {isCancelledStatus
                  ? "This subscription is cancelled and no further recurring billing cycles will be charged."
                  : subscription.status === "pending"
                  ? "If you completed payment on Revolut Hosted Checkout, click Verify Payment Status to sync with the server."
                  : isRevolutSubscription
                  ? "Your Revolut subscription renews automatically each year. Cancelling stops all future recurring billing cycles."
                  : subscription.cancelAtPeriodEnd
                  ? "Your membership will remain active until the period end date, after which it will not auto-renew."
                  : "Your membership will automatically renew each year. You can toggle auto-renewal at any time."}
              </p>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
                {subscription.status === "pending" && (
                  <button
                    onClick={() => void handleVerifyPending()}
                    disabled={actionLoading}
                    className="w-full sm:w-auto px-5 py-2.5 rounded font-bold text-xs uppercase bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading ? "Checking..." : "Verify Payment Status"}
                  </button>
                )}

                {isCancelledStatus ? (
                  <Link
                    href="/pricing"
                    className="w-full sm:w-auto px-6 py-2.5 rounded font-bold text-xs uppercase bg-[#F7941D] hover:bg-[#e28518] text-white text-center transition-colors"
                  >
                    Resubscribe / Change Plan
                  </Link>
                ) : isRevolutSubscription ? (
                  <button
                    onClick={() => setShowCancelConfirm(true)}
                    disabled={actionLoading}
                    className="w-full sm:w-auto px-6 py-2.5 rounded font-bold text-xs uppercase bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel Subscription
                  </button>
                ) : (
                  <button
                    onClick={() => void handleToggleStripeAutoRenew()}
                    disabled={actionLoading}
                    className={`w-full sm:w-auto px-6 py-2.5 rounded font-bold text-xs uppercase transition-colors cursor-pointer disabled:opacity-50 ${
                      subscription.cancelAtPeriodEnd
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-amber-600 hover:bg-amber-700 text-white"
                    }`}
                  >
                    {actionLoading
                      ? "Updating..."
                      : subscription.cancelAtPeriodEnd
                      ? "Reactivate Auto-Renewal"
                      : "Cancel Auto-Renewal"}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* SUBSCRIPTION TRANSACTION LOG TABLE */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-white text-xl font-bold uppercase tracking-wider">
                Subscription Payment History
              </h2>
              <span className="text-xs text-white/60">
                Showing {transactions.length} {transactions.length === 1 ? "transaction" : "transactions"}
              </span>
            </div>

            <div className="bg-[#14113A] border border-[#343868] rounded-xl overflow-x-auto shadow-xl">
              <table className="w-full text-left text-sm text-white min-w-[760px]">
                <thead>
                  <tr className="bg-[#0A0724] border-b border-[#343868] text-xs uppercase tracking-wider text-white/70">
                    <th className="px-6 py-4">Transaction Date</th>
                    <th className="px-6 py-4">Order / Subscription ID</th>
                    <th className="px-6 py-4">Membership Plan</th>
                    <th className="px-6 py-4">Provider</th>
                    <th className="px-6 py-4">Billing Cycle</th>
                    <th className="px-6 py-4">Amount</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {transactions.map((tx, idx) => {
                    const txProvider =
                      tx.provider ||
                      (tx.revolutOrderId || tx.revolutSubscriptionId ? "revolut" : "stripe");
                    const txRef =
                      tx.revolutOrderId ||
                      tx.orderId ||
                      tx.revolutSubscriptionId ||
                      tx.stripeSubscriptionId ||
                      tx._id ||
                      `SUB-AEGA-${idx + 1}`;
                    const txDate = tx.paidAt || tx.createdAt;
                    return (
                      <tr key={tx._id || tx.id || idx} className="hover:bg-white/5 transition-colors">
                        <td className="px-6 py-4 font-semibold text-white">
                          {txDate ? new Date(txDate).toLocaleDateString() : "N/A"}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-white/80 max-w-[200px] truncate" title={txRef}>
                          {txRef}
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-bold text-[#F7941D]">
                            AEGA {tx.planName || subscription.planName}
                          </span>
                        </td>
                        <td className="px-6 py-4 uppercase text-xs font-bold text-white/80">
                          {txProvider}
                        </td>
                        <td className="px-6 py-4 uppercase text-xs font-semibold text-white/70">
                          {tx.billingCycle || subscription.billingCycle || "yearly"}
                        </td>
                        <td className="px-6 py-4 font-bold text-white">
                          £{(tx.amountPaidGbp ?? subscription.amountPaidGbp ?? 0).toLocaleString()} {tx.currency || "GBP"}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span
                            className={`border text-[10px] font-bold uppercase px-3 py-1 rounded-full ${getStatusBadgeClasses(
                              tx.status || subscription.status
                            )}`}
                          >
                            {tx.status || subscription.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => setSelectedTx(tx)}
                            className="bg-[#1F1A4D] hover:bg-[#2A2367] text-white text-xs px-3.5 py-1.5 rounded border border-white/20 transition-colors cursor-pointer"
                          >
                            View Breakdown
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* CANCEL CONFIRMATION MODAL (REVOLUT) */}
          {showCancelConfirm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-md bg-[#14113A] border border-amber-500/60 rounded-xl p-6 text-white shadow-2xl space-y-5">
                <div className="flex items-center gap-3 text-amber-400">
                  <AlertTriangle className="w-6 h-6 shrink-0" />
                  <h3 className="text-lg font-bold text-white">Cancel Revolut Subscription?</h3>
                </div>
                <p className="text-sm text-white/80 leading-relaxed">
                  Cancelling your <strong>AEGA {subscription.planName}</strong> subscription will immediately stop future billing cycles and cancel any pending renewal orders in Revolut.
                </p>
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(false)}
                    disabled={actionLoading}
                    className="px-4 py-2 rounded border border-white/20 text-xs font-bold uppercase text-white/80 hover:text-white cursor-pointer"
                  >
                    Keep Subscription
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCancelSubscription()}
                    disabled={actionLoading}
                    className="px-5 py-2 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading ? "Cancelling..." : "Confirm Cancellation"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TRANSACTION BREAKDOWN MODAL */}
          {selectedTx && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-lg bg-[#14113A] border border-[#F7941D] rounded-xl p-6 text-white shadow-2xl space-y-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#F7941D]" /> Membership Transaction Breakdown
                  </h3>
                  <button
                    onClick={() => setSelectedTx(null)}
                    className="text-white/60 hover:text-white font-bold text-xl cursor-pointer"
                  >
                    ×
                  </button>
                </div>

                <div className="space-y-4 text-sm bg-[#0A0724] border border-white/10 p-5 rounded-lg">
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <span className="text-white/70">Payment Provider:</span>
                    <span className="font-bold text-white uppercase">
                      {selectedTx.provider || (isRevolutSubscription ? "Revolut" : "Stripe")}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <span className="text-white/70">Membership Plan:</span>
                    <span className="font-bold text-white">AEGA {selectedTx.planName || subscription.planName} Tier</span>
                  </div>
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <span className="text-white/70">Category:</span>
                    <span className="font-semibold text-white uppercase">
                      {selectedTx.category || subscription.category}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <span className="text-white/70">Covered Offices:</span>
                    <span className="font-semibold text-white">
                      {selectedTx.officesCount ?? subscription.officesCount}
                    </span>
                  </div>
                  {(selectedTx.revolutOrderId || selectedTx.orderId) && (
                    <div className="flex justify-between border-b border-white/10 pb-2 gap-4">
                      <span className="text-white/70 shrink-0">Revolut Order ID:</span>
                      <span className="font-mono text-xs text-white/90 truncate">
                        {selectedTx.revolutOrderId || selectedTx.orderId}
                      </span>
                    </div>
                  )}
                  {selectedTx.revolutSubscriptionId && (
                    <div className="flex justify-between border-b border-white/10 pb-2 gap-4">
                      <span className="text-white/70 shrink-0">Revolut Subscription ID:</span>
                      <span className="font-mono text-xs text-white/90 truncate">
                        {selectedTx.revolutSubscriptionId}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <span className="text-white/70">ICEF 10% Discount:</span>
                    <span className="font-semibold text-emerald-400">
                      {subscription.hasIcefDiscount ? "Applied (10% Off)" : "Not Applied"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/10 pb-2">
                    <span className="text-white/70">Billing Frequency:</span>
                    <span className="font-semibold text-white uppercase">
                      {selectedTx.billingCycle || subscription.billingCycle}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 text-base font-bold text-[#F7941D]">
                    <span>Total Amount Paid:</span>
                    <span>
                      £{(selectedTx.amountPaidGbp ?? subscription.amountPaidGbp).toLocaleString()}{" "}
                      {selectedTx.currency || "GBP"}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedTx(null)}
                  className="w-full bg-[#F7941D] hover:bg-[#e28518] text-white py-3 rounded font-bold uppercase text-xs tracking-wider transition-colors cursor-pointer"
                >
                  Close Breakdown
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default RevenueManagementHome;
