"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  History,
  Mic,
  RefreshCw,
  Send,
  X,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  cancelStudentInterview,
  getStudentInterviews,
  regenerateStudentInterviewReport,
  rescheduleStudentInterview,
  resendStudentInterview,
  sendStudentInterviewInvitation,
  type StudentInterviewRecord,
  type StudentInterviewStatus,
} from "@/lib/api";

interface StudentInterviewPanelProps {
  studentId: string;
  studentName: string;
  studentEmail: string;
}

const DEFAULT_QUESTIONS = [
  "Please introduce yourself, your academic background, and what motivated you to choose your preferred study destination.",
  "Which university and specific course have you applied for, and why does this programme align with your career goals?",
  "How do you plan to fund your tuition fees and living expenses throughout your studies?",
  "What do you know about the visa compliance responsibilities and academic expectations in your destination country?",
  "What are your long-term career plans after completing this degree?",
];

const STATUS_BADGE_MAP: Record<StudentInterviewStatus, string> = {
  Sent: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  Scheduled: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
  Rescheduled: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  "In Progress": "bg-[#F68E2D]/20 text-[#F68E2D] border-[#F68E2D]/40",
  Completed: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  Cancelled: "bg-red-500/20 text-red-300 border-red-500/40",
  Expired: "bg-white/10 text-white/60 border-white/25",
};

export default function StudentInterviewPanel({
  studentId,
  studentName,
  studentEmail,
}: StudentInterviewPanelProps) {
  const [interviews, setInterviews] = useState<StudentInterviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Send Invitation Modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invitationTitle, setInvitationTitle] = useState("Pre-CAS AI Readiness Interview");
  const [scheduledAt, setScheduledAt] = useState("");
  const [timezone, setTimezone] = useState("Europe/London");
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [expiryHours, setExpiryHours] = useState(72);
  const [questionsText, setQuestionsText] = useState(DEFAULT_QUESTIONS.join("\n"));
  const [lastIssuedLink, setLastIssuedLink] = useState<string | null>(null);

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState<StudentInterviewRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTz, setRescheduleTz] = useState("Europe/London");
  const [rescheduleReason, setRescheduleReason] = useState("");

  // Selected Interview Report / Details
  const [selectedInterview, setSelectedInterview] = useState<StudentInterviewRecord | null>(null);

  const loadInterviews = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getStudentInterviews(studentId);
      setInterviews(list);
      if (list.length > 0 && !selectedInterview) {
        setSelectedInterview(list[0]);
      } else if (selectedInterview) {
        const refreshed = list.find((i) => i._id === selectedInterview._id);
        setSelectedInterview(refreshed || list[0] || null);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load interviews.");
    } finally {
      setLoading(false);
    }
  }, [selectedInterview, studentId]);

  useEffect(() => {
    void loadInterviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedQuestions = questionsText
      .split("\n")
      .map((q) => q.trim())
      .filter(Boolean);

    setActionLoading(true);
    try {
      const res = await sendStudentInterviewInvitation({
        studentId,
        invitationTitle: invitationTitle.trim() || "Pre-CAS AI Readiness Interview",
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        timezone,
        durationMinutes,
        expiryHours,
        questions: parsedQuestions,
      });
      toast.success(res.message || "AI Interview invitation sent!");
      setLastIssuedLink(res.interviewLink);
      setShowInviteModal(false);
      await loadInterviews();
      setSelectedInterview(res.interview);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to send invitation.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleResend = async (interviewId: string) => {
    setActionLoading(true);
    try {
      const res = await resendStudentInterview(interviewId, 72);
      setLastIssuedLink(res.interviewLink);
      toast.success("Interview invitation resent!");
      await loadInterviews();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to resend invitation.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async (interviewId: string) => {
    setActionLoading(true);
    try {
      await cancelStudentInterview(interviewId, "Cancelled by agent from Student Management.");
      toast.success("Interview cancelled and student notified.");
      await loadInterviews();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel interview.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate) {
      toast.error("Please select a new date and time.");
      return;
    }
    setActionLoading(true);
    try {
      const res = await rescheduleStudentInterview(rescheduleTarget._id, {
        scheduledAt: new Date(rescheduleDate).toISOString(),
        timezone: rescheduleTz,
        reason: rescheduleReason.trim() || "Rescheduled by agent.",
      });
      setLastIssuedLink(res.interviewLink);
      toast.success("Interview rescheduled and student notified.");
      setRescheduleTarget(null);
      setRescheduleReason("");
      await loadInterviews();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reschedule interview.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRegenerateReport = async (interviewId: string) => {
    setActionLoading(true);
    try {
      const res = await regenerateStudentInterviewReport(interviewId);
      toast.success("AI evaluation report generated!");
      setSelectedInterview(res.interview);
      await loadInterviews();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to generate AI report.");
    } finally {
      setActionLoading(false);
    }
  };

  const copyLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Interview link copied to clipboard!");
    } catch {
      toast.error("Unable to copy link.");
    }
  };

  const hasActiveInterview = interviews.some((i) =>
    ["Sent", "Scheduled", "Rescheduled", "In Progress"].includes(i.status)
  );

  if (loading) {
    return (
      <div className="p-8 text-center text-white/60">
        Loading AI interview records...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-[#0F0D2B] border border-[#2D2A50] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#F68E2D]" /> AI Voice Interviews — {studentName}
          </h2>
          <p className="text-xs text-white/60 mt-1">
            Registered Email: <span className="text-white/90">{studentEmail}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void loadInterviews()}
            className="px-3.5 py-2 rounded border border-white/20 text-xs text-white/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            disabled={hasActiveInterview}
            onClick={() => setShowInviteModal(true)}
            title={
              hasActiveInterview
                ? "An active interview already exists. Reschedule, resend, or cancel it first."
                : "Send a new AI interview invitation"
            }
            className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-4 py-2 rounded text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Send className="w-3.5 h-3.5" /> Send AI Interview Invite
          </button>
        </div>
      </div>

      {/* Latest Issued Link Banner */}
      {lastIssuedLink && (
        <div className="bg-[#14112E] border border-[#F68E2D]/50 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-white/85 break-all">
            <span className="font-bold text-[#F68E2D] block mb-1">Latest Secure Student Link:</span>
            {lastIssuedLink}
          </div>
          <button
            type="button"
            onClick={() => void copyLink(lastIssuedLink)}
            className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-3.5 py-2 rounded text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Link
          </button>
        </div>
      )}

      {/* Interview List & Report Split */}
      {interviews.length === 0 ? (
        <div className="bg-[#0F0D2B] border border-dashed border-[#2D2A50] rounded-lg p-10 text-center space-y-3">
          <Mic className="w-10 h-10 text-[#F68E2D] mx-auto" />
          <h3 className="text-base font-semibold text-white">No AI Interviews Sent Yet</h3>
          <p className="text-xs text-white/60 max-w-md mx-auto">
            Send an AI voice interview invitation to {studentName}&apos;s registered email to assess English proficiency, academic intent, and UKVI Pre-CAS readiness.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Interview Records */}
          <div className="lg:col-span-5 space-y-3">
            {interviews.map((item) => {
              const isSelected = selectedInterview?._id === item._id;
              const isManageable = !["Completed", "Cancelled"].includes(item.status);
              return (
                <div
                  key={item._id}
                  onClick={() => setSelectedInterview(item)}
                  className={`border rounded-lg p-4 space-y-3 cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[#191642] border-[#F68E2D]"
                      : "bg-[#0F0D2B] border-[#2D2A50] hover:border-white/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{item.invitationTitle}</h4>
                      <p className="text-[11px] text-white/55 mt-0.5">
                        Sent {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                        STATUS_BADGE_MAP[item.status]
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="text-xs text-white/75 space-y-1">
                    {item.scheduledAt && (
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#F68E2D]" />
                        Scheduled: {new Date(item.scheduledAt).toLocaleString()} ({item.timezone})
                      </p>
                    )}
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-white/50" />
                      Expires: {new Date(item.expiresAt).toLocaleString()}
                    </p>
                    {typeof item.report?.overallScore === "number" && (
                      <p className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Score: {item.report.overallScore}/100 • {item.report.recommendation}
                      </p>
                    )}
                  </div>

                  {isManageable && (
                    <div
                      className="flex flex-wrap gap-2 pt-2 border-t border-white/10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => {
                          setRescheduleTarget(item);
                          setRescheduleTz(item.timezone || "Europe/London");
                        }}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => void handleResend(item._id)}
                        className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-[11px] font-semibold text-sky-300 cursor-pointer"
                      >
                        Resend Invite
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => void handleCancel(item._id)}
                        className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-[11px] font-semibold text-red-300 cursor-pointer inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3 h-3" /> Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right: Selected Interview Report, Transcript & History */}
          <div className="lg:col-span-7 bg-[#0F0D2B] border border-[#2D2A50] rounded-lg p-6 space-y-6">
            {selectedInterview ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <FileText className="w-5 h-5 text-[#F68E2D]" />
                      Interview Details &amp; Report
                    </h3>
                    <p className="text-xs text-white/60">
                      Status: <strong className="text-white">{selectedInterview.status}</strong>
                      {selectedInterview.completedAt
                        ? ` • Completed ${new Date(selectedInterview.completedAt).toLocaleString()}`
                        : ""}
                    </p>
                  </div>

                  {selectedInterview.status === "Completed" && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void handleRegenerateReport(selectedInterview._id)}
                      className="px-3.5 py-2 rounded bg-[#F68E2D] hover:bg-[#e57d1f] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {selectedInterview.report?.generatedAt
                        ? "Regenerate AI Report"
                        : "Generate AI Report"}
                    </button>
                  )}
                </div>

                {/* Structured Evaluation Report */}
                {selectedInterview.report?.generatedAt ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                        <span className="text-[10px] uppercase text-white/50 block">Overall Score</span>
                        <span className="text-xl font-bold text-[#F68E2D]">
                          {selectedInterview.report.overallScore ?? "-"}/100
                        </span>
                      </div>
                      <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                        <span className="text-[10px] uppercase text-white/50 block">Recommendation</span>
                        <span className="text-xs font-bold text-emerald-400">
                          {selectedInterview.report.recommendation}
                        </span>
                      </div>
                      <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                        <span className="text-[10px] uppercase text-white/50 block">English</span>
                        <span className="text-sm font-bold text-white">
                          {selectedInterview.report.englishProficiency?.score ?? "-"}/100 (
                          {selectedInterview.report.englishProficiency?.level || "N/A"})
                        </span>
                      </div>
                      <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                        <span className="text-[10px] uppercase text-white/50 block">UKVI Risk</span>
                        <span className="text-sm font-bold text-white">
                          {selectedInterview.report.ukviCredibility?.riskLevel || "N/A"}
                        </span>
                      </div>
                    </div>

                    {selectedInterview.report.executiveSummary && (
                      <div className="bg-[#070B1E] border border-white/10 rounded p-4 space-y-1.5">
                        <h4 className="text-xs font-bold uppercase text-[#F68E2D]">
                          Executive Summary
                        </h4>
                        <p className="text-xs text-white/80 leading-relaxed">
                          {selectedInterview.report.executiveSummary}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-[#070B1E] border border-white/10 rounded p-4 space-y-2">
                        <h4 className="text-xs font-bold uppercase text-emerald-400">Strengths</h4>
                        <ul className="space-y-1 text-xs text-white/80 list-disc pl-4">
                          {(selectedInterview.report.strengths || []).map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="bg-[#070B1E] border border-white/10 rounded p-4 space-y-2">
                        <h4 className="text-xs font-bold uppercase text-amber-400">Concerns</h4>
                        <ul className="space-y-1 text-xs text-white/80 list-disc pl-4">
                          {(selectedInterview.report.concerns || []).map((c, idx) => (
                            <li key={idx}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {selectedInterview.report.questionEvaluations?.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase text-white/80">
                          Question-by-Question Evaluation
                        </h4>
                        <div className="space-y-2">
                          {selectedInterview.report.questionEvaluations.map((qe, idx) => (
                            <div
                              key={idx}
                              className="bg-[#070B1E] border border-white/10 rounded p-3 space-y-1 text-xs"
                            >
                              <div className="flex justify-between gap-2 font-semibold text-white">
                                <span>
                                  Q{idx + 1}: {qe.question}
                                </span>
                                <span className="text-[#F68E2D] shrink-0">{qe.score}/100</span>
                              </div>
                              <p className="text-white/70">Answer: {qe.answerSummary}</p>
                              <p className="text-white/55">Feedback: {qe.feedback}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-[#070B1E] border border-white/10 rounded p-4 text-xs text-white/65">
                    {selectedInterview.report?.error
                      ? `Report generation error: ${selectedInterview.report.error}`
                      : "Evaluation report will appear here once the student completes the AI voice interview."}
                  </div>
                )}

                {/* Recording Playback (if consent-based recording saved) */}
                {selectedInterview.recordingUrl && (
                  <div className="bg-[#070B1E] border border-white/10 rounded p-4 space-y-2">
                    <h4 className="text-xs font-bold uppercase text-white/80">
                      Consent-Based Audio Recording
                    </h4>
                    <audio
                      controls
                      className="w-full"
                      src={
                        selectedInterview.recordingUrl.startsWith("http")
                          ? selectedInterview.recordingUrl
                          : `${(process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "")}${
                              selectedInterview.recordingUrl
                            }`
                      }
                    />
                  </div>
                )}

                {/* Transcript */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase text-white/80">
                    Interview Transcript ({selectedInterview.transcript?.length || 0} turns)
                  </h4>
                  <div className="bg-[#070B1E] border border-white/10 rounded p-4 max-h-56 overflow-y-auto space-y-3 text-xs">
                    {!selectedInterview.transcript || selectedInterview.transcript.length === 0 ? (
                      <p className="text-white/50">No transcript turns recorded yet.</p>
                    ) : (
                      selectedInterview.transcript.map((t, idx) => (
                        <div key={idx} className="space-y-0.5">
                          <span
                            className={`font-bold ${
                              t.speaker === "student" ? "text-emerald-400" : "text-[#F68E2D]"
                            }`}
                          >
                            {t.speaker === "student" ? "Student" : "AI Interviewer"}:
                          </span>{" "}
                          <span className="text-white/80">{t.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* History Timeline */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase text-white/80 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#F68E2D]" /> Interview &amp; Rescheduling History
                  </h4>
                  <div className="bg-[#070B1E] border border-white/10 rounded p-4 max-h-44 overflow-y-auto space-y-2 text-xs">
                    {(selectedInterview.rescheduleHistory || []).map((h, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-4 border-b border-white/5 pb-1.5 last:border-b-0"
                      >
                        <div>
                          <span className="font-semibold uppercase text-[#F68E2D]">{h.action}</span>
                          {h.newStatus && <span className="text-white/75"> → {h.newStatus}</span>}
                          {h.reason && <p className="text-white/60 text-[11px]">{h.reason}</p>}
                        </div>
                        <span className="text-[10px] text-white/45 shrink-0">
                          {new Date(h.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Send Invitation Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSendInvitation(e)}
            className="bg-[#14112E] border border-gray-700 rounded-xl w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto text-white"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-bold text-[#F68E2D]">Send AI Student Interview Invitation</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/75">Interview Title</label>
              <input
                type="text"
                value={invitationTitle}
                onChange={(e) => setInvitationTitle(e.target.value)}
                className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs text-white/75">Optional Scheduled Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-white/75">Timezone</label>
                <input
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-white/75">Duration (Minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-white/75">Link Expiry (Hours)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={expiryHours}
                  onChange={(e) => setExpiryHours(Number(e.target.value))}
                  className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/75">Configured Questions (one per line)</label>
              <textarea
                rows={5}
                value={questionsText}
                onChange={(e) => setQuestionsText(e.target.value)}
                className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="px-4 py-2 rounded border border-white/20 text-xs text-white/80 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-5 py-2 rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? "Sending..." : "Send Invitation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Agent Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmReschedule(e)}
            className="bg-[#14112E] border border-gray-700 rounded-xl w-full max-w-md p-6 space-y-4 text-white"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-bold text-[#F68E2D]">Reschedule Interview</h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/75">New Date &amp; Time *</label>
              <input
                type="datetime-local"
                required
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/75">Timezone</label>
              <input
                type="text"
                value={rescheduleTz}
                onChange={(e) => setRescheduleTz(e.target.value)}
                className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/75">Reason / Note to Student</label>
              <textarea
                rows={2}
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="Optional note included in email notification..."
                className="w-full bg-[#0A0820] border border-gray-700 rounded px-3 py-2 text-xs text-white outline-none focus:border-[#F68E2D]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 rounded border border-white/20 text-xs text-white/80 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-5 py-2 rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? "Saving..." : "Confirm Reschedule"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
