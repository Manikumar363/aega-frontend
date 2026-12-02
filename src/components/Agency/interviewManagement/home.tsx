"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Copy, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  deleteStudentInterview,
  listAgentInterviews,
  type StudentInterviewRecord,
  type StudentInterviewStatus,
} from "@/lib/api";
import ScheduleInterview from "./ScheduleInterview";
import InterviewRecording from "./InterviewRecording";

const ENTRIES_OPTIONS = [8, 16, 24];
const STATUS_FILTERS: Array<"All" | StudentInterviewStatus> = [
  "All",
  "Sent",
  "Scheduled",
  "Rescheduled",
  "In Progress",
  "Completed",
  "Cancelled",
  "Expired",
];

function getStatusPillProps(status: StudentInterviewStatus): {
  label: string;
  classes: string;
  dotColor: string;
} {
  switch (status) {
    case "Scheduled":
      return {
        label: "Scheduled",
        classes: "bg-[#FFF7D6] text-[#B45309]",
        dotColor: "bg-[#F59E0B]",
      };
    case "In Progress":
      return {
        label: "Ongoing",
        classes: "bg-[#E9E4FF] text-[#5541D7]",
        dotColor: "bg-[#5541D7]",
      };
    case "Completed":
      return {
        label: "Completed",
        classes: "bg-[#E6F8E4] text-[#15803D]",
        dotColor: "bg-[#22C55E]",
      };
    case "Rescheduled":
      return {
        label: "Rescheduled",
        classes: "bg-amber-100 text-amber-800",
        dotColor: "bg-amber-500",
      };
    case "Sent":
      return {
        label: "Sent",
        classes: "bg-sky-100 text-sky-800",
        dotColor: "bg-sky-500",
      };
    case "Cancelled":
      return {
        label: "Cancelled",
        classes: "bg-[#FFD8DF] text-[#E03137]",
        dotColor: "bg-[#E03137]",
      };
    case "Expired":
    default:
      return {
        label: "Expired",
        classes: "bg-gray-200 text-gray-700",
        dotColor: "bg-gray-500",
      };
  }
}

export default function InterviewManagementHome() {
  const [interviews, setInterviews] = useState<StudentInterviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | StudentInterviewStatus>("All");
  const [showFiltersDropdown, setShowFiltersDropdown] = useState(false);

  const [entriesPerPage, setEntriesPerPage] = useState(8);
  const [currentPage, setCurrentPage] = useState(1);
  const [showEntriesDropdown, setShowEntriesDropdown] = useState(false);

  // Views: list | schedule | recording
  const [mode, setMode] = useState<"list" | "schedule" | "recording">("list");
  const [editingInterview, setEditingInterview] = useState<StudentInterviewRecord | null>(null);
  const [viewingInterview, setViewingInterview] = useState<StudentInterviewRecord | null>(null);
  const [latestIssuedLink, setLatestIssuedLink] = useState<string | null>(null);

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<StudentInterviewRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAllInterviews = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listAgentInterviews();
      setInterviews(list);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load interviews.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllInterviews();
  }, [fetchAllInterviews]);

  const getCandidateName = (item: StudentInterviewRecord) => {
    if (item.studentDetails?.fullName) return item.studentDetails.fullName;
    if (typeof item.studentId === "object" && item.studentId) {
      return `${item.studentId.firstName || ""} ${item.studentId.lastName || ""}`.trim() || "Student";
    }
    return "Student";
  };

  const getCandidateEmail = (item: StudentInterviewRecord) => {
    if (item.studentDetails?.email) return item.studentDetails.email;
    if (typeof item.studentId === "object" && item.studentId?.emailId) {
      return item.studentId.emailId;
    }
    return item.studentEmailSnapshot;
  };

  const getCandidatePhone = (item: StudentInterviewRecord) => {
    if (item.studentDetails?.phone) return item.studentDetails.phone;
    if (typeof item.studentId === "object" && item.studentId?.mobileNumber) {
      return item.studentId.mobileNumber;
    }
    return "N/A";
  };

  const getInterviewDisplayId = (item: StudentInterviewRecord, index: number) => {
    return item.interviewCode || `IID ${String(index + 1).padStart(4, "0")}`;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return interviews.filter((item, idx) => {
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      const code = getInterviewDisplayId(item, idx).toLowerCase();
      const name = getCandidateName(item).toLowerCase();
      const email = getCandidateEmail(item).toLowerCase();
      const phone = getCandidatePhone(item).toLowerCase();
      return (
        code.includes(q) ||
        name.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [interviews, search, statusFilter]);

  const totalPages = Math.ceil(filtered.length / entriesPerPage) || 1;
  const paginatedRows = filtered.slice(
    (currentPage - 1) * entriesPerPage,
    currentPage * entriesPerPage
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStudentInterview(deleteTarget._id);
      toast.success("Interview deleted.");
      setDeleteTarget(null);
      await fetchAllInterviews();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete interview.");
    } finally {
      setDeleting(false);
    }
  };

  if (mode === "schedule") {
    return (
      <ScheduleInterview
        editingInterview={editingInterview}
        onBack={() => {
          setMode("list");
          setEditingInterview(null);
        }}
        onSuccess={(link) => {
          if (link) setLatestIssuedLink(link);
          setMode("list");
          setEditingInterview(null);
          void fetchAllInterviews();
        }}
      />
    );
  }

  if (mode === "recording" && viewingInterview) {
    return (
      <InterviewRecording
        interview={viewingInterview}
        onBack={() => {
          setMode("list");
          setViewingInterview(null);
        }}
        onUpdated={(updated) => {
          setViewingInterview(updated);
          setInterviews((prev) =>
            prev.map((row) => (row._id === updated._id ? updated : row))
          );
        }}
      />
    );
  }

  return (
    <div className="space-y-6 text-white">
      {/* Top Toolbar matching Screenshot 1 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Interview Management</h1>
          <p className="text-xs text-white/65 mt-0.5">Manage all of your Interview here.</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1 sm:w-64">
            <input
              type="text"
              placeholder="Search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-[#070B1E] border border-white/15 rounded px-4 py-2.5 pr-9 text-xs text-white placeholder-white/40 outline-none focus:border-[#F68E2D]"
            />
            <svg
              className="w-4 h-4 text-white/40 absolute right-3 top-1/2 -translate-y-1/2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"
              />
            </svg>
          </div>

          {/* Filters Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFiltersDropdown((v) => !v)}
              className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-5 py-2.5 rounded text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>{statusFilter === "All" ? "Filters" : statusFilter}</span>
              <ChevronDown className="w-4 h-4" />
            </button>
            {showFiltersDropdown && (
              <div className="absolute right-0 mt-2 w-44 bg-[#14112E] border border-white/15 rounded-lg shadow-2xl py-1.5 z-20">
                {STATUS_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setCurrentPage(1);
                      setShowFiltersDropdown(false);
                    }}
                    className={`block w-full text-left px-4 py-2 text-xs transition-colors cursor-pointer ${
                      statusFilter === st
                        ? "bg-[#F68E2D] text-white font-semibold"
                        : "text-white/80 hover:bg-white/10"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* + Schedule Interview Button */}
          <button
            type="button"
            onClick={() => {
              setEditingInterview(null);
              setMode("schedule");
            }}
            className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-5 py-2.5 rounded text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Interview</span>
          </button>
        </div>
      </div>

      {/* Latest Issued Student Portal Link Banner */}
      {latestIssuedLink && (
        <div className="bg-[#14112E] border border-[#F68E2D]/50 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="truncate">
            <span className="font-bold text-[#F68E2D] mr-2">Secure Student Interview Link:</span>
            <span className="text-white/85">{latestIssuedLink}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(latestIssuedLink);
              toast.success("Interview link copied!");
            }}
            className="bg-[#F68E2D] hover:bg-[#e57d1f] text-white px-3 py-1.5 rounded font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Link
          </button>
        </div>
      )}

      {/* Table matching Screenshot 1 */}
      <div className="bg-[#0B0E24] border border-white/15 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-white/60 text-sm">Loading interviews...</div>
          ) : paginatedRows.length === 0 ? (
            <div className="p-12 text-center text-white/60 text-sm space-y-2">
              <p>No interviews found.</p>
              <button
                type="button"
                onClick={() => setMode("schedule")}
                className="text-[#F68E2D] hover:underline font-semibold text-xs cursor-pointer"
              >
                + Schedule your first AI interview
              </button>
            </div>
          ) : (
            <table className="w-full text-sm text-white border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-white/15 text-xs font-semibold text-white/90">
                  <th className="px-5 py-4 text-center border-r border-white/10">Interview ID</th>
                  <th className="px-5 py-4 text-center border-r border-white/10">Name</th>
                  <th className="px-5 py-4 text-center border-r border-white/10">Mobile Number</th>
                  <th className="px-5 py-4 text-center border-r border-white/10">Email</th>
                  <th className="px-5 py-4 text-center border-r border-white/10">Status</th>
                  <th className="px-5 py-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.map((item, idx) => {
                  const globalIdx = (currentPage - 1) * entriesPerPage + idx;
                  const pill = getStatusPillProps(item.status);
                  const canEdit = !["Completed", "Cancelled"].includes(item.status);

                  return (
                    <tr
                      key={item._id}
                      className="border-t border-white/10 hover:bg-white/[0.03] transition-colors text-xs"
                    >
                      <td className="px-5 py-3.5 text-center border-r border-white/10 font-medium">
                        {getInterviewDisplayId(item, globalIdx)}
                      </td>
                      <td className="px-5 py-3.5 text-center border-r border-white/10">
                        {getCandidateName(item)}
                      </td>
                      <td className="px-5 py-3.5 text-center border-r border-white/10">
                        {getCandidatePhone(item)}
                      </td>
                      <td className="px-5 py-3.5 text-center border-r border-white/10">
                        {getCandidateEmail(item)}
                      </td>
                      <td className="px-5 py-3.5 text-center border-r border-white/10">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${pill.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${pill.dotColor}`} />
                          {pill.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setViewingInterview(item);
                              setMode("recording");
                            }}
                            className="w-7 h-7 rounded bg-[#F68E2D] hover:bg-[#e57d1f] flex items-center justify-center transition-colors cursor-pointer"
                            title="View Recording, Transcript & Report"
                            aria-label="View interview"
                          >
                            <Eye className="w-3.5 h-3.5 text-white" />
                          </button>

                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => {
                              setEditingInterview(item);
                              setMode("schedule");
                            }}
                            className="w-7 h-7 rounded bg-[#3B49DF] hover:bg-[#3340c9] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            title={canEdit ? "Edit / Reschedule Interview" : "Completed/Cancelled interviews cannot be rescheduled"}
                            aria-label="Edit interview"
                          >
                            <Pencil className="w-3.5 h-3.5 text-white" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="w-7 h-7 rounded bg-[#E03137] hover:bg-[#c82a30] flex items-center justify-center transition-colors cursor-pointer"
                            title="Delete Interview"
                            aria-label="Delete interview"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-white" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Pagination Footer matching Screenshot 1 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="w-8 h-8 rounded border border-white/20 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            &#8249;
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .slice(0, 5)
            .map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`w-8 h-8 rounded text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                  currentPage === page
                    ? "bg-[#F68E2D] text-white"
                    : "text-white/75 hover:bg-white/10"
                }`}
              >
                {page}
              </button>
            ))}
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="w-8 h-8 rounded border border-white/20 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            &#8250;
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-white/60">
          <span>
            Showing {filtered.length === 0 ? 0 : (currentPage - 1) * entriesPerPage + 1} to{" "}
            {Math.min(currentPage * entriesPerPage, filtered.length)} of {filtered.length} entries
          </span>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowEntriesDropdown((v) => !v)}
              className="bg-white text-[#03081D] font-semibold px-3 py-1.5 rounded inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Show {entriesPerPage}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showEntriesDropdown && (
              <div className="absolute right-0 bottom-9 bg-[#14112E] border border-white/15 rounded shadow-xl z-20">
                {ENTRIES_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setEntriesPerPage(opt);
                      setCurrentPage(1);
                      setShowEntriesDropdown(false);
                    }}
                    className={`block w-full text-left px-4 py-2 text-xs cursor-pointer ${
                      entriesPerPage === opt
                        ? "bg-[#F68E2D] text-white font-semibold"
                        : "text-white hover:bg-white/10"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#14112E] border border-gray-700 rounded-xl w-full max-w-md p-6 space-y-5 text-white shadow-2xl">
            <h3 className="text-lg font-bold">Delete Interview</h3>
            <p className="text-xs text-white/75 leading-relaxed">
              Are you sure you want to delete the interview for{" "}
              <strong className="text-[#F68E2D]">{getCandidateName(deleteTarget)}</strong>?
              If it is currently active, the candidate will be notified via email.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded border border-white/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="flex-1 py-2.5 rounded bg-[#E03137] hover:bg-[#c82a30] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
