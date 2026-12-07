import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DOCS_DIR = path.join(
  process.env.HOME || "/Users/antik",
  "Desktop/Dokumenty/IU/Intro to robotics"
);

export async function GET() {
  try {
    const files = fs.readdirSync(DOCS_DIR).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return ext === ".pdf" && !f.startsWith(".");
    });

    const docs = files.map((filename) => {
      const stat = fs.statSync(path.join(DOCS_DIR, filename));
      return {
        filename,
        name: filename.replace(/\.pdf$/i, "").replace(/_/g, " "),
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
    });

    docs.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({ docs, synced: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to read documents folder", details: String(err) },
      { status: 500 }
    );
  }
}
