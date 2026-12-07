import fs from "fs";
import path from "path";

const docsDir = path.join(process.cwd(), "public", "docs");
const outFile = path.join(process.cwd(), "public", "docs-manifest.json");

const files = fs.readdirSync(docsDir).filter((f) => f.endsWith(".pdf"));

const docs = files.map((filename) => {
  const stat = fs.statSync(path.join(docsDir, filename));
  return {
    filename,
    name: filename.replace(/\.pdf$/i, "").replace(/_/g, " "),
    size: stat.size,
    modified: stat.mtime.toISOString(),
  };
});

docs.sort((a, b) => a.name.localeCompare(b.name));

fs.writeFileSync(outFile, JSON.stringify({ docs }, null, 2));
console.log(`Manifest generated: ${docs.length} documents`);
