import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const textSchema = z.object({
  text: z
    .string()
    .trim()
    .min(50, "Please enter at least 50 characters of resume content.")
    .max(100000, "Resume text is too large."),
  title: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to save your resume." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsed = textSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message;
      return NextResponse.json(
        { error: msg || "Invalid resume text." },
        { status: 400 }
      );
    }

    const cleanedText = parsed.data.text.replace(/\s+/g, " ").trim();
    const buffer = Buffer.from(cleanedText, "utf-8");
    if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Resume text exceeds the 5 MB limit." },
        { status: 400 }
      );
    }

    const dateLabel = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const fileName = parsed.data.title
      ? `${parsed.data.title}.txt`
      : `Pasted Resume — ${dateLabel}.txt`;
    const filePath = `${user.id}/text-${Date.now()}.txt`;

    const { error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(filePath, buffer, {
        contentType: "text/plain; charset=utf-8",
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
        file_name: fileName,
        file_path: filePath,
        file_size_bytes: buffer.byteLength,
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

    return NextResponse.json({ resume }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "An unexpected error occurred while saving your resume text." },
      { status: 500 }
    );
  }
}
