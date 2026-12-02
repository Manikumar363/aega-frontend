// src/lib/api/types.ts

export type UserRole = "agent" | "university";
export type BusinessType = "b2b" | "b2c" | null;

// Signup Request Types
export interface AgentSignupRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: "agent";
  businessType: "b2b" | "b2c";
  supportingDocument1: string;
  supportingDocument2: string;
}

export interface UniversitySignupRequest {
  universityName: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: "university";
  supportingDocument1: string;
  supportingDocument2: string;
}

export type SignupRequest = AgentSignupRequest | UniversitySignupRequest;

// User Type
export interface User {
  id: string;
  firstName: string;
  lastName: string;
  universityName?: string;
  email: string;
  role: UserRole;
  businessType?: BusinessType;
  supportingDocuments?: string[];
}

// Signup Response Types
export interface SignupResponse {
  message: string;
  token: string;
  user: User;
}

// Login Request Types
export interface LoginRequest {
  email: string;
  password: string;
}

// Login Response Types
export interface LoginResponse {
  message: string;
  token: string;
  user: User;
}

// API Error Response
export interface ApiErrorResponse {
  message: string;
  errors?: Record<string, string[]>;
}

// University Agent Requests Types
export type AgentRequestStatus = "pending" | "accepted" | "rejected";
export type AgentRole = "counsellor" | "agent";
export type AgentBusinessType = "recruitment" | "education_consultancy";

export interface AgentRequest {
  _id: string;
  agentId: string | {
    _id: string;
    name: string;
    email: string;
    role: string;
    businessType?: string;
  };
  agentRole: AgentRole;
  agentBusinessType: AgentBusinessType;
  universityId: string;
  universityName: string;
  universityEmail: string;
  message: string;
  status: AgentRequestStatus;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  agentProfile?: {
    id: string;
    complianceScore: number;
    numberOfAudits: number;
    activeAlerts: number;
    riskLevel: string;
  } | null;
}

export interface AgentRequestResponse {
  message: string;
  request: AgentRequest;
}

// University Management Types
export interface University {
  id: string;
  name: string;
  mobile: string;
  email: string;
  location: string;
  shortCode: string;
  logoColor: string;
  verified: "green" | "yellow";
  online: boolean;
  avatar?: string;
  logo?: string;
}

export interface UniversityListResponse {
  message?: string;
  data?: University[];
  universities?: University[];
}

// CDP Course Types
export interface CdpCourse {
  id: string;
  _id?: string;
  courseName: string;
  type: "mandatory" | "optional" | string;
  timeInHr: number;
  modules: number;
  hyperLink?: string;
  description?: string;
  coverPicture?: string;
  registered?: boolean;
  registrationNote?: string;
  registrationStartDate?: string;
  enrollmentStatus?: "on-going" | "completed" | "due" | string;
  progressId?: string;
  certificateUrl?: string | null;
  createdBy?: string;
  createdAt?: string;
  __v?: number;
  course_fee?: string;
  exam_fee?: string;
  certified_graduates?: string | number;
  sales_points?: string[];
  coming_soon?: boolean | string;
  main_filter_category?: string;
  terms?: string[];
}

export type CdpCourseListResponse = CdpCourse[] | { data?: CdpCourse[] } | { courses?: CdpCourse[] };

// Enrollment / Progress Types
export interface CdpEnrollment {
  _id: string;
  userId?: string;
  courseId: CdpCourse | { _id: string; courseName: string; type?: string; timeInHr?: number; modules?: number; description?: string };
  enrollmentDate?: string;
  startDate?: string;
  dueDate?: string;
  notes?: string;
  status?: "on-going" | "completed" | "due" | string;
  certificateUrl?: string;
  completionDate?: string;
  progress?: number;
  updatedAt?: string;
}

export interface CdpEnrollmentResponse {
  success?: boolean;
  message?: string;
  data?: CdpEnrollment;
}

export interface CdpStats {
  total: number;
  completed: number;
  ongoing?: number;
  "on-going"?: number;
  due?: number;
}

export interface EnrolledCourse {
  progressId?: string;
  courseId?: string;
  course?: CdpCourse;
  status?: "on-going" | "completed" | "due" | string;
  startDate?: string;
  notes?: string;
  certificateUrl?: string;
  progress?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CourseProgress {
  id?: string;
  progressId?: string;
  courseId?: string;
  status?: string;
  startDate?: string;
  notes?: string;
  certificateUrl?: string;
  progressData?: any;
  createdAt?: string;
  updatedAt?: string;
}

// Subscription & Payment Types (Revolut + Legacy Stripe)
export type PaymentProvider = "revolut" | "stripe";
export type SubscriptionPlanName = "Elements" | "Pro" | "Customised";
export type SubscriptionCategory = "agent" | "educator";
export type EducatorType = "single_hei" | "pathway_college" | "multi_campus";
export type SubscriptionStatus =
  | "active"
  | "pending"
  | "overdue"
  | "canceled"
  | "cancelled"
  | "finished"
  | "past_due"
  | "unpaid"
  | "none";

export interface SubscriptionDetails {
  _id?: string;
  provider?: PaymentProvider;
  planName: SubscriptionPlanName;
  category: SubscriptionCategory;
  educatorType?: string;
  pricingModel?: "overview" | "detailed";
  officesCount: number;
  agentsCount?: number;
  tier?: string;
  businessModel?: string;
  isStartup: boolean;
  hasIcefDiscount: boolean;
  amountPaidGbp: number;
  amountMinor?: number;
  currency: string;
  billingCycle: string;
  // Revolut Merchant & Billing/Subscriptions API fields
  revolutCustomerId?: string;
  revolutPlanId?: string;
  revolutPlanVariationId?: string;
  revolutSubscriptionId?: string;
  revolutSetupOrderId?: string;
  revolutOrderId?: string;
  checkoutUrl?: string;
  // Legacy Stripe fields (retained until Revolut is fully tested)
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  status: SubscriptionStatus;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  nextBillingDate?: string;
  cancelAtPeriodEnd: boolean;
  canceledAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentTransaction {
  _id?: string;
  id?: string;
  provider?: PaymentProvider;
  orderId?: string;
  revolutOrderId?: string;
  revolutSubscriptionId?: string;
  stripeSubscriptionId?: string;
  planName: SubscriptionPlanName;
  category?: SubscriptionCategory;
  officesCount?: number;
  billingCycle?: string;
  amountPaidGbp: number;
  amountMinor?: number;
  currency: string;
  status: string;
  paymentMethodType?: string;
  failureReason?: string;
  paidAt?: string;
  createdAt?: string;
}

export interface CreateCheckoutSessionPayload {
  provider?: PaymentProvider;
  planName: SubscriptionPlanName;
  category: SubscriptionCategory;
  pricingModel?: "overview" | "detailed";
  officesCount: number;
  agentsCount?: number;
  tier?: string;
  businessModel?: string;
  isStartup: boolean;
  hasIcefDiscount: boolean;
  educatorType?: EducatorType;
  successUrl?: string;
  cancelUrl?: string;
  failureUrl?: string;
}

export interface CreateCheckoutSessionResponse {
  success?: boolean;
  provider?: PaymentProvider;
  url?: string;
  checkoutUrl?: string;
  checkout_url?: string;
  orderId?: string;
  revolutOrderId?: string;
  revolutSubscriptionId?: string;
  subscriptionId?: string;
  subscription?: SubscriptionDetails;
  message?: string;
  error?: string;
}

export interface VerifyPaymentPayload {
  orderId?: string;
  subscriptionId?: string;
  sessionId?: string;
  provider?: PaymentProvider;
}

export interface VerifyPaymentResponse {
  success?: boolean;
  verified: boolean;
  status?: SubscriptionStatus;
  orderState?: string;
  subscription?: SubscriptionDetails | null;
  message?: string;
  error?: string;
}

// AI Student Interview Types
export type StudentInterviewStatus =
  | "Sent"
  | "Scheduled"
  | "Rescheduled"
  | "In Progress"
  | "Completed"
  | "Cancelled"
  | "Expired";

export interface InterviewInstruction {
  title: string;
  description: string;
}

export interface InterviewTranscriptTurn {
  speaker: "student" | "agent";
  text: string;
  itemId?: string | null;
  timestamp?: string;
}

export interface InterviewHistoryEntry {
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  previousScheduledAt?: string | null;
  newScheduledAt?: string | null;
  timezone?: string | null;
  reason?: string | null;
  actorType?: "agent" | "student" | "system";
  timestamp: string;
}

export interface InterviewReport {
  overallScore: number | null;
  recommendation: "Recommended" | "Conditional" | "Needs Review" | "Not Recommended" | null;
  englishProficiency?: {
    score: number | null;
    level: string | null;
    summary: string | null;
  };
  academicIntent?: {
    score: number | null;
    summary: string | null;
  };
  financialPreparedness?: {
    score: number | null;
    summary: string | null;
  };
  ukviCredibility?: {
    score: number | null;
    riskLevel: "Low" | "Medium" | "High" | null;
    summary: string | null;
  };
  strengths: string[];
  concerns: string[];
  questionEvaluations: Array<{
    question: string;
    answerSummary: string;
    score: number;
    feedback: string;
  }>;
  executiveSummary: string | null;
  model?: string | null;
  generatedAt?: string | null;
  error?: string | null;
}

export interface StudentInterviewRecord {
  _id: string;
  studentId:
    | string
    | {
        _id: string;
        firstName?: string;
        lastName?: string;
        emailId?: string;
        mobileNumber?: string;
      };
  agentId: string;
  interviewCode?: string | null;
  invitationTitle: string;
  platform?: string;
  studentEmailSnapshot: string;
  status: StudentInterviewStatus;
  scheduledAt?: string | null;
  timezone?: string;
  durationMinutes?: number;
  expiryHours?: number;
  expiresAt: string;
  questions: string[];
  instructions: InterviewInstruction[];
  studentDetails?: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  consent?: {
    accepted: boolean;
    recordingConsent: boolean;
    aiProcessingConsent: boolean;
    acceptedAt?: string | null;
  };
  deviceChecks?: {
    webcamGranted: boolean;
    microphoneGranted: boolean;
    micTested: boolean;
    demoTranscript?: string | null;
  };
  recordingUrl?: string | null;
  recordingMimeType?: string | null;
  recordingSizeBytes?: number | null;
  transcript: InterviewTranscriptTurn[];
  report?: InterviewReport | null;
  rescheduleHistory: InterviewHistoryEntry[];
  invitationSentAt?: string;
  completedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalInterviewView {
  id: string;
  invitationTitle: string;
  status: StudentInterviewStatus;
  scheduledAt?: string | null;
  timezone: string;
  durationMinutes: number;
  durationSeconds: number;
  remainingSeconds: number;
  expiresAt: string;
  instructions: InterviewInstruction[];
  demoQuestion: string;
  questionsCount: number;
  studentDetails: {
    fullName: string;
    email: string;
    phone: string;
  };
  agentName: string;
  consent?: {
    accepted: boolean;
    recordingConsent: boolean;
    aiProcessingConsent: boolean;
  };
  deviceChecks?: {
    webcamGranted: boolean;
    microphoneGranted: boolean;
    micTested: boolean;
    demoTranscript?: string | null;
  };
  transcript: InterviewTranscriptTurn[];
  completedAt?: string | null;
}


