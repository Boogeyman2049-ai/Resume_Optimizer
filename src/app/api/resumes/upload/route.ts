import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { createClient } from "@/lib/supabase/server";
import { inspectDocxAts, inspectPdfAts } from "@/lib/ats-check";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MIN_EXTRACTED_CHARS = 50;

function sanitizeFileName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 120);
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to upload a resume." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a PDF (.pdf) or Word (.docx) file." },
        { status: 400 }
      );
    }

    const ext = getFileExtension(file.name);
    const isPdf = ext === ".pdf" || file.type === "application/pdf";
    const isDocx =
      ext === ".docx" ||
      file.type ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    if (!isPdf && !isDocx) {
      return NextResponse.json(
        { error: "Only PDF (.pdf) and Word (.docx) files are supported." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let extractedText = "";
    try {
      if (isPdf) {
        const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer));
        const { text } = await extractText(pdf, { mergePages: true });
        extractedText = typeof text === "string" ? text : "";
      } else {
        const result = await mammoth.extractRawText({ buffer });
        extractedText = result.value ?? "";
      }
    } catch {
      return NextResponse.json(
        {
          error:
            "We couldn't read text from this file. Make sure it's a valid, unencrypted PDF or DOCX document.",
        },
        { status: 400 }
      );
    }

    const cleanedText = extractedText.replace(/\s+/g, " ").trim();
    if (cleanedText.length < MIN_EXTRACTED_CHARS) {
      return NextResponse.json(
        {
          error:
            "Not enough readable text was found in this file. Scanned or image-only PDFs aren't supported—please upload a text-based PDF or DOCX resume.",
        },
        { status: 400 }
      );
    }

    const atsReport = isPdf
      ? await inspectPdfAts(arrayBuffer, cleanedText)
      : await inspectDocxAts(buffer, cleanedText);

    const sanitizedName = sanitizeFileName(file.name || "resume.pdf");
    const filePath = `${user.id}/${Date.now()}-${sanitizedName}`;
    const contentType = isPdf
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    const { error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(filePath, buffer, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Storage upload failed: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const { data: resume, error: insertError } = await supabase
      .from("resumes")
      .insert({
        user_id: user.id,
        file_name: file.name,
        file_path: filePath,
        file_size_bytes: file.size,
        extracted_text: cleanedText,
      })
      .select(
        "id, file_name, file_path, file_size_bytes, extracted_text, created_at"
      )
      .single();

    if (insertError) {
      await supabase.storage.from("resumes").remove([filePath]);
      return NextResponse.json(
        { error: `Failed to save resume record: ${insertError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ resume, ats_report: atsReport }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "An unexpected error occurred while processing your resume." },
      { status: 500 }
    );
  }
}
