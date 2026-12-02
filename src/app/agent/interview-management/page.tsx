"use client";

import DashboardLayout from "@/components/ui/dashboard-layout";
import InterviewManagementHome from "@/components/Agency/interviewManagement/home";

export default function AgentInterviewManagementPage() {
  return (
    <DashboardLayout role="agent">
      <InterviewManagementHome />
    </DashboardLayout>
  );
}
