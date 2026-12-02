"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  User,
  Video,
  Wrench,
} from "lucide-react";
import type { PortalInterviewView } from "@/lib/api";

interface ReschedulePanelProps {
  interview: PortalInterviewView;
  onConfirmReschedule: (scheduledAtIso: string, timezone: string) => Promise<void>;
  onCancel: () => void;
  onProceedToSetup: () => void;
  isSubmitting: boolean;
}

const TIMEZONES = [
  "Europe/London",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Yerevan",
  "America/New_York",
  "Australia/Sydney",
  "UTC",
];

const TIME_SLOTS = [
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "12:00",
  "12:30",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
];

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export default function ReschedulePanel({
  interview,
  onConfirmReschedule,
  onCancel,
  onProceedToSetup,
  isSubmitting,
}: ReschedulePanelProps) {
  const initialDate = useMemo(() => {
    const d = interview.scheduledAt ? new Date(interview.scheduledAt) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [interview.scheduledAt]);

  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const today = new Date();
    return initialDate > today ? initialDate : today;
  });
  const [selectedTime, setSelectedTime] = useState<string>("12:00");
  const [timezone, setTimezone] = useState<string>(
    interview.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/London"
  );
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);
  const [confirmedSlot, setConfirmedSlot] = useState<{
    iso: string;
    timezone: string;
  } | null>(null);

  const monthTitle = viewMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const jsDay = firstDayOfMonth.getDay(); // 0 Sun..6 Sat
    const leadingEmpty = (jsDay + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<Date | null> = [];
    for (let i = 0; i < leadingEmpty; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(year, month, day));
    }
    return cells;
  }, [viewMonth]);

  const todayMidnight = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const handleConfirm = async () => {
    const [hoursStr, minsStr] = selectedTime.split(":");
    const combined = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      Number(hoursStr),
      Number(minsStr),
      0,
      0
    );
    const iso = combined.toISOString();
    await onConfirmReschedule(iso, timezone);
    setConfirmedSlot({ iso, timezone });
  };

  if (confirmedSlot) {
    const formatted = new Date(confirmedSlot.iso).toLocaleString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    return (
      <div className="w-full max-w-2xl mx-auto text-center space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl md:text-4xl font-bold tracking-wide text-white uppercase">
            WELCOME 👋
          </h1>
          <p className="text-sm text-white/80">
            Thank You For Joining Our Interview Invitation.
          </p>
        </div>

        <div className="bg-[#0F142E] border border-white/10 rounded-xl p-8 max-w-[500px] mx-auto space-y-6 shadow-2xl">
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 text-white font-bold text-lg">
              <CheckCircle2 className="w-5 h-5 text-[#3B82F6]" />
              <span>You are scheduled</span>
            </div>
            <p className="text-xs text-white/55">
              A calendar invitation has been sent to your email address.
            </p>
          </div>

          <div className="bg-[#0B1028] border border-white/10 rounded-lg p-5 text-left space-y-3">
            <h3 className="text-sm font-bold text-white">{interview.invitationTitle}</h3>
            <div className="space-y-2 text-xs text-white/75">
              <div className="flex items-center gap-2.5">
                <User className="w-4 h-4 text-white/50 shrink-0" />
                <span>{interview.agentName}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-white/50 shrink-0" />
                <span>{formatted}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-white/50 shrink-0" />
                <span>{confirmedSlot.timezone}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Video className="w-4 h-4 text-white/50 shrink-0" />
                <span>Web conferencing details to follow.</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 bg-white/10 hover:bg-white/15 text-white py-2.5 px-4 rounded text-xs font-semibold transition-colors cursor-pointer"
            >
              Back to Welcome
            </button>
            <button
              type="button"
              onClick={onProceedToSetup}
              className="flex-1 bg-[#F7941D] hover:bg-[#e58515] text-white py-2.5 px-4 rounded text-xs font-semibold transition-colors cursor-pointer"
            >
              Start Interview Now
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto text-center space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl md:text-4xl font-bold tracking-wide text-white uppercase">
          WELCOME 👋
        </h1>
        <p className="text-sm text-white/80">
          Thank You For Joining Our Interview Invitation.
        </p>
      </div>

      <div className="bg-[#0F142E] border border-white/10 rounded-xl p-6 md:p-8 text-left shadow-2xl grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Event Details */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-6 border-b lg:border-b-0 lg:border-r border-white/10 pb-6 lg:pb-0 lg:pr-6">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-white">{interview.invitationTitle}</h2>
            <div className="space-y-3 text-xs text-white/75">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-white/50 shrink-0" />
                <span>{interview.durationMinutes || 30} min</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Video className="w-4 h-4 text-white/50 shrink-0 mt-0.5" />
                <span>Web conferencing details provided upon confirmation.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-white/50 shrink-0" />
                <span>
                  {selectedDate.toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}{" "}
                  • {selectedTime}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-white/50 shrink-0" />
                <span>{timezone}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 text-[11px]">
            <button
              type="button"
              onClick={onCancel}
              className="text-[#F7941D] hover:underline cursor-pointer"
            >
              &larr; Cancel Reschedule
            </button>
          </div>
        </div>

        {/* Middle Calendar */}
        <div className="lg:col-span-5 space-y-5">
          <h3 className="text-sm font-bold text-white">Select a Date &amp; Time</h3>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() =>
                setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
              }
              className="p-1.5 rounded-full hover:bg-white/10 text-white/70 hover:text-white cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-white min-w-[120px] text-center">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={() =>
                setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
              }
              className="p-1.5 rounded-full hover:bg-white/10 text-white/70 hover:text-white cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((day) => (
              <div key={day} className="text-[10px] font-bold text-white/50 py-1">
                {day}
              </div>
            ))}
            {calendarDays.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const isPast = cell < todayMidnight;
              const isSelected = isSameDay(cell, selectedDate);
              return (
                <button
                  key={cell.toISOString()}
                  type="button"
                  disabled={isPast}
                  onClick={() => setSelectedDate(cell)}
                  className={`w-8 h-8 mx-auto rounded-full text-xs font-semibold flex items-center justify-center transition-colors ${
                    isSelected
                      ? "bg-[#F7941D] text-white"
                      : isPast
                      ? "text-white/25 cursor-not-allowed"
                      : "bg-[#0B2A6F]/70 text-[#7AB3FF] hover:bg-[#1442A6] cursor-pointer"
                  }`}
                >
                  {cell.getDate()}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 pt-2">
            <label className="block text-xs font-bold text-white">Time zone</label>
            <div className="flex items-center gap-2 text-xs text-white/80">
              <Globe className="w-4 h-4 text-white/60 shrink-0" />
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="bg-[#070B1E] border border-white/15 rounded px-2.5 py-1.5 text-xs text-white outline-none w-full cursor-pointer"
              >
                {!TIMEZONES.includes(timezone) && <option value={timezone}>{timezone}</option>}
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowTroubleshooting((v) => !v)}
              className="border border-white/25 hover:border-white/50 text-white/80 text-xs px-4 py-2 rounded-full inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Troubleshooting</span>
            </button>
            {showTroubleshooting && (
              <p className="mt-2 text-[11px] text-white/60 leading-relaxed">
                Ensure your browser clock and timezone match your local region. All times update immediately in your selected timezone.
              </p>
            )}
          </div>
        </div>

        {/* Right Time Slots */}
        <div className="lg:col-span-3 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-white/80">
              {selectedDate.toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </h4>

            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {TIME_SLOTS.map((slot) => {
                const active = slot === selectedTime;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedTime(slot)}
                    className={`w-full py-2.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#F7941D] border-[#F7941D] text-white"
                        : "bg-transparent border-[#1E3A8A] text-[#60A5FA] hover:border-[#F7941D]"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleConfirm()}
            className="w-full bg-[#F7941D] hover:bg-[#e58515] text-white py-2.5 rounded text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? "Scheduling..." : "Confirm Reschedule"}
          </button>
        </div>
      </div>
    </div>
  );
}
