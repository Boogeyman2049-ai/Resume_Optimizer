"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";

export interface ResumeRecord {
  id: string;
  file_name: string;
  file_path: string;
  file_size_bytes: number;
  extracted_text: string;
  created_at: string;
}

interface ResumeUploaderProps {
  initialResumes: ResumeRecord[];
  onSelectResume?: (resumeId: string | null) => void;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ResumeUploader({
  initialResumes,
  onSelectResume,
}: ResumeUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [resumes, setResumes] = useState<ResumeRecord[]>(initialResumes);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialResumes[0]?.id ?? null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedResume = resumes.find((r) => r.id === selectedId) ?? null;

  const selectResume = (id: string | null) => {
    setSelectedId(id);
    onSelectResume?.(id);
  };

  const uploadFile = async (file: File) => {
    setError(null);

    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (ext !== ".pdf" && ext !== ".docx") {
      setError("Only PDF (.pdf) and Word (.docx) files are supported.");
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError("File is too large. Maximum allowed size is 5 MB.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/resumes/upload", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        resume?: ResumeRecord;
        error?: string;
      };

      if (!response.ok || !payload.resume) {
        setError(payload.error || "Upload failed. Please try again.");
        return;
      }

      setResumes((prev) => [payload.resume!, ...prev]);
      selectResume(payload.resume.id);
    } catch {
      setError("Network error while uploading. Please try again.");
    } finally {
      setIsUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleDeleteResume = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      const response = await fetch(`/api/resumes/${id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error || "Could not delete resume.");
        return;
      }

      setResumes((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (selectedId === id) {
          selectResume(next[0]?.id ?? null);
        }
        return next;
      });
      setConfirmDeleteId(null);
    } catch {
      setError("Network error while deleting resume.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  return (
    <div className="space-y-5">
      {/* Drag-and-drop & browse upload zone */}
      <motion.div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isUploading && inputRef.current?.click()}
        animate={{ scale: isDragging ? 1.01 : 1 }}
        transition={{ type: "spring", stiffness: 360, damping: 24 }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isUploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        aria-label="Upload PDF or DOCX resume"
        className={`cursor-pointer rounded-2xl border-2 border-dashed bg-[#FFFFFF] p-8 text-center transition-colors sm:p-10 ${
          isDragging
            ? "border-[#059669] bg-[#ECFDF5]/60 shadow-[0_0_0_4px_rgba(5,150,105,0.12)]"
            : "border-[#E7E5E4] hover:border-[#059669]/60"
        } ${isUploading ? "pointer-events-none opacity-80" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={handleFileChange}
          className="hidden"
        />

        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
          {isUploading ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <Upload className="h-6 w-6" />
          )}
        </span>

        <h2 className="mt-4 text-base font-semibold text-[#1C1917]">
          {isUploading
            ? "Uploading & inspecting ATS formatting..."
            : isDragging
              ? "Drop your resume here"
              : "Drag & drop your resume, or click to browse"}
        </h2>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Only <span className="font-mono">.pdf</span> and{" "}
          <span className="font-mono">.docx</span> files up to{" "}
          <span className="font-mono">5 MB</span>
        </p>
      </motion.div>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Previously uploaded resumes selector with Delete */}
      {resumes.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1C1917]">
              Previously Uploaded Resumes
            </h3>
            <span className="font-mono text-xs text-[#57534E]">
              {resumes.length} saved
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {resumes.map((resume) => {
              const active = resume.id === selectedId;
              const isConfirming = confirmDeleteId === resume.id;
              const isDeleting = deletingId === resume.id;

              return (
                <div
                  key={resume.id}
                  className={`flex flex-col gap-2 rounded-xl border p-3.5 transition-colors ${
                    active
                      ? "border-[#059669] bg-[#ECFDF5]/50"
                      : "border-[#E7E5E4] bg-[#FFFFFF] hover:border-[#059669]/40"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => selectResume(resume.id)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? "bg-[#059669] text-white"
                            : "bg-[#FAFAF9] text-[#57534E]"
                        }`}
                      >
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#1C1917]">
                          {resume.file_name}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#57534E]">
                          {formatBytes(resume.file_size_bytes)} &middot;{" "}
                          {resume.extracted_text.length.toLocaleString()} chars
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      {active && (
                        <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                      )}
                      {!isConfirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(resume.id)}
                          aria-label={`Delete ${resume.file_name}`}
                          className="rounded-lg p-1.5 text-[#57534E] transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isConfirming && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5">
                      <span className="text-xs font-medium text-rose-700">
                        Delete this resume?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isDeleting}
                          className="rounded px-2 py-0.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteResume(resume.id)}
                          disabled={isDeleting}
                          className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isDeleting && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Confirm
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected resume preview snippet */}
      {selectedResume && (
        <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E4] pb-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
              <p className="truncate text-sm font-semibold text-[#1C1917]">
                {selectedResume.file_name}
              </p>
            </div>
            <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#059669]">
              {selectedResume.extracted_text.length.toLocaleString()} chars
            </span>
          </div>
          <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[#57534E] sm:text-sm">
            {selectedResume.extracted_text.slice(0, 420)}
            {selectedResume.extracted_text.length > 420 ? "..." : ""}
          </p>
        </div>
      )}
    </div>
  );
}
