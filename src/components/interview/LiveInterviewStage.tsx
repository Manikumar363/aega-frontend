"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, RefreshCw, Video, VideoOff } from "lucide-react";
import toast from "react-hot-toast";
import {
  appendPortalTranscriptTurn,
  completePortalInterview,
  markPortalSessionInterrupted,
  startPortalRealtimeSession,
  uploadPortalRecording,
  type InterviewTranscriptTurn,
  type PortalInterviewView,
} from "@/lib/api";

interface LiveInterviewStageProps {
  token: string;
  initialInterview: PortalInterviewView;
  initialClientSecret: string;
  initialModel: string;
  mediaStream: MediaStream | null;
  onTimeTick: (remainingSeconds: number) => void;
  onCompleted: () => void;
}

export default function LiveInterviewStage({
  token,
  initialInterview,
  initialClientSecret,
  initialModel,
  mediaStream,
  onTimeTick,
  onCompleted,
}: LiveInterviewStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioOutRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);

  const [transcript, setTranscript] = useState<InterviewTranscriptTurn[]>(
    initialInterview.transcript || []
  );
  const transcriptRef = useRef<InterviewTranscriptTurn[]>(initialInterview.transcript || []);
  const [liveAgentDraft, setLiveAgentDraft] = useState<string>("");
  const [liveStudentDraft, setLiveStudentDraft] = useState<string>("");
  const [connectionState, setConnectionState] = useState<
    "connecting" | "connected" | "reconnecting" | "error"
  >("connecting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialInterview.remainingSeconds || initialInterview.durationSeconds || 900
  );
  const [micLevel, setMicLevel] = useState<number>(3);

  const hasRecordingConsent = Boolean(initialInterview.consent?.recordingConsent);
  const isFinalizingRef = useRef(false);

  const pushTurn = useCallback(
    (turn: InterviewTranscriptTurn) => {
      const clean = turn.text.trim();
      if (!clean) return;

      setTranscript((prev) => {
        if (
          turn.itemId &&
          prev.some((p) => p.itemId && p.itemId === turn.itemId && p.speaker === turn.speaker)
        ) {
          return prev;
        }
        const next = [...prev, { ...turn, text: clean, timestamp: new Date().toISOString() }];
        transcriptRef.current = next;
        return next;
      });

      void appendPortalTranscriptTurn(token, {
        speaker: turn.speaker,
        text: clean,
        itemId: turn.itemId || null,
      }).catch((err) => {
        console.warn("Incremental transcript save failed:", err);
      });
    },
    [token]
  );

  const cleanupPeer = useCallback(() => {
    try {
      dcRef.current?.close();
    } catch {
      // ignore
    }
    try {
      pcRef.current?.close();
    } catch {
      // ignore
    }
    dcRef.current = null;
    pcRef.current = null;
  }, []);

  const connectRealtime = useCallback(
    async (clientSecret: string, model: string) => {
      cleanupPeer();
      setConnectionState("connecting");
      setErrorMessage(null);

      try {
        let activeStream = mediaStream;
        if (!activeStream) {
          activeStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: true,
          });
        }

        if (videoRef.current) {
          videoRef.current.srcObject = activeStream;
        }

        const pc = new RTCPeerConnection();
        pcRef.current = pc;

        const audioEl = audioOutRef.current || document.createElement("audio");
        audioEl.autoplay = true;
        audioOutRef.current = audioEl;
        pc.ontrack = (event) => {
          audioEl.srcObject = event.streams[0];
        };

        const audioTrack = activeStream.getAudioTracks()[0];
        if (!audioTrack) {
          throw new Error("No microphone audio track available.");
        }
        pc.addTrack(audioTrack, activeStream);

        const dc = pc.createDataChannel("oai-events");
        dcRef.current = dc;

        dc.onopen = () => {
          setConnectionState("connected");
          // Trigger AI Interviewer's opening greeting
          dc.send(
            JSON.stringify({
              type: "response.create",
              response: {
                modalities: ["audio", "text"],
              },
            })
          );
        };

        dc.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            const eventType = String(msg?.type || "");

            if (
              eventType === "conversation.item.input_audio_transcription.delta" &&
              typeof msg.delta === "string"
            ) {
              setLiveStudentDraft((prev) => prev + msg.delta);
            } else if (
              eventType === "conversation.item.input_audio_transcription.completed"
            ) {
              setLiveStudentDraft("");
              if (typeof msg.transcript === "string" && msg.transcript.trim()) {
                pushTurn({
                  speaker: "student",
                  text: msg.transcript,
                  itemId: msg.item_id || null,
                });
              }
            } else if (
              (eventType === "response.audio_transcript.delta" ||
                eventType === "response.output_audio_transcript.delta") &&
              typeof msg.delta === "string"
            ) {
              setLiveAgentDraft((prev) => prev + msg.delta);
            } else if (
              eventType === "response.audio_transcript.done" ||
              eventType === "response.output_audio_transcript.done"
            ) {
              setLiveAgentDraft("");
              if (typeof msg.transcript === "string" && msg.transcript.trim()) {
                pushTurn({
                  speaker: "agent",
                  text: msg.transcript,
                  itemId: msg.item_id || msg.response_id || null,
                });
              }
            } else if (eventType === "error") {
              console.error("OpenAI Realtime error event:", msg.error);
            }
          } catch (parseErr) {
            console.warn("Failed to parse Realtime data channel message:", parseErr);
          }
        };

        pc.onconnectionstatechange = () => {
          if (
            (pc.connectionState === "disconnected" || pc.connectionState === "failed") &&
            !isFinalizingRef.current
          ) {
            setConnectionState("reconnecting");
            void markPortalSessionInterrupted(
              token,
              `WebRTC state: ${pc.connectionState}`
            );
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const sdpResponse = await fetch(
          `https://api.openai.com/v1/realtime/calls?model=${encodeURIComponent(model)}`,
          {
            method: "POST",
            body: offer.sdp,
            headers: {
              Authorization: `Bearer ${clientSecret}`,
              "Content-Type": "application/sdp",
            },
          }
        );

        if (!sdpResponse.ok) {
          const errText = await sdpResponse.text();
          throw new Error(`OpenAI Realtime handshake failed (${sdpResponse.status}): ${errText}`);
        }

        const answerSdp = await sdpResponse.text();
        await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to connect AI interview audio.";
        setConnectionState("error");
        setErrorMessage(msg);
        toast.error(msg);
      }
    },
    [cleanupPeer, mediaStream, pushTurn, token]
  );

  // Start WebRTC connection & consent-based MediaRecorder on mount
  useEffect(() => {
    void connectRealtime(initialClientSecret, initialModel);

    if (mediaStream && hasRecordingConsent && typeof MediaRecorder !== "undefined") {
      try {
        const hasVideo = mediaStream.getVideoTracks().length > 0;
        const mimeType = hasVideo
          ? MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
            ? "video/webm;codecs=vp8,opus"
            : "video/webm"
          : "audio/webm";
        const recorder = new MediaRecorder(mediaStream, { mimeType });
        recordedChunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            recordedChunksRef.current.push(e.data);
          }
        };
        recorder.start(3000);
        recorderRef.current = recorder;
      } catch {
        try {
          const audioOnlyStream = new MediaStream(mediaStream.getAudioTracks());
          const fallbackRecorder = new MediaRecorder(audioOnlyStream);
          recordedChunksRef.current = [];
          fallbackRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              recordedChunksRef.current.push(e.data);
            }
          };
          fallbackRecorder.start(3000);
          recorderRef.current = fallbackRecorder;
        } catch (recErr) {
          console.warn("Consent recording could not start:", recErr);
        }
      }
    }

    return () => {
      cleanupPeer();
      try {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
      } catch {
        // ignore
      }
    };
  }, [cleanupPeer, connectRealtime, hasRecordingConsent, initialClientSecret, initialModel, mediaStream]);

  // Live audio level meter for mic strength indicator
  useEffect(() => {
    if (!mediaStream) return;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(mediaStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length;
        setMicLevel(Math.max(1, Math.min(4, Math.ceil((avg / 255) * 4))));
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      // ignore AudioContext restriction
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) void audioCtx.close().catch(() => undefined);
    };
  }, [mediaStream]);

  // Auto-scroll transcript panel
  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop = transcriptScrollRef.current.scrollHeight;
    }
  }, [transcript, liveAgentDraft, liveStudentDraft]);

  const handleEndInterview = useCallback(async () => {
    if (isFinalizingRef.current) return;
    isFinalizingRef.current = true;
    setIsEnding(true);

    try {
      cleanupPeer();

      // Flush and upload consent-based audio recording if captured
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        await new Promise<void>((resolve) => {
          const rec = recorderRef.current!;
          rec.onstop = () => resolve();
          rec.stop();
        });
      }

      if (hasRecordingConsent && recordedChunksRef.current.length > 0) {
        const mimeType = recorderRef.current?.mimeType || "video/webm";
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        await uploadPortalRecording(token, blob).catch((err) => {
          console.warn("Recording upload failed:", err);
        });
      }

      await completePortalInterview(token, transcriptRef.current);
      toast.success("Interview completed and report generated!");
      onCompleted();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit interview.";
      toast.error(msg);
      isFinalizingRef.current = false;
      setIsEnding(false);
    }
  }, [cleanupPeer, hasRecordingConsent, onCompleted, token]);

  // Countdown timer
  useEffect(() => {
    onTimeTick(remainingSeconds);
    if (remainingSeconds <= 0) {
      void handleEndInterview();
      return;
    }
    const id = setTimeout(() => {
      setRemainingSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearTimeout(id);
  }, [handleEndInterview, onTimeTick, remainingSeconds]);

  const handleReconnect = async () => {
    try {
      setConnectionState("reconnecting");
      const fresh = await startPortalRealtimeSession(token);
      await connectRealtime(fresh.clientSecret, fresh.model);
      toast.success("Reconnected to AI Interviewer.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Reconnect failed.";
      setConnectionState("error");
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  const toggleMute = () => {
    if (!mediaStream) return;
    const nextMuted = !isMicMuted;
    mediaStream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-5">
      <audio ref={audioOutRef} autoPlay className="hidden" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Webcam Video Feed & Controls */}
        <div className="lg:col-span-7 bg-[#0B1028] border border-white/10 rounded-xl overflow-hidden flex flex-col justify-between relative min-h-[420px]">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-[380px] sm:h-[430px] object-cover bg-black"
          />

          {/* Connection status badge */}
          <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/70 border border-white/15 px-3 py-1.5 rounded-full text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionState === "connected"
                  ? "bg-emerald-400 animate-pulse"
                  : connectionState === "error"
                  ? "bg-red-500"
                  : "bg-[#F7941D] animate-pulse"
              }`}
            />
            <span className="text-white/90 font-medium">
              {connectionState === "connected"
                ? "AI Interviewer Live"
                : connectionState === "reconnecting"
                ? "Reconnecting..."
                : connectionState === "error"
                ? "Connection Interrupted"
                : "Connecting AI Interviewer..."}
            </span>
          </div>

          {/* Bottom Control Bar matching Screenshot 7 */}
          <div className="bg-black/90 px-6 py-4 flex items-center justify-between">
            <button
              type="button"
              onClick={toggleMute}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title={isMicMuted ? "Unmute Microphone" : "Mute Microphone"}
            >
              {isMicMuted ? <MicOff className="w-4 h-4 text-red-400" /> : <Mic className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-3">
              {(connectionState === "error" || connectionState === "reconnecting") && (
                <button
                  type="button"
                  onClick={() => void handleReconnect()}
                  className="bg-[#F7941D] hover:bg-[#e58515] text-white px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reconnect
                </button>
              )}

              <button
                type="button"
                disabled={isEnding}
                onClick={() => void handleEndInterview()}
                className="w-11 h-11 rounded-full bg-[#E03137] hover:bg-[#c82a30] text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer disabled:opacity-50"
                title="End & Submit Interview"
              >
                {mediaStream ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>
            </div>

            {/* Signal Strength Bars (Mic orange + Webcam green) */}
            <div className="flex flex-col gap-1.5 items-end">
              <div className="flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-white/60" />
                <div className="flex items-end gap-0.5 h-3">
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={`mic-${bar}`}
                      className={`w-1 rounded-sm ${
                        bar <= (isMicMuted ? 0 : micLevel) ? "bg-[#F7941D]" : "bg-white/20"
                      }`}
                      style={{ height: `${bar * 3}px` }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-white/60" />
                <div className="flex items-end gap-0.5 h-3">
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={`cam-${bar}`}
                      className={`w-1 rounded-sm ${
                        mediaStream ? "bg-emerald-400" : "bg-white/20"
                      }`}
                      style={{ height: `${bar * 3}px` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Transcript Feed */}
        <div className="lg:col-span-5 bg-[#0F142E] border border-white/10 rounded-xl p-5 flex flex-col justify-between h-[430px] sm:h-[490px]">
          <div
            ref={transcriptScrollRef}
            className="flex-1 overflow-y-auto space-y-5 pr-2"
          >
            {transcript.length === 0 && !liveAgentDraft && !liveStudentDraft && (
              <p className="text-xs text-white/45 text-center pt-16">
                {connectionState === "error"
                  ? errorMessage || "Unable to connect to OpenAI Realtime session."
                  : "AI Interviewer is initializing. Speak clearly when prompted..."}
              </p>
            )}

            {transcript.map((turn, idx) => (
              <div
                key={turn.itemId || idx}
                className={`space-y-1 ${turn.speaker === "student" ? "text-right" : "text-left"}`}
              >
                <p className="text-xs font-bold text-white">
                  {turn.speaker === "student" ? "You" : "Agent"}
                </p>
                <p className="text-xs text-white/75 leading-relaxed whitespace-pre-wrap">
                  {turn.text}
                </p>
              </div>
            ))}

            {liveStudentDraft && (
              <div className="space-y-1 text-right opacity-80">
                <p className="text-xs font-bold text-white">You</p>
                <p className="text-xs text-white/75 leading-relaxed">{liveStudentDraft}</p>
              </div>
            )}

            {liveAgentDraft && (
              <div className="space-y-1 text-left opacity-80">
                <p className="text-xs font-bold text-white">Agent</p>
                <p className="text-xs text-white/75 leading-relaxed">{liveAgentDraft}</p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <span className="text-[11px] text-white/50">
              {transcript.length} {transcript.length === 1 ? "turn" : "turns"} captured
            </span>
            <button
              type="button"
              disabled={isEnding}
              onClick={() => void handleEndInterview()}
              className="bg-[#E03137] hover:bg-[#c82a30] text-white text-xs font-semibold px-4 py-2 rounded transition-colors cursor-pointer disabled:opacity-50"
            >
              {isEnding ? "Submitting Report..." : "Finish & Submit Interview"}
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-white/80">
        Note : Do not refresh the page or you&apos;ll lose your data
      </p>
    </div>
  );
}
