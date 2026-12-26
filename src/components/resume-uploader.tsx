"use client";

import { useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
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
  const [error, setError] = useState<string | null>(null);

  const selectedResume = resumes.find((r) => r.id === selectedId) ?? null;

  const uploadFile = async (file: File) => {
    setError(null);

    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (ext !== ".pdf" && ext !== ".docx") {
      setError("Only .pdf and .docx files are supported.");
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
      setSelectedId(payload.resume.id);
      onSelectResume?.(payload.resume.id);
    } catch {
      setError("Network error while uploading. Please try again.");
    } finally {
      setIsUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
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
    <div className="space-y-6">
      {/* Drag-and-drop zone */}
      <motion.div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isUploading && inputRef.current?.click()}
        animate={{
          scale: isDragging ? 1.01 : 1,
        }}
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
            ? "Uploading & extracting resume text..."
            : isDragging
              ? "Drop your resume here"
              : "Drag & drop your resume, or click to browse"}
        </h2>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Text-based <span className="font-mono">.pdf</span> or{" "}
          <span className="font-mono">.docx</span> up to{" "}
          <span className="font-mono">5 MB</span>
        </p>
      </motion.div>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Previously uploaded resumes picker */}
      {resumes.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1C1917]">
              Saved Resumes
            </h3>
            <span className="font-mono text-xs text-[#57534E]">
              {resumes.length} available
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {resumes.map((resume) => {
              const active = resume.id === selectedId;
              return (
                <button
                  key={resume.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(resume.id);
                    onSelectResume?.(resume.id);
                  }}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? "border-[#059669] bg-[#ECFDF5]/60"
                      : "border-[#E7E5E4] bg-[#FFFFFF] hover:border-[#059669]/40"
                  }`}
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
                  {active && (
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#059669]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected resume preview */}
      {selectedResume && (
        <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E4] pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
              <p className="truncate text-sm font-semibold text-[#1C1917]">
                {selectedResume.file_name}
              </p>
            </div>
            <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#059669]">
              {selectedResume.extracted_text.length.toLocaleString()} characters extracted
            </span>
          </div>

          <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-[#57534E]">
            {selectedResume.extracted_text.slice(0, 480)}
            {selectedResume.extracted_text.length > 480 ? "..." : ""}
          </p>
        </div>
      )}
    </div>
  );
}
