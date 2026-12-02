"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  History,
  Maximize2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Send,
  Settings,
  Subtitles,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  regenerateStudentInterviewReport,
  resendStudentInterview,
  type StudentInterviewRecord,
} from "@/lib/api";

interface InterviewRecordingProps {
  interview: StudentInterviewRecord;
  onBack: () => void;
  onUpdated: (updated: StudentInterviewRecord) => void;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function InterviewRecording({
  interview: initialInterview,
  onBack,
  onUpdated,
}: InterviewRecordingProps) {
  const [interview, setInterview] = useState<StudentInterviewRecord>(initialInterview);
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showCaptions, setShowCaptions] = useState(true);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloadFormat, setDownloadFormat] = useState<"transcript" | "media" | "report">(
    "transcript"
  );
  const [busyAction, setBusyAction] = useState(false);
  const [reissuedLink, setReissuedLink] = useState<string | null>(null);

  const studentName = useMemo(() => {
    if (interview.studentDetails?.fullName) return interview.studentDetails.fullName;
    if (typeof interview.studentId === "object" && interview.studentId) {
      return `${interview.studentId.firstName || ""} ${interview.studentId.lastName || ""}`.trim();
    }
    return "Student";
  }, [interview]);

  const recordingSrc = useMemo(() => {
    if (!interview.recordingUrl) return null;
    if (interview.recordingUrl.startsWith("http")) return interview.recordingUrl;
    const base = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");
    return `${base}${interview.recordingUrl.startsWith("/") ? "" : "/"}${interview.recordingUrl}`;
  }, [interview.recordingUrl]);

  const transcriptText = useMemo(() => {
    if (!interview.transcript || interview.transcript.length === 0) {
      return "No transcript turns recorded yet.";
    }
    return interview.transcript
      .map(
        (t) =>
          `[${t.timestamp ? new Date(t.timestamp).toLocaleTimeString() : "--:--"}] ${
            t.speaker === "student" ? studentName : "Agent"
          }: ${t.text}`
      )
      .join("\n\n");
  }, [interview.transcript, studentName]);

  const transcriptKb = Math.max(
    1,
    Math.round(new Blob([transcriptText]).size / 1024)
  );
  const recordingKb = interview.recordingSizeBytes
    ? Math.max(1, Math.round(interview.recordingSizeBytes / 1024))
    : null;

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!el || !recordingSrc) {
      toast("No recording uploaded for this session yet.");
      return;
    }
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    if (!mediaRef.current) return;
    mediaRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (mediaRef.current) {
      mediaRef.current.currentTime = next;
    }
    setCurrentTime(next);
  };

  const handleFullscreen = () => {
    if (mediaRef.current?.requestFullscreen) {
      void mediaRef.current.requestFullscreen();
    }
  };

  const handleDownloadExecute = () => {
    if (downloadFormat === "media") {
      if (!recordingSrc) {
        toast.error("No audio/video recording file is available for this interview.");
        return;
      }
      const a = document.createElement("a");
      a.href = recordingSrc;
      a.target = "_blank";
      a.download = `${studentName.replace(/\s+/g, "_")}_interview_recording.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Downloading interview recording...");
      setShowDownloadModal(false);
      return;
    }

    const content =
      downloadFormat === "report"
        ? JSON.stringify(
            {
              interviewId: interview.interviewCode || interview._id,
              studentName,
              status: interview.status,
              report: interview.report,
              transcript: interview.transcript,
            },
            null,
            2
          )
        : transcriptText;

    const blob = new Blob([content], {
      type: downloadFormat === "report" ? "application/json" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      downloadFormat === "report"
        ? `${studentName.replace(/\s+/g, "_")}_AI_Report.json`
        : `${studentName.replace(/\s+/g, "_")}_Transcript.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Download complete!");
    setShowDownloadModal(false);
  };

  const handleRegenerateReport = async () => {
    setBusyAction(true);
    try {
      const res = await regenerateStudentInterviewReport(interview._id);
      setInterview(res.interview);
      onUpdated(res.interview);
      toast.success("AI evaluation report generated!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to generate AI report.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleResendInvite = async () => {
    setBusyAction(true);
    try {
      const res = await resendStudentInterview(interview._id, 72);
      setInterview(res.interview);
      setReissuedLink(res.interviewLink);
      onUpdated(res.interview);
      toast.success("Interview invitation resent!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to resend invitation.");
    } finally {
      setBusyAction(false);
    }
  };

  const dateObj = new Date(interview.completedAt || interview.scheduledAt || interview.createdAt);
  const formattedDate = dateObj.toLocaleDateString("en-GB");
  const formattedTime = dateObj.toLocaleTimeString("en-GB", { hour12: false });

  return (
    <div className="space-y-6 text-white">
      {/* Top Breadcrumb & Download Button matching Screenshot 3 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            onClick={onBack}
            className="text-white/60 hover:text-white transition-colors cursor-pointer"
          >
            Interview Management
          </button>
          <span className="text-white/40">&gt;</span>
          <span className="text-[#F68E2D] font-semibold">Interview Recording</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!["Completed", "Cancelled"].includes(interview.status) && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleResendInvite()}
              className="bg-[#1A163E] hover:bg-[#252055] border border-white/20 text-white px-4 py-2.5 rounded text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#F68E2D]" /> Resend Invite
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowDownloadModal(true)}
            className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-5 py-2.5 rounded text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download
          </button>
        </div>
      </div>

      {reissuedLink && (
        <div className="bg-[#14112E] border border-[#F68E2D]/50 rounded-lg p-3.5 flex items-center justify-between gap-3 text-xs">
          <span className="truncate text-white/85">{reissuedLink}</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(reissuedLink);
              toast.success("Copied link!");
            }}
            className="bg-[#F68E2D] px-3 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
        </div>
      )}

      {/* Main Recording Player + Transcript Panel matching Screenshot 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Player Area */}
        <div className="lg:col-span-7 flex flex-col justify-between bg-[#070B1E] border border-white/10 rounded-xl overflow-hidden">
          <div className="relative bg-black min-h-[340px] sm:min-h-[410px] flex items-center justify-center">
            {recordingSrc ? (
              <video
                ref={mediaRef}
                src={recordingSrc}
                playsInline
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                onEnded={() => setIsPlaying(false)}
                className="w-full h-[340px] sm:h-[410px] object-cover"
              />
            ) : (
              <div className="text-center p-8 space-y-3">
                <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center mx-auto">
                  <Video className="w-8 h-8 text-[#F68E2D]" />
                </div>
                <p className="text-sm font-semibold text-white">
                  {interview.status === "Completed"
                    ? "Audio/Video Recording Not Uploaded"
                    : `Interview Status: ${interview.status}`}
                </p>
                <p className="text-xs text-white/55 max-w-sm">
                  {interview.status === "Completed"
                    ? "Transcript and AI evaluation report are available on the right and below."
                    : "Recording and transcript will appear automatically once the candidate finishes the AI voice interview."}
                </p>
              </div>
            )}

            {/* Overlay Controls matching Screenshot 3 */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
              <button
                type="button"
                onClick={togglePlay}
                className="w-10 h-10 rounded-full bg-[#E03137] hover:bg-[#c82a30] text-white flex items-center justify-center shadow-lg cursor-pointer"
                title={isPlaying ? "Pause Recording" : "Play Recording"}
              >
                <Video className="w-4 h-4" />
              </button>
            </div>

            <div className="absolute bottom-3 right-4 flex flex-col gap-1 items-end">
              <div className="flex items-center gap-1">
                <Mic className="w-3.5 h-3.5 text-white/70" />
                <div className="flex items-end gap-0.5">
                  {[4, 7, 10, 13].map((h, i) => (
                    <span
                      key={i}
                      className="w-1 bg-[#F68E2D] rounded-sm"
                      style={{ height: `${h}px` }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Video className="w-3.5 h-3.5 text-white/70" />
                <div className="flex items-end gap-0.5">
                  {[4, 7, 10, 13].map((h, i) => (
                    <span
                      key={i}
                      className="w-1 bg-emerald-400 rounded-sm"
                      style={{ height: `${h}px` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Scrub Bar */}
          <div className="bg-[#050819] px-5 py-3.5 space-y-2 border-t border-white/10">
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              className="w-full h-1 accent-[#E03137] cursor-pointer"
            />
            <div className="flex items-center justify-between text-xs text-white/80">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="hover:text-white cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="hover:text-white cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <span className="bg-white/10 px-2.5 py-0.5 rounded text-[11px] tabular-nums">
                  {formatSec(currentTime)} / {formatSec(duration)}
                </span>
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setShowCaptions((v) => !v)}
                  className={`cursor-pointer ${showCaptions ? "text-[#F68E2D]" : "text-white/60"}`}
                  title="Toggle Transcript Panel"
                >
                  <Subtitles className="w-4 h-4" />
                </button>
                <Settings className="w-4 h-4 text-white/60" />
                <button
                  type="button"
                  onClick={handleFullscreen}
                  className="hover:text-white cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Transcript Panel */}
        <div className="lg:col-span-5 bg-[#0F142E] border border-white/10 rounded-xl p-6 flex flex-col h-[475px]">
          <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
            <h3 className="text-sm font-bold text-white">Transcript</h3>
            <span className="text-[11px] text-white/50">
              {interview.transcript?.length || 0} turns
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-5 pr-2">
            {!showCaptions ? (
              <p className="text-xs text-white/50 text-center pt-16">Captions hidden.</p>
            ) : !interview.transcript || interview.transcript.length === 0 ? (
              <p className="text-xs text-white/50 text-center pt-16">
                No spoken transcript turns captured yet.
              </p>
            ) : (
              interview.transcript.map((turn, idx) => (
                <div
                  key={turn.itemId || idx}
                  className={`space-y-1 ${turn.speaker === "student" ? "text-right" : "text-left"}`}
                >
                  <p className="text-xs font-bold text-white">
                    {turn.speaker === "student" ? studentName : "Agent"}
                  </p>
                  <p className="text-xs text-white/75 leading-relaxed whitespace-pre-wrap">
                    {turn.text}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Structured AI Evaluation Report & History */}
      <div className="bg-[#0F142E] border border-white/10 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#F68E2D]" />
            <h3 className="text-base font-bold text-white">AI Evaluation Report &amp; History</h3>
          </div>
          {interview.status === "Completed" && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleRegenerateReport()}
              className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-4 py-2 rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction ? "animate-spin" : ""}`} />
              {interview.report?.generatedAt ? "Regenerate Report" : "Generate Report"}
            </button>
          )}
        </div>

        {interview.report?.generatedAt ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                <span className="text-[10px] uppercase text-white/50 block">Overall Score</span>
                <span className="text-xl font-bold text-[#F68E2D]">
                  {interview.report.overallScore ?? "-"}/100
                </span>
              </div>
              <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                <span className="text-[10px] uppercase text-white/50 block">Recommendation</span>
                <span className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {interview.report.recommendation}
                </span>
              </div>
              <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                <span className="text-[10px] uppercase text-white/50 block">English</span>
                <span className="text-sm font-bold text-white">
                  {interview.report.englishProficiency?.score ?? "-"}/100 (
                  {interview.report.englishProficiency?.level || "N/A"})
                </span>
              </div>
              <div className="bg-[#070B1E] border border-white/10 rounded p-3">
                <span className="text-[10px] uppercase text-white/50 block">UKVI Risk</span>
                <span className="text-sm font-bold text-white">
                  {interview.report.ukviCredibility?.riskLevel || "N/A"}
                </span>
              </div>
            </div>

            {interview.report.executiveSummary && (
              <p className="text-xs text-white/80 leading-relaxed bg-[#070B1E] border border-white/10 rounded p-4">
                {interview.report.executiveSummary}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-white/60">
            {interview.report?.error
              ? `Report error: ${interview.report.error}`
              : "AI structured evaluation report will be generated automatically upon interview completion."}
          </p>
        )}

        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase text-white/75 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#F68E2D]" /> Status &amp; Rescheduling History
          </h4>
          <div className="bg-[#070B1E] border border-white/10 rounded p-4 space-y-2 max-h-40 overflow-y-auto text-xs">
            {(interview.rescheduleHistory || []).map((entry, idx) => (
              <div key={idx} className="flex justify-between gap-4 border-b border-white/5 pb-1.5 last:border-b-0">
                <div>
                  <span className="font-semibold uppercase text-[#F68E2D]">{entry.action}</span>
                  {entry.newStatus && <span className="text-white/75"> → {entry.newStatus}</span>}
                  {entry.reason && <span className="text-white/55"> • {entry.reason}</span>}
                </div>
                <span className="text-[10px] text-white/45 shrink-0">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Screen 4: Download Modal */}
      {showDownloadModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowDownloadModal(false)}
        >
          <div
            className="bg-[#111533] border border-white/15 rounded-xl w-full max-w-3xl p-6 md:p-8 space-y-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-2xl font-bold text-white">Download</h3>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Left Preview Thumbnail */}
              <div className="md:col-span-5 bg-black rounded-lg overflow-hidden relative h-48 flex items-center justify-center border border-white/10">
                {recordingSrc ? (
                  <video src={recordingSrc} className="w-full h-full object-cover" />
                ) : (
                  <Video className="w-10 h-10 text-white/40" />
                )}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-[#E03137] flex items-center justify-center">
                  <Video className="w-4 h-4 text-white" />
                </div>
              </div>

              {/* Right Details & Formats */}
              <div className="md:col-span-7 space-y-2 text-xs text-white/80">
                <h4 className="text-lg font-bold text-white">{studentName}</h4>
                <p>Date - {formattedDate}</p>
                <p>Time - {formattedTime}</p>
                <p className="text-white/65 leading-relaxed pt-1">
                  {interview.report?.executiveSummary ||
                    "Interview transcript, AI evaluation report, and consent-based recording package."}
                </p>

                <div className="space-y-1.5 pt-3 font-semibold text-white">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="downloadFmt"
                      checked={downloadFormat === "media"}
                      onChange={() => setDownloadFormat("media")}
                      className="accent-[#F68E2D]"
                    />
                    <span>
                      Recording (MP4/WebM) : {recordingKb ? `${recordingKb} Kb` : "Not uploaded"}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="downloadFmt"
                      checked={downloadFormat === "transcript"}
                      onChange={() => setDownloadFormat("transcript")}
                      className="accent-[#F68E2D]"
                    />
                    <span>Transcript : {transcriptKb} Kb</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="downloadFmt"
                      checked={downloadFormat === "report"}
                      onChange={() => setDownloadFormat("report")}
                      className="accent-[#F68E2D]"
                    />
                    <span>AI Evaluation Report (JSON)</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => setShowDownloadModal(false)}
                className="w-40 bg-[#E03137] hover:bg-[#c82a30] text-white py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownloadExecute}
                className="w-40 bg-[#2ECC71] hover:bg-[#27b764] text-white py-2.5 rounded font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
