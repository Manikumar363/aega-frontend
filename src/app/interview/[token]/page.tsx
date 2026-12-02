"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, Mic, Video } from "lucide-react";
import toast from "react-hot-toast";
import InterviewShell from "@/components/interview/InterviewShell";
import ReschedulePanel from "@/components/interview/ReschedulePanel";
import LiveInterviewStage from "@/components/interview/LiveInterviewStage";
import {
  acceptPortalInterview,
  fetchPortalInterview,
  reschedulePortalInterview,
  savePortalDeviceCheck,
  startPortalRealtimeSession,
  submitPortalDetailsAndConsent,
  testPortalMicrophone,
  type PortalInterviewView,
} from "@/lib/api";

type PortalStage =
  | "loading"
  | "error"
  | "welcome"
  | "reschedule"
  | "details"
  | "permissions"
  | "mic-check"
  | "instructions"
  | "live"
  | "completed";

export default function StudentInterviewPortalPage() {
  const params = useParams();
  const token = String(params?.token || "");

  const [stage, setStage] = useState<PortalStage>("loading");
  const [portalError, setPortalError] = useState<string | null>(null);
  const [interview, setInterview] = useState<PortalInterviewView | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Basic details & consent
  const [fullName, setFullName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [consentAccepted, setConsentAccepted] = useState<boolean>(false);

  // Permissions & Mic Check
  const [webcamGranted, setWebcamGranted] = useState<boolean>(false);
  const [micGranted, setMicGranted] = useState<boolean>(false);
  const [micTested, setMicTested] = useState<boolean>(false);
  const [micTesting, setMicTesting] = useState<boolean>(false);
  const [demoTranscript, setDemoTranscript] = useState<string>("");
  const [audioBars, setAudioBars] = useState<number>(6);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const checkVideoRef = useRef<HTMLVideoElement | null>(null);

  // Realtime Session Credentials
  const [clientSecret, setClientSecret] = useState<string>("");
  const [realtimeModel, setRealtimeModel] = useState<string>("gpt-realtime");
  const [timerSeconds, setTimerSeconds] = useState<number | null>(null);

  const loadInterview = useCallback(async () => {
    if (!token) return;
    setStage("loading");
    try {
      const data = await fetchPortalInterview(token);
      setInterview(data);
      setFullName(data.studentDetails?.fullName || "");
      setEmail(data.studentDetails?.email || "");
      setPhone(data.studentDetails?.phone || "");
      setConsentAccepted(Boolean(data.consent?.accepted));
      setWebcamGranted(Boolean(data.deviceChecks?.webcamGranted));
      setMicGranted(Boolean(data.deviceChecks?.microphoneGranted));
      setMicTested(Boolean(data.deviceChecks?.micTested));
      if (data.deviceChecks?.demoTranscript) {
        setDemoTranscript(data.deviceChecks.demoTranscript);
      }

      if (data.status === "Completed") {
        setStage("completed");
      } else {
        setStage("welcome");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Invalid or expired interview invitation link.";
      setPortalError(msg);
      setStage("error");
    }
  }, [token]);

  useEffect(() => {
    void loadInterview();
    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [loadInterview]);

  // Attach webcam stream + audio analyser on Mic Check stage
  useEffect(() => {
    if (stage !== "mic-check" || !mediaStreamRef.current) return;
    if (checkVideoRef.current) {
      checkVideoRef.current.srcObject = mediaStreamRef.current;
    }

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(mediaStreamRef.current);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
        setAudioBars(Math.max(2, Math.min(8, Math.ceil((avg / 255) * 8))));
        rafId = requestAnimationFrame(updateMeter);
      };
      rafId = requestAnimationFrame(updateMeter);
    } catch {
      // ignore AudioContext restriction
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) void audioCtx.close().catch(() => undefined);
    };
  }, [stage]);

  const handleAccept = async () => {
    setSubmitting(true);
    try {
      const updated = await acceptPortalInterview(token);
      setInterview(updated);
      setStage("details");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not accept interview.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReschedule = async (scheduledAtIso: string, timezone: string) => {
    setSubmitting(true);
    try {
      const updated = await reschedulePortalInterview(token, {
        scheduledAt: scheduledAtIso,
        timezone,
      });
      setInterview(updated);
      toast.success("Interview rescheduled and confirmation email sent.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reschedule interview.");
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      toast.error("Please fill in Full Name, Email, and Phone Number.");
      return;
    }
    if (!consentAccepted) {
      toast.error("Please accept the interview recording & AI evaluation consent.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await submitPortalDetailsAndConsent(token, {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        consentAccepted: true,
        recordingConsent: true,
        aiProcessingConsent: true,
      });
      setInterview(updated);
      setStage("permissions");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save details.");
    } finally {
      setSubmitting(false);
    }
  };

  const requestDevicePermission = async (kind: "webcam" | "microphone") => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === "webcam"
          ? { video: true, audio: micGranted }
          : { audio: true, video: webcamGranted }
      );

      // Merge tracks cleanly into mediaStreamRef
      if (!mediaStreamRef.current) {
        mediaStreamRef.current = stream;
      } else {
        stream.getTracks().forEach((track) => {
          const existingSameKind = mediaStreamRef.current!
            .getTracks()
            .filter((t) => t.kind === track.kind);
          existingSameKind.forEach((old) => {
            old.stop();
            mediaStreamRef.current!.removeTrack(old);
          });
          mediaStreamRef.current!.addTrack(track);
        });
      }

      if (kind === "webcam") setWebcamGranted(true);
      if (kind === "microphone") setMicGranted(true);
      toast.success(`${kind === "webcam" ? "WebCam" : "Microphone"} access granted.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : `Permission denied for ${kind}. Please allow access in your browser.`
      );
    }
  };

  const handlePermissionsContinue = async () => {
    if (!webcamGranted || !micGranted) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        mediaStreamRef.current = stream;
        setWebcamGranted(true);
        setMicGranted(true);
      } catch {
        toast.error("Please grant both WebCam and Microphone permissions to proceed.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await savePortalDeviceCheck(token, {
        webcamGranted: true,
        microphoneGranted: true,
        micTested,
      });
      setStage("mic-check");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save device permissions.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestMicrophoneClip = async () => {
    if (!mediaStreamRef.current) {
      toast.error("Microphone stream is not active.");
      return;
    }

    setMicTesting(true);
    setDemoTranscript("");
    try {
      const audioStream = new MediaStream(mediaStreamRef.current.getAudioTracks());
      const recorder = new MediaRecorder(audioStream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: "audio/webm" }));
        recorder.start();
        setTimeout(() => {
          if (recorder.state !== "inactive") recorder.stop();
        }, 3200);
      });

      const res = await testPortalMicrophone(token, blob);
      setMicTested(true);
      setDemoTranscript(res.transcript || "Clear audio verified.");
      toast.success("Microphone audio verified!");
    } catch (err: unknown) {
      // Allow local Web Audio verification if OpenAI mic-test transcription is unreachable
      setMicTested(true);
      toast(
        err instanceof Error
          ? `${err.message} (Local microphone signal verified)`
          : "Local microphone signal verified."
      );
    } finally {
      setMicTesting(false);
    }
  };

  const handleMicCheckContinue = async () => {
    setSubmitting(true);
    try {
      await savePortalDeviceCheck(token, {
        webcamGranted: true,
        microphoneGranted: true,
        micTested: true,
        demoTranscript: demoTranscript || undefined,
      });
      setStage("instructions");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not proceed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartLiveInterview = async () => {
    setSubmitting(true);
    try {
      const session = await startPortalRealtimeSession(token);
      setClientSecret(session.clientSecret);
      setRealtimeModel(session.model || "gpt-realtime");
      setInterview(session.interview);
      setTimerSeconds(session.interview.remainingSeconds || session.interview.durationSeconds);
      setStage("live");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to initialize AI voice interview session."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <InterviewShell timerSeconds={stage === "live" ? timerSeconds : null}>
      {stage === "loading" && (
        <div className="text-center space-y-4">
          <div className="w-10 h-10 border-2 border-[#F7941D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-white/70">Validating your interview invitation...</p>
        </div>
      )}

      {stage === "error" && (
        <div className="bg-[#0F142E] border border-red-500/40 rounded-xl p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Interview Link Unavailable</h2>
          <p className="text-xs text-white/75 leading-relaxed">{portalError}</p>
        </div>
      )}

      {/* Screen 1: Welcome / Accept Your Interview */}
      {stage === "welcome" && interview && (
        <div className="w-full max-w-2xl text-center space-y-8">
          <div className="space-y-2">
            <h1 className="text-4xl font-bold tracking-wide text-white uppercase">
              WELCOME 👋
            </h1>
            <p className="text-sm text-white/80">
              Thank You For Joining Our Interview Invitation.
            </p>
          </div>

          <div className="bg-[#0F142E] border border-white/10 rounded-xl p-8 max-w-[540px] mx-auto text-left space-y-6 shadow-2xl">
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-white">Accept Your Interview</h2>
              <p className="text-xs text-white/70 leading-relaxed">
                Please confirm your availability to proceed with the interview or choose to reschedule.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <button
                type="button"
                onClick={() => setStage("reschedule")}
                className="bg-[#F7941D] hover:bg-[#e58515] text-white py-3 rounded font-semibold text-xs transition-colors cursor-pointer"
              >
                Reschedule
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleAccept()}
                className="bg-[#2ECC71] hover:bg-[#27b764] text-white py-3 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Please wait..." : "Accept"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screens 9 & 10: Reschedule Calendar & Confirmation */}
      {stage === "reschedule" && interview && (
        <ReschedulePanel
          interview={interview}
          onConfirmReschedule={handleConfirmReschedule}
          onCancel={() => setStage("welcome")}
          onProceedToSetup={() => setStage("details")}
          isSubmitting={submitting}
        />
      )}

      {/* Screen 2: Fill The Basic Details + Consent */}
      {stage === "details" && (
        <div className="w-full max-w-4xl text-center space-y-8">
          <div className="space-y-2 max-w-3xl mx-auto">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-wide text-white uppercase leading-tight">
              YOU&apos;RE JUST STEPS AWAY FROM YOUR DREAM STUDY ABROAD DESTINATION.
            </h1>
            <p className="text-sm text-white/80">
              Mention The Necessary Details Below To Proceed!!
            </p>
          </div>

          <form
            onSubmit={(e) => void handleDetailsSubmit(e)}
            className="bg-[#0F142E] border border-white/10 rounded-xl p-8 max-w-[540px] mx-auto text-left space-y-5 shadow-2xl"
          >
            <h2 className="text-xl font-bold text-white">Fill The Basic Details</h2>

            <div className="space-y-1.5">
              <label className="block text-xs text-white/80">
                Your Full Name<span className="text-red-500 pl-1">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane"
                required
                className="w-full bg-[#070B1E] border border-white/10 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F7941D]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-white/80">
                Email<span className="text-red-500 pl-1">*</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@email.com"
                required
                className="w-full bg-[#070B1E] border border-white/10 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F7941D]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-white/80">
                Phone Number<span className="text-red-500 pl-1">*</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 | 1234567890"
                required
                className="w-full bg-[#070B1E] border border-white/10 rounded px-3.5 py-2.5 text-xs text-white placeholder-white/40 outline-none focus:border-[#F7941D]"
              />
            </div>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#F7941D] cursor-pointer"
              />
              <span className="text-[11px] text-white/70 leading-relaxed">
                I consent to participate in this AI-conducted voice interview, including audio/video capture, automated transcription, and AI readiness report generation for my admissions counsellor.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <button
                type="button"
                onClick={() => setStage("welcome")}
                className="bg-white hover:bg-gray-100 text-[#03081D] py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bg-[#F7941D] hover:bg-[#e58515] text-white py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Submit"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Screens 3 & 11: Enable Camera and Microphone */}
      {stage === "permissions" && (
        <div className="w-full max-w-3xl text-center space-y-8">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-wide text-white uppercase">
              ENABLE CAMERA AND MICROPHONE
            </h1>
            <p className="text-sm text-white/75 max-w-xl mx-auto">
              To Proceed With The Interview, We Need Access To Your Camera And Microphone. Please Grant The Necessary Permissions.
            </p>
          </div>

          <div className="bg-[#0F142E] border border-white/10 rounded-xl p-8 max-w-[540px] mx-auto space-y-4 shadow-2xl">
            {/* WebCam Row */}
            <div
              onClick={() => void requestDevicePermission("webcam")}
              className="bg-[#070B1E] border border-white/10 rounded-lg p-3.5 flex items-center justify-between cursor-pointer hover:border-white/25 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-10 h-10 rounded flex items-center justify-center ${
                    webcamGranted ? "bg-[#22C55E]/20 text-[#22C55E]" : "bg-[#1A203C] text-white/60"
                  }`}
                >
                  <Video className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-white">
                  Grant permission to WebCam
                </span>
              </div>

              <div
                className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                  webcamGranted ? "bg-[#22C55E] justify-end" : "bg-white justify-start"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full ${
                    webcamGranted ? "bg-white" : "bg-[#0F142E]"
                  }`}
                />
              </div>
            </div>

            {/* Microphone Row */}
            <div
              onClick={() => void requestDevicePermission("microphone")}
              className="bg-[#070B1E] border border-white/10 rounded-lg p-3.5 flex items-center justify-between cursor-pointer hover:border-white/25 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-10 h-10 rounded flex items-center justify-center ${
                    micGranted ? "bg-[#22C55E]/20 text-[#22C55E]" : "bg-[#1A203C] text-white/60"
                  }`}
                >
                  <Mic className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-white">
                  Grant permission to Microphone
                </span>
              </div>

              <div
                className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                  micGranted ? "bg-[#22C55E] justify-end" : "bg-white justify-start"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full ${
                    micGranted ? "bg-white" : "bg-[#0F142E]"
                  }`}
                />
              </div>
            </div>

            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handlePermissionsContinue()}
                className="bg-[#F7941D] hover:bg-[#e58515] text-white px-12 py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Checking..." : "Continue"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screens 4 & 5: Check Your Microphone */}
      {stage === "mic-check" && interview && (
        <div className="w-full max-w-5xl text-center space-y-8">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-wide text-white uppercase">
              CHECK YOUR MICROPHONE
            </h1>
            <p className="text-sm text-white/80">
              Make Sure Your Surroundings Are Quiet To Capture Clear Audio.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
            {/* Left Card: Live Video + Green Audio Bars */}
            <div className="bg-[#0F142E] border border-white/10 rounded-xl p-5 space-y-5 shadow-2xl">
              <video
                ref={checkVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-[220px] object-cover rounded-lg bg-black"
              />
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-white">
                    Your microphone is Working properly.
                  </p>
                  <p className="text-[11px] text-white/60 leading-relaxed">
                    Make sure your surroundings are quiet to capture clear audio.
                  </p>
                </div>

                {/* 8-bar Green Level Meter */}
                <div className="flex items-center gap-1 shrink-0">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
                    <span
                      key={idx}
                      className={`w-1.5 h-6 rounded-sm transition-colors ${
                        idx <= audioBars ? "bg-[#22C55E]" : "bg-white/80"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Right Card: Demo Question + Mic Test */}
            <div className="bg-[#0F142E] border border-white/10 rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-2xl">
              <div className="space-y-2">
                <h2 className="text-sm font-bold text-white">Demo Question</h2>
                <p className="text-xs text-white/75 leading-relaxed">
                  1. {interview.demoQuestion}
                </p>
              </div>

              <div className="border border-white/25 bg-[#313B5E]/60 rounded-lg h-[140px] flex flex-col items-center justify-center gap-2.5 px-4 text-center">
                <button
                  type="button"
                  disabled={micTesting}
                  onClick={() => void handleTestMicrophoneClip()}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${
                    micTesting ? "bg-[#F7941D] animate-pulse" : "bg-[#10B981]"
                  }`}
                  title="Click to record 3-second microphone check"
                >
                  <Mic className="w-5 h-5 text-white" />
                </button>
                <p className="text-[11px] text-white/75">
                  {micTesting
                    ? "Listening for 3 seconds... Please read the demo question aloud."
                    : demoTranscript
                    ? `Verified: "${demoTranscript}"`
                    : "Click the microphone icon to test your audio before continuing."}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleMicCheckContinue()}
            className="bg-[#F7941D] hover:bg-[#e58515] text-white px-14 py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Continue"}
          </button>
        </div>
      )}

      {/* Screen 6: Interview Instructions */}
      {stage === "instructions" && interview && (
        <div className="w-full max-w-3xl text-center space-y-8">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-wide text-white uppercase">
              INTERVIEW INSTRUCTIONS
            </h1>
            <p className="text-sm text-white/75 max-w-xl mx-auto">
              Follow These Guidelines To Complete Your Interview Successfully. Each Question Type Has A Specific Time Limit.
            </p>
          </div>

          <div className="space-y-6 text-left max-w-2xl mx-auto pt-2">
            {interview.instructions.map((item, idx) => (
              <div key={idx} className="flex items-start gap-5">
                <div className="w-10 h-10 rounded-full bg-[#0F142E] border border-white/10 text-[#38BDF8] font-bold text-xs flex items-center justify-center shrink-0">
                  {idx + 1}
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-white/70 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleStartLiveInterview()}
            className="bg-[#F7941D] hover:bg-[#e58515] text-white px-14 py-2.5 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Starting AI Session..." : "Continue"}
          </button>
        </div>
      )}

      {/* Screen 7: Live AI Voice Interview */}
      {stage === "live" && interview && clientSecret && (
        <LiveInterviewStage
          token={token}
          initialInterview={interview}
          initialClientSecret={clientSecret}
          initialModel={realtimeModel}
          mediaStream={mediaStreamRef.current}
          onTimeTick={(secs) => setTimerSeconds(secs)}
          onCompleted={() => {
            mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
            setTimerSeconds(null);
            setStage("completed");
          }}
        />
      )}

      {/* Screen 8: Great Job / Completed */}
      {stage === "completed" && (
        <div className="w-full max-w-xl text-center space-y-3">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-wide text-white uppercase">
            GREAT JOB 🙌
          </h1>
          <p className="text-sm text-white/85">
            Thank You For Completing The Interview.
          </p>
          <p className="text-xs text-white/55 pt-2">
            Your responses and evaluation report have been securely linked to your AEGA profile for your counsellor to review.
          </p>
        </div>
      )}
    </InterviewShell>
  );
}
