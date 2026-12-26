import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to delete a resume." },
        { status: 401 }
      );
    }

    const { data: resume, error: fetchError } = await supabase
      .from("resumes")
      .select("id, file_path")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError || !resume) {
      return NextResponse.json(
        { error: "Resume not found." },
        { status: 404 }
      );
    }

    if (resume.file_path) {
      await supabase.storage.from("resumes").remove([resume.file_path]);
    }

    const { error: deleteError } = await supabase
      .from("resumes")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (deleteError) {
      return NextResponse.json(
        { error: `Failed to delete resume: ${deleteError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ deleted: true, id }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "An unexpected error occurred while deleting the resume." },
      { status: 500 }
    );
  }
}
