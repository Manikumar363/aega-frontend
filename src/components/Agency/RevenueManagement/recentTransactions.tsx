"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CreditCard, ShieldCheck, ArrowUpRight, RefreshCw } from "lucide-react";
import {
  fetchPaymentHistory,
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

const RecentTransactions: React.FC = () => {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(true);
  const [subscription, setSubscription] = useState<SubscriptionDetails | null>(null);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const { subscription: sub, transactions: list } = await fetchPaymentHistory();
      setSubscription(sub);
      setTransactions(list);
    } catch (err) {
      console.error("Error fetching transactions:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-6 pb-10 w-full max-w-full overflow-x-hidden text-white">
      {/* HEADER & BACK BUTTON */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <button
            onClick={() => router.push("/agent/revenue")}
            className="text-xs text-white/70 hover:text-white inline-flex items-center gap-1.5 mb-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Revenue Overview
          </button>
          <h1 className="text-2xl font-bold text-white">Complete Subscription Transactions</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void loadHistory()}
            className="bg-[#1A163E] hover:bg-[#252055] text-white text-xs font-semibold px-4 py-2.5 rounded border border-white/20 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <Link
            href="/pricing"
            className="bg-[#F7941D] hover:bg-[#e28518] text-white text-xs font-bold uppercase px-5 py-2.5 rounded inline-flex items-center gap-2 transition-colors"
          >
            Manage Membership <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="h-48 bg-[#14113A] rounded-xl animate-pulse"></div>
      ) : transactions.length === 0 && (!subscription || subscription.status === "none") ? (
        <div className="bg-[#14113A] border border-white/10 p-8 rounded-xl text-center space-y-4">
          <CreditCard className="w-10 h-10 text-[#F7941D] mx-auto" />
          <h3 className="text-lg font-bold text-white">No Subscription Transactions Logged</h3>
          <p className="text-xs text-white/70 max-w-md mx-auto">
            You do not have any paid membership subscription transactions for this account yet.
          </p>
          <Link
            href="/pricing"
            className="inline-block bg-[#F7941D] text-white text-xs font-bold uppercase px-6 py-3 rounded hover:bg-[#e28518] transition-colors"
          >
            View Membership Pricing
          </Link>
        </div>
      ) : (
        <div className="bg-[#14113A] border border-[#343868] rounded-xl overflow-x-auto shadow-xl">
          <div className="p-6 border-b border-white/10 flex items-center justify-between">
            <h2 className="text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#F7941D]" /> Paid Subscription Invoice Log
            </h2>
            <span className="text-xs text-[#F7941D] font-bold">
              {transactions.length} {transactions.length === 1 ? "Account Record" : "Account Records"}
            </span>
          </div>

          <table className="w-full text-left text-sm text-white min-w-[760px]">
            <thead>
              <tr className="bg-[#0A0724] border-b border-[#343868] text-xs uppercase tracking-wider text-white/70">
                <th className="px-6 py-4">Invoice Date</th>
                <th className="px-6 py-4">Transaction / Sub ID</th>
                <th className="px-6 py-4">Plan Name</th>
                <th className="px-6 py-4">Provider</th>
                <th className="px-6 py-4">Offices</th>
                <th className="px-6 py-4">Frequency</th>
                <th className="px-6 py-4">Amount Paid</th>
                <th className="px-6 py-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {transactions.map((tx, idx) => {
                const txDate = tx.paidAt || tx.createdAt;
                const txRef =
                  tx.revolutOrderId ||
                  tx.orderId ||
                  tx.revolutSubscriptionId ||
                  tx.stripeSubscriptionId ||
                  tx._id ||
                  `SUB-AEGA-${idx + 1}`;
                const txProvider =
                  tx.provider ||
                  (tx.revolutOrderId || tx.revolutSubscriptionId ? "revolut" : "stripe");
                const offices = tx.officesCount ?? subscription?.officesCount ?? 1;

                return (
                  <tr key={tx._id || tx.id || idx} className="hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 font-semibold text-white">
                      {txDate ? new Date(txDate).toLocaleDateString() : "N/A"}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-white/80 max-w-[200px] truncate" title={txRef}>
                      {txRef}
                    </td>
                    <td className="px-6 py-4 font-bold text-[#F7941D]">
                      AEGA {tx.planName} Tier
                    </td>
                    <td className="px-6 py-4 text-xs uppercase font-bold text-white/80">
                      {txProvider}
                    </td>
                    <td className="px-6 py-4 font-medium">
                      {offices} {offices === 1 ? "Office" : "Offices"}
                    </td>
                    <td className="px-6 py-4 text-xs uppercase font-semibold text-white/70">
                      {tx.billingCycle || subscription?.billingCycle || "yearly"}
                    </td>
                    <td className="px-6 py-4 font-bold text-white">
                      £{(tx.amountPaidGbp || 0).toLocaleString()} {tx.currency || "GBP"}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`border text-[10px] font-bold uppercase px-3 py-1 rounded-full ${getStatusBadgeClasses(
                          tx.status
                        )}`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default RecentTransactions;
