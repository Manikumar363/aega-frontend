"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Globe, Wrench } from "lucide-react";
import toast from "react-hot-toast";
import {
  getAuthToken,
  rescheduleStudentInterview,
  sendStudentInterviewInvitation,
  type StudentInterviewRecord,
} from "@/lib/api";

interface StudentOption {
  _id: string;
  firstName: string;
  lastName: string;
  emailId: string;
  mobileNumber: string;
}

interface ScheduleInterviewProps {
  editingInterview?: StudentInterviewRecord | null;
  onBack: () => void;
  onSuccess: (issuedLink?: string) => void;
}

const TIMEZONES = [
  "Europe/London",
  "Asia/Kolkata",
  "Asia/Dubai",
  "America/New_York",
  "Australia/Sydney",
  "UTC",
];

const TIME_SLOTS = [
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
  "17:30",
];

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export default function ScheduleInterview({
  editingInterview = null,
  onBack,
  onSuccess,
}: ScheduleInterviewProps) {
  const isEditing = Boolean(editingInterview);

  const initialName = useMemo(() => {
    if (!editingInterview) return "";
    if (editingInterview.studentDetails?.fullName) return editingInterview.studentDetails.fullName;
    if (typeof editingInterview.studentId === "object" && editingInterview.studentId) {
      return `${editingInterview.studentId.firstName || ""} ${editingInterview.studentId.lastName || ""}`.trim();
    }
    return "";
  }, [editingInterview]);

  const initialEmail = useMemo(() => {
    if (!editingInterview) return "";
    if (editingInterview.studentDetails?.email) return editingInterview.studentDetails.email;
    if (typeof editingInterview.studentId === "object" && editingInterview.studentId) {
      return editingInterview.studentId.emailId || "";
    }
    return editingInterview.studentEmailSnapshot || "";
  }, [editingInterview]);

  const initialPhone = useMemo(() => {
    if (!editingInterview) return "";
    if (editingInterview.studentDetails?.phone) return editingInterview.studentDetails.phone;
    if (typeof editingInterview.studentId === "object" && editingInterview.studentId) {
      return editingInterview.studentId.mobileNumber || "";
    }
    return "";
  }, [editingInterview]);

  const [students, setStudents] = useState<StudentOption[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    editingInterview && typeof editingInterview.studentId === "object"
      ? editingInterview.studentId._id
      : typeof editingInterview?.studentId === "string"
      ? editingInterview.studentId
      : ""
  );

  const [eventTitle, setEventTitle] = useState<string>(
    editingInterview?.invitationTitle || "Pre-CAS AI Readiness Interview"
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    editingInterview?.durationMinutes || 30
  );
  const [name, setName] = useState<string>(initialName);
  const [email, setEmail] = useState<string>(initialEmail);
  const [phone, setPhone] = useState<string>(initialPhone);
  const [platform, setPlatform] = useState<string>(
    editingInterview?.platform || "AEGA AI Voice Interview"
  );

  const initialDate = useMemo(() => {
    const d = editingInterview?.scheduledAt ? new Date(editingInterview.scheduledAt) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [editingInterview]);

  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const today = new Date();
    return initialDate > today ? initialDate : today;
  });
  const [selectedTime, setSelectedTime] = useState<string>(() => {
    if (editingInterview?.scheduledAt) {
      const d = new Date(editingInterview.scheduledAt);
      if (!Number.isNaN(d.getTime())) {
        return `${String(d.getHours()).padStart(2, "0")}:${d.getMinutes() >= 30 ? "30" : "00"}`;
      }
    }
    return "12:00";
  });
  const [timezone, setTimezone] = useState<string>(
    editingInterview?.timezone || "Europe/London"
  );
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchStudents = async () => {
      try {
        const token = getAuthToken();
        if (!token) return;
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/students`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setStudents(data);
          }
        }
      } catch (err) {
        console.error("Failed to fetch students for selector:", err);
      }
    };
    void fetchStudents();
  }, []);

  const handleStudentSelect = (id: string) => {
    setSelectedStudentId(id);
    const match = students.find((s) => s._id === id);
    if (match) {
      setName(`${match.firstName} ${match.lastName}`.trim());
      setEmail(match.emailId || "");
      setPhone(match.mobileNumber || "");
    }
  };

  const monthTitle = viewMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const leadingEmpty = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < leadingEmpty; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !name.trim() || !email.trim()) {
      toast.error("Event Title, Name, and Email are required.");
      return;
    }

    const [hoursStr, minsStr] = selectedTime.split(":");
    const scheduledDate = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      Number(hoursStr),
      Number(minsStr),
      0,
      0
    );

    setSubmitting(true);
    try {
      if (isEditing && editingInterview) {
        const res = await rescheduleStudentInterview(editingInterview._id, {
          scheduledAt: scheduledDate.toISOString(),
          timezone,
          invitationTitle: eventTitle.trim(),
          durationMinutes,
          platform,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          reason: "Updated schedule from Interview Management.",
        });
        toast.success(res.message || "Interview updated and student notified.");
        onSuccess(res.interviewLink);
      } else {
        const res = await sendStudentInterviewInvitation({
          studentId: selectedStudentId || undefined,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          invitationTitle: eventTitle.trim(),
          platform,
          scheduledAt: scheduledDate.toISOString(),
          timezone,
          durationMinutes,
          expiryHours: 72,
        });
        toast.success(res.message || "Interview scheduled and invitation emailed!");
        onSuccess(res.interviewLink);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save interview schedule.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 text-white">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <button
          type="button"
          onClick={onBack}
          className="text-white/60 hover:text-white transition-colors cursor-pointer"
        >
          Interview Management
        </button>
        <span className="text-white/40">&gt;</span>
        <span className="text-[#F68E2D] font-semibold">
          {isEditing ? "Update Interview" : "Schedule Interview"}
        </span>
      </div>

      {/* Main 3-Column Card matching Screenshot 2 */}
      <div className="bg-[#0F142E] border border-white/10 rounded-xl p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 shadow-2xl">
        {/* Left Form Fields */}
        <div className="lg:col-span-5 space-y-4 border-b lg:border-b-0 lg:border-r border-white/10 pb-6 lg:pb-0 lg:pr-6">
          {!isEditing && students.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Select Registered Student (Optional)</label>
              <div className="relative">
                <select
                  value={selectedStudentId}
                  onChange={(e) => handleStudentSelect(e.target.value)}
                  className="w-full appearance-none bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#F68E2D] cursor-pointer"
                >
                  <option value="">-- Enter manually or pick a student --</option>
                  {students.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.firstName} {s.lastName} ({s.emailId})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-white/50 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs text-white/85">
              Event Title<span className="text-red-500 pl-0.5">*</span>
            </label>
            <input
              type="text"
              required
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Name"
              className="w-full bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F68E2D]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-white/85">
              Duration<span className="text-red-500 pl-0.5">*</span>
            </label>
            <div className="relative">
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full appearance-none bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#F68E2D] cursor-pointer"
              >
                <option value={15}>15 Min</option>
                <option value={30}>30 Min</option>
                <option value={45}>45 Min</option>
                <option value={60}>60 Min</option>
              </select>
              <ChevronDown className="w-4 h-4 text-white/50 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-white/85">
              Name<span className="text-red-500 pl-0.5">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              className="w-full bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F68E2D]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-white/85">
              Email<span className="text-red-500 pl-0.5">*</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F68E2D]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-white/85">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F68E2D]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-white/85">
              Platform<span className="text-red-500 pl-0.5">*</span>
            </label>
            <div className="relative">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full appearance-none bg-[#070B1E] border border-white/15 rounded px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#F68E2D] cursor-pointer"
              >
                <option value="AEGA AI Voice Interview">AEGA AI Voice Interview</option>
                <option value="Google Meet">Google Meet</option>
                <option value="Zoom">Zoom</option>
              </select>
              <ChevronDown className="w-4 h-4 text-white/50 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Middle Calendar */}
        <div className="lg:col-span-4 space-y-5">
          <h3 className="text-sm font-bold text-white">Select a Date &amp; Time</h3>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() =>
                setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
              }
              className="p-1.5 rounded-full hover:bg-white/10 text-white/70 hover:text-white cursor-pointer"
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
              className="p-1.5 rounded-full bg-[#0F3C8A]/80 hover:bg-[#1442A6] text-white cursor-pointer"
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
                      ? "bg-[#F68E2D] text-white"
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
                Sending or updating sends an encrypted student invitation link via email valid for 72 hours after the scheduled slot.
              </p>
            )}
          </div>
        </div>

        {/* Right Time Slots */}
        <div className="lg:col-span-3 space-y-3">
          <h4 className="text-xs font-semibold text-white/80">
            {selectedDate.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </h4>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {TIME_SLOTS.map((slot) => {
              const active = slot === selectedTime;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSelectedTime(slot)}
                  className={`w-full py-2.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#F68E2D] border-[#F68E2D] text-white"
                      : "bg-transparent border-[#1E3A8A] text-[#60A5FA] hover:border-[#F68E2D]"
                  }`}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons matching Screenshot 2 */}
      <div className="flex items-center justify-center gap-4 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="w-44 bg-white hover:bg-gray-100 text-[#03081D] py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer"
        >
          Discard
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="w-44 bg-[#F68E2D] hover:bg-[#e57d1f] text-white py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
        >
          {submitting
            ? isEditing
              ? "Updating..."
              : "Scheduling..."
            : isEditing
            ? "Update"
            : "Schedule"}
        </button>
      </div>
    </form>
  );
}
