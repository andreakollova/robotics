import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DOCS_DIR = path.join(
  process.env.HOME || "/Users/antik",
  "Desktop/Dokumenty/IU/Intro to robotics"
);

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  const decoded = decodeURIComponent(filename);

  // Prevent path traversal
  if (decoded.includes("..") || decoded.includes("/")) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const filePath = path.join(DOCS_DIR, decoded);

  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const fileBuffer = fs.readFileSync(filePath);
  const ext = path.extname(decoded).toLowerCase();

  const contentType =
    ext === ".pdf" ? "application/pdf" : "application/octet-stream";

  return new NextResponse(fileBuffer, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${decoded}"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
