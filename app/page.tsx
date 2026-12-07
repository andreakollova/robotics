"use client";

import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";

const PdfViewer = dynamic(() => import("./components/PdfViewer"), {
  ssr: false,
});

interface DocFile {
  filename: string;
  name: string;
  size: number;
  modified: string;
}

export default function Home() {
  const [docs, setDocs] = useState<DocFile[]>([]);
  const [selected, setSelected] = useState<DocFile | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/docs-manifest.json");
      const data = await res.json();
      setDocs(data.docs || []);
      setLastSync(new Date().toLocaleTimeString("sk-SK"));
    } catch {
      console.error("Sync failed");
    }
    setSyncing(false);
  }, []);

  useEffect(() => {
    sync();
  }, [sync]);

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="h-full flex">
      {/* Sidebar */}
      <div
        className={`${
          sidebarOpen ? "w-72" : "w-0"
        } transition-all duration-200 flex-shrink-0 overflow-hidden`}
      >
        <div className="w-72 h-full border-r border-[var(--border)] bg-[var(--sidebar-bg)] flex flex-col">
          {/* Header */}
          <div className="p-5 border-b border-[var(--border)]">
            <h1 className="text-sm font-semibold text-[var(--foreground)] tracking-tight">
              Intro to Robotics
            </h1>
            <p className="text-xs text-gray-400 mt-0.5">IU Documents</p>
          </div>

          {/* Sync button */}
          <div className="px-4 py-3 border-b border-[var(--border)]">
            <button
              onClick={sync}
              disabled={syncing}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <svg
                className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              {syncing ? "Syncing..." : "Sync"}
            </button>
            {lastSync && (
              <p className="text-[10px] text-gray-400 text-center mt-1.5">
                Last sync: {lastSync}
              </p>
            )}
          </div>

          {/* File list */}
          <div className="flex-1 overflow-y-auto py-2">
            {docs.map((doc) => (
              <button
                key={doc.filename}
                onClick={() => setSelected(doc)}
                className={`w-full text-left px-4 py-3 transition-colors ${
                  selected?.filename === doc.filename
                    ? "bg-[var(--accent-light)] border-r-2 border-[var(--accent)]"
                    : "hover:bg-gray-50"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <svg
                    className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-400"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path d="M4 18h12a2 2 0 002-2V6.414A2 2 0 0017.414 5L14 1.586A2 2 0 0012.586 1H4a2 2 0 00-2 2v13a2 2 0 002 2z" />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--foreground)] truncate leading-tight">
                      {doc.name.replace(" DEAL", "")}
                    </p>
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      {formatSize(doc.size)}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Footer */}
          <div className="px-4 py-3 border-t border-[var(--border)]">
            <p className="text-[10px] text-gray-400">
              {docs.length} document{docs.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <div className="h-11 flex items-center px-4 border-b border-[var(--border)] bg-[var(--sidebar-bg)] flex-shrink-0">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-md hover:bg-gray-100 transition-colors mr-3"
          >
            <svg
              className="w-4 h-4 text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
              />
            </svg>
          </button>
          {selected && (
            <span className="text-xs font-medium text-gray-600 truncate">
              {selected.name.replace(" DEAL", "")}
            </span>
          )}
        </div>

        {/* Viewer */}
        <div className="flex-1 overflow-hidden">
          {selected ? (
            <PdfViewer
              url={`/docs/${encodeURIComponent(selected.filename)}`}
              filename={selected.filename}
            />
          ) : (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <svg
                  className="w-12 h-12 mx-auto text-gray-200"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                  />
                </svg>
                <p className="mt-3 text-sm text-gray-400">
                  Select a document to view
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
