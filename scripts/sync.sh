#!/bin/bash
# Sync PDFs from Desktop to repo and push to Vercel
SRC="$HOME/Desktop/Dokumenty/IU/Intro to robotics"
DEST="$(dirname "$0")/../public/docs"

echo "Syncing PDFs..."
cp "$SRC"/*.pdf "$DEST/" 2>/dev/null

cd "$(dirname "$0")/.."
node scripts/generate-manifest.mjs

echo "Committing..."
git add public/docs/ public/docs-manifest.json
git commit -m "Sync documents $(date +%Y-%m-%d)"
git push

echo "Done! Vercel will auto-deploy."
