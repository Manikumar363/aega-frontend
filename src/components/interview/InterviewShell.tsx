"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Clock, HelpCircle, X } from "lucide-react";

interface InterviewShellProps {
  children: React.ReactNode;
  timerSeconds?: number | null;
}

const FAQS = [
  {
    q: "What devices and browser permissions are needed?",
    a: "You need a working webcam, microphone, and a modern browser (Chrome, Edge, or Safari) with camera and microphone access granted.",
  },
  {
    q: "What happens if my internet disconnects during the interview?",
    a: "Your transcript turns are saved incrementally to our servers. You can click Reconnect or reopen your invitation link before it expires to resume.",
  },
  {
    q: "How is my interview recording and transcript used?",
    a: "With your explicit consent, your audio/transcript is evaluated by AEGA's AI assessment system solely for admissions and Pre-CAS readiness review by your counsellor.",
  },
  {
    q: "Can I reschedule my interview?",
    a: "Yes. Choose Reschedule on the welcome screen to pick a new date and time slot, and a confirmation email will be sent automatically.",
  },
];

function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function InterviewShell({ children, timerSeconds = null }: InterviewShellProps) {
  const [showFaqs, setShowFaqs] = useState(false);

  return (
    <div className="min-h-screen bg-[#03081D] text-white flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full h-[76px] bg-[#070C24] border-b border-white/5 px-6 md:px-10 flex items-center justify-between">
        <div className="flex items-center">
          <img
            src="/logo.png"
            alt="Agents & Educators Global Alliance"
            className="h-10 md:h-11 w-auto"
          />
        </div>

        <div className="flex items-center gap-3">
          {typeof timerSeconds === "number" && (
            <div className="border border-[#F7941D] bg-[#0A102A] text-white rounded-full px-4 py-1.5 text-sm font-semibold inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#F7941D]" />
              <span className="tabular-nums">{formatTimer(timerSeconds)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowFaqs(true)}
            className="bg-[#F7941D] hover:bg-[#e58515] text-white rounded-full px-4 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
            <span>FAQs</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-10">
        {children}
      </main>

      {/* Bottom Footer */}
      <footer className="w-full px-6 md:px-10 py-4 flex items-center gap-6 text-[11px] text-white/60">
        <Link href="/privacy-policy" target="_blank" className="hover:text-white transition-colors">
          Privacy Policy
        </Link>
        <Link href="/terms-of-use" target="_blank" className="hover:text-white transition-colors">
          Terms of Use
        </Link>
      </footer>

      {/* FAQs Modal */}
      {showFaqs && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowFaqs(false)}
        >
          <div
            className="w-full max-w-lg bg-[#0F142E] border border-white/15 rounded-xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-bold text-white">Interview FAQs</h3>
              <button
                type="button"
                onClick={() => setShowFaqs(false)}
                className="text-white/60 hover:text-white cursor-pointer"
                aria-label="Close FAQs"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
              {FAQS.map((item, idx) => (
                <div key={idx} className="bg-[#070B1E] border border-white/10 rounded-lg p-4 space-y-1.5">
                  <h4 className="text-sm font-semibold text-[#F7941D]">{item.q}</h4>
                  <p className="text-xs text-white/75 leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
