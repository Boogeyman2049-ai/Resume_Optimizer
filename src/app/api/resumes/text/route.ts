import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Only PDF (.pdf) and Word (.docx) files are supported." },
    { status: 410 }
  );
}
