// src/lib/api/studentInterviewService.ts
import { apiDelete, apiGet, apiPost, apiPut } from "./apiClient";
import type {
  InterviewInstruction,
  InterviewTranscriptTurn,
  PortalInterviewView,
  StudentInterviewRecord,
} from "./types";

function getApiBaseUrl(): string {
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");
  if (!base) {
    throw new Error("API base URL is not configured in environment variables");
  }
  return base;
}

async function portalFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const base = getApiBaseUrl();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(`${base}/api/student-interviews/portal${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...((options.headers as Record<string, string>) || {}),
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || data?.error || `Request failed (${response.status})`);
    (err as Error & { status?: number; codeStatus?: string }).status = response.status;
    (err as Error & { codeStatus?: string }).codeStatus = data?.status;
    throw err;
  }
  return data as T;
}

// ============================================================================
// AGENT-SIDE INTERVIEW MANAGEMENT
// ============================================================================

export async function listAgentInterviews(): Promise<StudentInterviewRecord[]> {
  const res = await apiGet<{ interviews: StudentInterviewRecord[] }>(
    "/api/student-interviews"
  );
  return res.interviews || [];
}

export async function sendStudentInterviewInvitation(payload: {
  studentId?: string;
  name?: string;
  email?: string;
  phone?: string;
  invitationTitle?: string;
  platform?: string;
  scheduledAt?: string | null;
  timezone?: string;
  durationMinutes?: number;
  expiryHours?: number;
  questions?: string[];
  instructions?: InterviewInstruction[];
}): Promise<{
  message: string;
  interview: StudentInterviewRecord;
  interviewLink: string;
}> {
  return apiPost("/api/student-interviews", payload);
}

export async function getStudentInterviews(
  studentId: string
): Promise<StudentInterviewRecord[]> {
  const res = await apiGet<{ interviews: StudentInterviewRecord[] }>(
    `/api/student-interviews/student/${studentId}`
  );
  return res.interviews || [];
}

export async function getInterviewDetails(
  interviewId: string
): Promise<StudentInterviewRecord> {
  const res = await apiGet<{ interview: StudentInterviewRecord }>(
    `/api/student-interviews/${interviewId}`
  );
  return res.interview;
}

export async function rescheduleStudentInterview(
  interviewId: string,
  payload: {
    scheduledAt: string;
    timezone?: string;
    reason?: string;
    expiryHours?: number;
    invitationTitle?: string;
    durationMinutes?: number;
    platform?: string;
    name?: string;
    email?: string;
    phone?: string;
  }
): Promise<{
  message: string;
  interview: StudentInterviewRecord;
  interviewLink: string;
}> {
  return apiPut(`/api/student-interviews/${interviewId}/reschedule`, payload);
}

export async function deleteStudentInterview(
  interviewId: string
): Promise<{ message: string }> {
  return apiDelete(`/api/student-interviews/${interviewId}`);
}

export async function resendStudentInterview(
  interviewId: string,
  expiryHours?: number
): Promise<{
  message: string;
  interview: StudentInterviewRecord;
  interviewLink: string;
}> {
  return apiPost(`/api/student-interviews/${interviewId}/resend`, { expiryHours });
}

export async function cancelStudentInterview(
  interviewId: string,
  reason?: string
): Promise<{ message: string; interview: StudentInterviewRecord }> {
  return apiPost(`/api/student-interviews/${interviewId}/cancel`, { reason });
}

export async function regenerateStudentInterviewReport(
  interviewId: string
): Promise<{ message: string; interview: StudentInterviewRecord }> {
  return apiPost(`/api/student-interviews/${interviewId}/regenerate-report`, {});
}

// ============================================================================
// STUDENT PORTAL (TOKEN-AUTHENTICATED)
// ============================================================================

export async function fetchPortalInterview(
  token: string
): Promise<PortalInterviewView> {
  const res = await portalFetch<{ interview: PortalInterviewView }>(`/${token}`);
  return res.interview;
}

export async function acceptPortalInterview(
  token: string
): Promise<PortalInterviewView> {
  const res = await portalFetch<{ interview: PortalInterviewView }>(`/${token}/accept`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return res.interview;
}

export async function reschedulePortalInterview(
  token: string,
  payload: { scheduledAt: string; timezone: string; reason?: string }
): Promise<PortalInterviewView> {
  const res = await portalFetch<{ interview: PortalInterviewView }>(`/${token}/reschedule`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.interview;
}

export async function submitPortalDetailsAndConsent(
  token: string,
  payload: {
    fullName: string;
    email: string;
    phone: string;
    consentAccepted: boolean;
    recordingConsent: boolean;
    aiProcessingConsent: boolean;
  }
): Promise<PortalInterviewView> {
  const res = await portalFetch<{ interview: PortalInterviewView }>(`/${token}/details-consent`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.interview;
}

export async function savePortalDeviceCheck(
  token: string,
  payload: {
    webcamGranted: boolean;
    microphoneGranted: boolean;
    micTested: boolean;
    demoTranscript?: string;
  }
): Promise<PortalInterviewView> {
  const res = await portalFetch<{ interview: PortalInterviewView }>(`/${token}/device-check`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.interview;
}

export async function testPortalMicrophone(
  token: string,
  audioBlob: Blob
): Promise<{ success: boolean; transcript: string; model?: string }> {
  const formData = new FormData();
  formData.append("file", audioBlob, "mic-test.webm");
  return portalFetch(`/${token}/test-mic`, {
    method: "POST",
    body: formData,
  });
}

export async function startPortalRealtimeSession(token: string): Promise<{
  clientSecret: string;
  expiresAt: string;
  sessionId?: string | null;
  model: string;
  voice: string;
  isResume: boolean;
  interview: PortalInterviewView;
}> {
  return portalFetch(`/${token}/session`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function appendPortalTranscriptTurn(
  token: string,
  turn: InterviewTranscriptTurn
): Promise<{ saved: boolean; transcriptCount: number }> {
  return portalFetch(`/${token}/transcript`, {
    method: "POST",
    body: JSON.stringify(turn),
  });
}

export async function uploadPortalRecording(
  token: string,
  mediaBlob: Blob
): Promise<{ success: boolean; recordingUrl: string; hasBackupTranscript: boolean }> {
  const formData = new FormData();
  formData.append("file", mediaBlob, "interview-recording.webm");
  return portalFetch(`/${token}/recording`, {
    method: "POST",
    body: formData,
  });
}

export async function markPortalSessionInterrupted(
  token: string,
  reason: string
): Promise<void> {
  await portalFetch(`/${token}/interrupt`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  }).catch(() => undefined);
}

export async function completePortalInterview(
  token: string,
  transcript: InterviewTranscriptTurn[]
): Promise<{
  message: string;
  interview: PortalInterviewView;
  reportGenerated: boolean;
}> {
  return portalFetch(`/${token}/complete`, {
    method: "POST",
    body: JSON.stringify({ transcript }),
  });
}
